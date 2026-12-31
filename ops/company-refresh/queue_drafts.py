"""Build private local review packets. Nothing is sent to a model or a publisher."""

import argparse
from datetime import datetime, timedelta, timezone
import json
from urllib.parse import urlsplit

from planner import _day, plan


def _count(number):
    return type(number) is int and number >= 0


def _sources(row, today):
    sources = []
    for group in ("updates", "timeline"):
        entries = row.get(group)
        if not isinstance(entries, list):
            raise ValueError("Missing evidence list")
        for entry in entries:
            if not isinstance(entry, dict):
                raise ValueError("Invalid evidence entry")
            day = _day(entry.get("date"), "evidence date")
            if day > today:
                raise ValueError("Future evidence date")
            if day < today - timedelta(days=730):
                continue
            if group == "updates":
                if entry.get("employer") != row["employer"]:
                    raise ValueError("Update belongs to a different employer")
                fact, links = entry.get("fact"), [entry]
            else:
                fact, links = entry.get("text"), entry.get("links")
            if not isinstance(fact, str) or not fact.strip() or not isinstance(links, list) or not links:
                raise ValueError("Missing fact or source")
            urls = []
            for link in links:
                url = link.get("url") if isinstance(link, dict) else None
                if not isinstance(url, str) or any(ch.isspace() for ch in url):
                    raise ValueError("Invalid evidence link")
                parts = urlsplit(url)
                if parts.scheme != "https" or not parts.hostname or parts.username is not None:
                    raise ValueError("Expected a source URL without credentials")
                urls.append(url)
            sources.append({"id": f"E{len(sources)+1}", "from": group, "date": day.isoformat(),
                            "text": fact, "urls": urls})
    return sources


def packets(rows, now):
    if now.tzinfo is None:
        raise ValueError("Expected a timezone-aware timestamp")
    now = now.astimezone(timezone.utc)
    today = now.date()
    output = []
    for row, review in zip(rows, plan(rows, today)):
        if review["state"] != "due":
            continue
        if _day(row.get("captured_on"), "captured_on") != today:
            raise ValueError("Re-export inputs on the review day")
        stamp = row.get("hiring_at")
        if not isinstance(stamp, str):
            raise ValueError("Missing listings timestamp")
        at = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
        if at.tzinfo is None or not timedelta(0) <= now - at <= timedelta(hours=36):
            raise ValueError("Listings timestamp is missing its zone, stale or in the future")
        openings, groups = row.get("openings"), row.get("departments")
        if (not _count(openings) or not isinstance(groups, dict) or
                not all(isinstance(k, str) and k.strip() and _count(v) for k, v in groups.items()) or
                sum(groups.values()) != openings):
            raise ValueError("Department counts must reconcile with the openings")
        output.append({
            "mode": "draft_only", "employer": review["employer"], "due_date": review["due_date"],
            "evidence_changed": review["evidence_changed"], "captured_on": row["captured_on"],
            "listings": {"id": "L1", "checked_at": stamp, "openings": openings, "departments": groups},
            "sources": _sources(row, today),
        })
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", help="Private JSON array exported by draft_inputs.sql today")
    args = parser.parse_args()
    try:
        with open(args.input, encoding="utf-8") as source:
            output = packets(json.load(source), datetime.now(timezone.utc))
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(json.dumps(output, indent=2))


if __name__ == "__main__":
    main()
