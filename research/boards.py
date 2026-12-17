"""Download public, employer-published job boards. No profile data is sent."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from html import unescape
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import tempfile
from urllib.parse import urlsplit, parse_qs
from urllib.request import Request, build_opener, HTTPRedirectHandler

BOARDS = {
    "harbingermotors": "Harbinger", "sofi": "SoFi", "robinhood": "Robinhood",
    "discord": "Discord", "figma": "Figma", "reddit": "Reddit",
    "doordashusa": "DoorDash", "airbnb": "Airbnb", "thetradedesk": "The Trade Desk",
    "rocketlab": "Rocket Lab",
}
CACHE = Path(os.environ.get("HYDRA_CACHE", Path(__file__).resolve().parents[1] / ".research-cache"))
MAX_AGE = timedelta(hours=24)
REFRESH = timedelta(hours=6)


def now():
    return datetime.now(timezone.utc)


def parse_date(value):
    if not value:
        return None
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


class TextOnly(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def text_content(body):
    parser = TextOnly()
    parser.feed(unescape(body[:100000]))
    return " ".join(" ".join(parser.parts).split())[:12500]


def valid_link(board, job_id, link):
    url = urlsplit(link)
    if url.scheme != "https" or url.fragment or "\\" in link or any(c.isspace() for c in link):
        return False
    ids = parse_qs(url.query, keep_blank_values=True).get("gh_jid", [])
    if ids and ids != [job_id]:
        return False
    if board not in ("sofi", "airbnb") and url.netloc in ("boards.greenhouse.io", "job-boards.greenhouse.io"):
        return url.path.rstrip("/") == f"/{board}/jobs/{job_id}"
    if board == "sofi" and url.netloc in ("sofi.com", "www.sofi.com"):
        return url.path.rstrip("/") == f"/careers/job/{job_id}"
    if board == "airbnb" and url.netloc == "careers.airbnb.com":
        return url.path.rstrip("/") == f"/positions/{job_id}" and ids == [job_id]
    return False


def normalize(board, records, checked):
    if not isinstance(records, list):
        raise ValueError("Missing jobs list")
    rows = {}
    for item in records:
        try:
            key = str(item["id"])
            title = " ".join(item["title"].split())
            url = item["absolute_url"]
            if not key.isdigit() or not title or not valid_link(board, key, url):
                continue
            deadline = parse_date(item.get("application_deadline"))
            published = parse_date(item.get("first_published"))
            if published and published > checked or deadline and deadline <= checked:
                continue
            location = " ".join(item["location"]["name"].split())
            description = text_content(item["content"])
            if not description:
                continue
            rows[key] = dict(id=f"{board}:{key}", board=board, company=BOARDS[board],
                             title=title[:200], url=url, location=location[:500],
                             published=published.date().isoformat() if published else None,
                             deadline=deadline.isoformat() if deadline else None,
                             description=description)
        except (TypeError, ValueError, KeyError, AttributeError):
            continue
    if records and not rows:
        raise ValueError("Unrecognized board format")
    return list(rows.values())


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def download(board):
    url = f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true"
    req = Request(url, headers={"Accept": "application/json", "User-Agent": "HydraStack-CareerResearch/1.0"})
    with build_opener(NoRedirect).open(req, timeout=18) as response:
        data = response.read(16000001)
        if len(data) > 16000000:
            raise ValueError("Board too large")
        return json.loads(data)["jobs"]


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir=path.parent, encoding="utf-8", delete=False) as f:
        temp = Path(f.name)
        json.dump(value, f, ensure_ascii=False, separators=(",", ":"))
    try:
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def read_board(board, cache, timestamp, fetch, refresh):
    path = cache / (board + ".json")
    saved = None
    try:
        saved = json.loads(path.read_text(encoding="utf-8"))
        age = timestamp - parse_date(saved["checked"])
        if not timedelta() <= age < MAX_AGE or not isinstance(saved["jobs"], list):
            saved = None
    except (OSError, KeyError, TypeError, ValueError):
        saved = None
    if refresh and (not saved or age >= REFRESH):
        try:
            jobs = normalize(board, fetch(board), timestamp)
            saved = dict(checked=timestamp.isoformat(), jobs=jobs)
            write_json(path, saved)
        except Exception as exc:
            return saved, type(exc).__name__
    return saved, None if saved else "No recent data"


def collect(cache=CACHE, timestamp=None, fetch=download, refresh=True, boards=BOARDS):
    timestamp = timestamp or now()
    jobs, sources = [], []
    with ThreadPoolExecutor(max_workers=3) as pool:
        pending = {b: pool.submit(read_board, b, cache, timestamp, fetch, refresh) for b in boards}
        for b, future in pending.items():
            data, error = future.result()
            checked = data["checked"] if data else None
            rows = [dict(j, checked=checked, cached=bool(error)) for j in data["jobs"]
                    if not j["deadline"] or parse_date(j["deadline"]) > timestamp] if data else []
            sources.append(dict(company=BOARDS[b], checked=checked, count=len(rows), error=error))
            jobs.extend(rows)
    return jobs, sources
