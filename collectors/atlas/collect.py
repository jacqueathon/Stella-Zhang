"""Standalone Atlas collection. Default to a dry run."""

import argparse
import json
import os
import re
import time
import uuid
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from urllib.request import Request, build_opener, HTTPRedirectHandler

from feeds import CIKS, WIRE, WARN, fetch, filings, rss, search, sec_url, warn


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def api(path, payload=None):
    base = os.environ["SUPABASE_URL"].rstrip("/")
    if not re.fullmatch(r"https://[a-z0-9]+\.supabase\.co", base):
        raise ValueError("Expected the project HTTPS URL")
    key = os.environ["SUPABASE_SECRET_KEY"]
    headers = {"apikey": key, "Content-Type": "application/json"}
    if key.startswith("eyJ"):
        headers["Authorization"] = "Bearer " + key
    data = json.dumps(payload).encode() if payload is not None else None
    request = Request(base + "/rest/v1/" + path, headers=headers, data=data)
    with build_opener(NoRedirect).open(request, timeout=45) as response:
        return json.load(response)


def read_feed(link, parser, contact=None):
    for attempt in range(2):
        try:
            return list(parser(fetch(link, contact))), True
        except Exception as exc:
            if attempt:
                print(
                    "Feed unavailable",
                    link.split("/")[2],
                    type(exc).__name__,
                    flush=True,
                )
                return [], False
            time.sleep(3)


def recent(items, now):
    by_url = {}
    for entry in items:
        if entry["published"]:
            stamp = datetime.fromisoformat(entry["published"])
            if not now - timedelta(days=120) <= stamp <= now:
                continue
        by_url[entry["url"]] = entry
    return sorted(by_url.values(), key=lambda r: r["published"] or "", reverse=True)[
        :20
    ]


def collect(names, contact, read=read_feed, pause=time.sleep):
    run = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    wire, wire_ok = read(WIRE, lambda data: rss(data, names, WIRE, True))
    notices, warn_ok = read(WARN, lambda data: warn(data, names))

    def feeds_for(name):
        found = [r for r in wire if r["company"] == name]
        states = []
        for press in (False, True):
            link = search(name, press)
            docs, ok = read(link, lambda data: rss(data, [name], link, press))
            found.extend(docs)
            states.append(ok)
            pause(1)
        news, press = states
        return (
            found,
            "ok" if news else "error",
            ("ok" if press and wire_ok else "partial" if press or wire_ok else "error"),
        )

    with ThreadPoolExecutor(max_workers=3) as pool:
        for name, (found, news, press) in zip(names, pool.map(feeds_for, names)):
            found.extend(r for r in notices if r["company"] == name)
            status = "unmapped"
            if name in CIKS:
                status = "no_contact"
                if contact:
                    records, ok = read(
                        sec_url(name), lambda data: filings(data, name), contact
                    )
                    found.extend(records)
                    status = "ok" if ok else "error"
                    pause(1)
            results = dict(
                news=news,
                press_release=press,
                filing=status,
                layoff_notice="ok" if warn_ok else "error",
            )
            for kind, outcome in results.items():
                matches = recent([r for r in found if r["kind"] == kind], now)
                yield dict(
                    company=name, channel=kind, run=run, outcome=outcome, items=matches
                )


def save(batch):
    for attempt in range(3):
        try:
            return api("rpc/atlas_collect_v1", {"batch": batch})
        except Exception:
            if attempt == 2:
                raise
            time.sleep(3 * (attempt + 1))


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("--save", action="store_true")
    args = cli.parse_args()
    names = [r["name"] for r in api("companies?select=name&order=name.asc&limit=1000")]
    if not names or len(set(names)) != len(names) or len(names) >= 1000:
        raise ValueError("Check company roster")
    contact = os.environ.get("SEC_CONTACT_EMAIL", "").strip()
    if contact and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", contact):
        raise ValueError("Check SEC contact")
    status, counts = Counter(), Counter()
    pending = []
    added = 0
    for b in collect(names, contact):
        status[b["channel"], b["outcome"]] += 1
        counts[b["channel"]] += len(b["items"])
        if args.save:
            pending.append(b)
            if len(pending) == 8:
                added += save(pending)
                pending.clear()
    if pending:
        added += save(pending)
    print(
        "Companies",
        len(names),
        "Outcomes",
        dict(status),
        "Matches",
        dict(counts),
        "New links",
        added,
    )
    if any(s in ("error", "partial", "no_contact") for _, s in status):
        raise SystemExit(
            "Incomplete coverage. Check the run summary. Successful batches are retained in save mode."
        )


if __name__ == "__main__":
    main()
