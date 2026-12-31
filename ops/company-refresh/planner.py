"""Plan company report reviews from a local evidence snapshot. No worker is started."""

import argparse
from datetime import date, datetime, timedelta, timezone
import json


def _day(value, field):
    try:
        day = date.fromisoformat(value)
        if day.isoformat() == value:
            return day
    except (TypeError, ValueError):
        pass
    raise ValueError(f"{field} must be a valid YYYY-MM-DD date")


def _revision(row, key):
    value = row.get(key)
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError(f"{key} must be a string or null")
    # Non-empty identifiers are opaque and must compare exactly.
    return value if value.strip() else None


def _review(row, employer, as_of):
    fresh = row.get("fresh")
    if fresh is not None and not isinstance(fresh, bool):
        raise ValueError("fresh must be a boolean or null")
    edition = row.get("edition_date")
    if edition is not None:
        edition = _day(edition, "edition_date")
    approved = _revision(row, "approved_revision")
    current = _revision(row, "revision")
    changed = cadence = due = None
    if approved is not None and current is not None:
        changed = current != approved
        cadence = 7 if changed else 14
        if edition is not None:
            try:
                due = edition + timedelta(days=cadence)
            except OverflowError:
                raise ValueError("The review date is outside the calendar range") from None

    state = "blocked"
    if edition is None:
        reason = "The last report date is missing."
    elif edition > as_of:
        reason = "The report is dated after the planning date."
    elif changed is None:
        reason = "Both the approved and current evidence revisions are needed."
    elif fresh is not True:
        reason = "Current evidence is stale or its freshness is unknown."
    else:
        state = "due" if as_of >= due else "scheduled"
        reason = ("Evidence changed and needs a weekly review." if changed else
                  "Evidence is unchanged and needs a review every 14 days.")
    return {
        "employer": employer,
        "state": state,
        "due_date": due.isoformat() if due else None,
        "cadence_days": cadence,
        "evidence_changed": changed,
        "reason": reason,
    }


def plan(rows, as_of):
    """Preserve input order. Missing evidence blocks a row, malformed input rejects the batch."""
    if not isinstance(rows, list):
        raise ValueError("Expected a JSON list of employer records")
    if type(as_of) is not date:
        raise ValueError("A planning date is required")
    seen = set()
    output = []
    for index, row in enumerate(rows, 1):
        if not isinstance(row, dict):
            raise ValueError(f"Row {index} must be an object")
        employer = row.get("employer")
        if not isinstance(employer, str) or not employer.strip():
            raise ValueError(f"Row {index} needs an employer name")
        key = " ".join(employer.split()).casefold()
        if key in seen:
            raise ValueError(f"Row {index} repeats an employer")
        seen.add(key)
        output.append(_review(row, employer.strip(), as_of))
    return output


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", help="Local JSON file with an array of employer records")
    parser.add_argument("--as-of", metavar="YYYY-MM-DD", help="Planning date, defaulting to today in UTC")
    args = parser.parse_args(argv)
    try:
        day = _day(args.as_of, "--as-of") if args.as_of is not None else datetime.now(timezone.utc).date()
        with open(args.input, encoding="utf-8") as source:
            output = plan(json.load(source), day)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(json.dumps(output, indent=2))


if __name__ == "__main__":
    main()
