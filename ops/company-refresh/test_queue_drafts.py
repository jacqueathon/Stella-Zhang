"""Synthetic, offline coverage of the draft handoff."""
from datetime import datetime, timezone
import json
import unittest

from queue_drafts import packets
from test_planner import snapshot


NOW = datetime(2027, 1, 4, 12, tzinfo=timezone.utc)


def record(**updates):
    row = snapshot(revision="private-new", captured_on="2027-01-04",
                   hiring_at="2027-01-03T00:00:00Z", openings=12,
                   departments={"engineering": 10, "unknown": 2},
                   updates=[{"employer": "Sample Robotics", "date": "2026-11-04",
                             "fact": "A factory opened.", "url": "https://example.com/news"}],
                   timeline=[{"date": "2026-10-05", "text": "Quarterly sales increased.",
                              "links": [{"url": "https://example.com/q3"}]}])
    return {**row, **updates}


class DraftTests(unittest.TestCase):
    def test_due_only_and_limited_to_draft_fields(self):
        rows = [record(unrelated="private-extra"), record(employer="Blocked", fresh=False),
                record(employer="Early", revision="private-Rev")]
        result = packets(rows, NOW)
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["mode"], "draft_only")
        self.assertEqual(result[0]["listings"]["id"], "L1")
        self.assertEqual([s["id"] for s in result[0]["sources"]], ["E1", "E2"])
        self.assertNotIn("private-", json.dumps(result))
        self.assertEqual(packets([], NOW), [])

    def test_fortnightly_draft_can_have_only_listing_evidence(self):
        unchanged = record(edition_date="2026-12-21", revision="private-Rev",
                           updates=[], timeline=[{"date": "2023-12-02"}])
        item, = packets([unchanged], NOW)
        self.assertEqual(item["sources"], [])
        self.assertFalse(item["evidence_changed"])

    def test_stale_future_naive_or_inconsistent_listings_abort_the_batch(self):
        for attrs in ({"captured_on": "2027-01-03"}, {"hiring_at": "2027-01-02T23:59:59Z"},
                      {"hiring_at": "2027-01-04T13:00:00Z"}, {"hiring_at": "2027-01-04"},
                      {"openings": 13}, {"openings": False}, {"departments": {"a": 13, "b": -1}}):
            with self.subTest(attrs=attrs), self.assertRaises(ValueError):
                packets([record(), record(employer="Second", updates=[], **attrs)], NOW)

    def test_unattributable_sources_are_rejected(self):
        for attrs in ({"employer": "Another firm"}, {"date": "2027-01-05"}, {"fact": ""},
                      {"url": "http://example.com"}, {"url": "https://user:pass@example.com"}):
            row = record()
            row["updates"][0].update(attrs)
            with self.subTest(attrs=attrs), self.assertRaises(ValueError):
                packets([row], NOW)
        with self.assertRaises(ValueError):
            packets([record(timeline=[{"date": "2027-01-01", "text": "Claim", "links": []}])], NOW)


if __name__ == "__main__":
    unittest.main()
