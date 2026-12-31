"""Synthetic evidence only. No credentials or external services are required."""

from contextlib import redirect_stderr, redirect_stdout
from datetime import date
from io import StringIO
import json
import unittest
from unittest.mock import mock_open, patch

from planner import main, plan


def snapshot(**updates):
    return {
        "employer": "Sample Robotics",
        "edition_date": "2026-12-28",
        "approved_revision": "private-Rev",
        "revision": "private-Rev",
        "fresh": True,
        **updates,
    }


def result(day="2027-01-04", **updates):
    return plan([snapshot(**updates)], date.fromisoformat(day))[0]


class RefreshPlanTests(unittest.TestCase):
    def test_changed_evidence_is_flagged_before_the_seventh_day(self):
        # Comparison is case-sensitive, without normalising the revision.
        early = result("2027-01-03", revision="private-rev")
        self.assertIs(early["evidence_changed"], True)
        self.assertEqual(early["cadence_days"], 7)
        self.assertEqual(early["due_date"], "2027-01-04")
        self.assertEqual(early["state"], "scheduled")
        self.assertIn("review", early["reason"].lower())
        self.assertEqual(result(revision="private-rev")["state"], "due")
        self.assertEqual(result("2027-02-01", revision="private-rev")["due_date"], "2027-01-04")

    def test_unchanged_evidence_is_due_on_day_fourteen_regardless_of_job_counts(self):
        early = result("2027-01-10")
        self.assertIs(early["evidence_changed"], False)
        self.assertEqual(early["cadence_days"], 14)
        self.assertEqual(early["due_date"], "2027-01-11")
        self.assertEqual(early["state"], "scheduled")
        self.assertEqual(early, result("2027-01-10", job_count=155, previous_job_count=1))
        self.assertEqual(result("2027-01-11")["state"], "due")

    def test_missing_inputs_are_never_assumed_to_mean_unchanged(self):
        self.assertEqual(plan([], date(2027, 1, 4)), [])
        for key in ("approved_revision", "revision"):
            for value in (None, "", "  "):
                item = result(**{key: value})
                self.assertEqual(item["state"], "blocked")
                for field in ("evidence_changed", "cadence_days", "due_date"):
                    self.assertIsNone(item[field])
        blank = plan([{"employer": "A"}], date(2027, 1, 4))[0]
        self.assertEqual(blank["state"], "blocked")
        self.assertIsNone(blank["due_date"])
        undated = result(edition_date=None, revision="changed")
        self.assertEqual(undated["state"], "blocked")
        self.assertIs(undated["evidence_changed"], True)
        self.assertIsNone(undated["due_date"])

    def test_unverified_evidence_never_qualifies_for_refresh(self):
        for fresh in (False, None):
            item = result(fresh=fresh, revision="different")
            self.assertEqual(item["state"], "blocked")
            self.assertIs(item["evidence_changed"], True)
            self.assertEqual(item["due_date"], "2027-01-04")
            self.assertTrue(item["reason"])
        self.assertEqual(result("2026-12-27")["state"], "blocked")

    def test_bad_dates_names_and_types_are_rejected(self):
        today = date(2027, 1, 4)
        for day in ("2026-02-29", "2026-1-01", "20261228", "2026-12-28T00:00Z", 42):
            with self.assertRaises(ValueError):
                result(edition_date=day)
        self.assertEqual(result("2028-03-14", edition_date="2028-02-29")["state"], "due")
        for rows in (None, {}, [None], [{}], [snapshot(employer=" ")], [snapshot(fresh=1)],
                     [snapshot(revision=False)], [snapshot(), snapshot(employer=" sample  ROBOTICS ")]):
            with self.assertRaises(ValueError):
                plan(rows, today)

    def test_cli_outputs_only_plan_fields_and_handles_errors_without_partial_output(self):
        rows = [snapshot(), snapshot(employer="Second", revision="private-next")]
        output = StringIO()
        with patch("builtins.open", mock_open(read_data=json.dumps(rows))), redirect_stdout(output):
            main(["input.json", "--as-of", "2027-01-04"])
        items = json.loads(output.getvalue())
        self.assertEqual([row["state"] for row in items], ["scheduled", "due"])
        self.assertEqual(set(items[0]), {"employer", "state", "due_date", "cadence_days",
                                         "evidence_changed", "reason"})
        self.assertNotIn("private-", output.getvalue())
        for data, day in (("[]", "2026-02-31"), ("[", "2026-12-30"),
                          (json.dumps([*rows, rows[0]]), "2026-12-30")):
            output = StringIO()
            with patch("builtins.open", mock_open(read_data=data)), redirect_stdout(output), redirect_stderr(StringIO()):
                with self.assertRaises(SystemExit) as error:
                    main(["input.json", "--as-of", day])
            self.assertEqual(error.exception.code, 2)
            self.assertEqual(output.getvalue(), "")


if __name__ == "__main__":
    unittest.main()
