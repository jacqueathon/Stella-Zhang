"""Secondary California source. Keep the EDD document link and name the index."""

import json
from datetime import date, datetime, timedelta, timezone

from feeds import digest, item, legal, names, report_url

STATUS = "https://warnindex.com/api/scraper-runs/status"
API = "https://warnindex.com/api/notices"
CREDIT = "WARN Index (https://warnindex.com), CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ — filtered California records"


def notices(download, now):
    (state,) = [s for s in json.loads(download(STATUS)) if s["state"] == "CA"]
    last = datetime.fromisoformat(state["last_success_at"])
    latest = date.fromisoformat(state["last_notice_date"])
    if (
        state["last_status"] not in ("ok", "not_modified")
        or not timedelta(minutes=-10) <= now - last <= timedelta(hours=72)
        or not 0 <= (now.date() - latest).days <= 21
    ):
        raise ValueError("Stale or unavailable California feed")

    # Include June notices processed after the July reporting rollover.
    since = date(now.year if now.month >= 7 else now.year - 1, 6, 1)
    seen = set()
    total = None
    data = []
    for offset in range(0, 10000, 500):
        page = json.loads(
            download(f"{API}?state=CA&after={since}&limit=500&offset={offset}")
        )
        if total is None:
            total = page["total"]
        if (
            type(total) is not int
            or not 0 < total <= 10000
            or page["total"] != total
            or page["offset"] != offset
            or len(page["items"]) != min(500, total - offset)
        ):
            raise ValueError("Incomplete California results")
        for row in page["items"]:
            key = row["notice_id"]
            day = date.fromisoformat(row["notice_date"])
            if (
                row["state"] != "CA"
                or not key
                or key in seen
                or not row["employer"].strip()
                or not since <= day <= now.date()
            ):
                raise ValueError("Unexpected or duplicate record")
            seen.add(key)
            # Ignore archived reports. The primary feed tracks the current XLSX.
            if "/siteassets/files/jobs_and_training/warn/" not in (
                row.get("source_url") or ""
            ):
                continue
            source = row["source_url"]
            if report_url(f'<a href="{source}">'.encode()) != source:
                raise ValueError("Invalid EDD source")
            data.append(row)
        if len(seen) == total:
            break
    if not data or max(date.fromisoformat(r["notice_date"]) for r in data) < latest:
        raise ValueError("Latest California notices missing")
    return sorted(data, key=lambda r: r["notice_date"], reverse=True)


def read_index(companies, download, now=None):
    rows = notices(download, now or datetime.now(timezone.utc))
    employers = {}
    for c in companies:
        for alias in names(c):
            employers.setdefault(legal(alias), set()).add(c)
    matches = []
    for row in rows:
        employer = row["employer"]
        targets = employers.get(legal(employer), set())
        if len(targets) != 1:
            continue
        # Reuse the workbook key where the original address and employer agree.
        address = row.get("address") or row["notice_id"]
        key = digest([employer, row["notice_date"] + " 00:00:00", address])
        origin = row["source_url"]
        meta = dict(
            employer=employer,
            notice=row["notice_date"],
            effective=(
                None if row["effective_date_estimated"] else row["effective_date"]
            ),
            county=(row.get("location") or {}).get("county"),
            action=row["closure_type"],
            employees=row["layoff_count"],
            via="WARN Index",
            attribution=CREDIT,
            notice_id=row["notice_id"],
            indexed_at=row["scraped_at"],
            amendment=row["is_amendment"],
            supplemental=row["is_supplemental"],
        )
        matches.append(
            item(
                next(iter(targets)),
                "layoff_notice",
                origin,
                origin + "#notice-" + key,
                f"{employer} | California WARN | {meta['action']} | {meta['county']}",
                None,
                meta,
            )
        )
    print(
        f"California WARN fallback: {len(rows)} EDD-linked records, {len(matches)} matches. {CREDIT}",
        flush=True,
    )
    return matches
