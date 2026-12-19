import json
import subprocess
import unittest
from datetime import datetime, timezone
from unittest.mock import Mock, patch
from collect import read_warn
from feeds import WARN
from warn_index import read_index

NOW = datetime(2026, 12, 19, tzinfo=timezone.utc)


class IndexTests(unittest.TestCase):
    def setUp(self):
        self.status = dict(
            state="CA",
            last_status="not_modified",
            last_success_at="2026-12-18T20:00:00Z",
            last_notice_date="2026-12-16",
        )
        self.row = dict(
            state="CA",
            notice_id="1",
            employer="Roku, Inc.",
            notice_date="2026-12-16",
            source_url=WARN,
            effective_date_estimated=True,
            closure_type="Layoff",
            layoff_count=5,
            scraped_at="2026-12-18",
            is_amendment=False,
            is_supplemental=False,
        )
        self.page = dict(total=1, offset=0, items=[self.row])

    def download(self):
        return Mock(side_effect=[json.dumps([self.status]), json.dumps(self.page)])

    def test_attribution_and_dates(self):
        (result,) = read_index(["Roku"], self.download(), NOW)
        self.assertEqual(result["feed"], WARN)
        self.assertEqual(result["meta"]["via"], "WARN Index")
        self.assertIsNone(result["meta"]["effective"])
        self.assertIsNone(result["published"])
        self.assertEqual(read_index(["Roku Designs"], self.download(), NOW), [])

    def test_no_retries_for_denial(self):
        denied = subprocess.CalledProcessError(
            22, "curl", stderr=b"curl: (22) The requested URL returned error: 403"
        )
        fetch = Mock(side_effect=denied)
        pause = Mock()
        with patch("collect.read_index", return_value=[]) as backup:
            self.assertEqual(read_warn([], fetch, pause), ([], True))
        pause.assert_not_called()
        fetch.assert_called_once_with(WARN)
        backup.assert_called_once_with([], fetch)

    def test_stale_and_incomplete(self):
        self.page["total"] = 2
        with self.assertRaises(ValueError):
            read_index([], self.download(), NOW)
        self.page["total"] = 1
        self.status["last_success_at"] = "2026-12-01T00:00:00Z"
        with self.assertRaises(ValueError):
            read_index([], self.download(), NOW)

    def test_duplicates_wrong_state_wrong_origin(self):
        for change in [
            {"state": "NV"},
            {"source_url": WARN.replace("edd.ca.gov", "example.org")},
            {"notice_date": "2026-11-01"},
        ]:
            self.page["items"] = [dict(self.row, **change)]
            with self.assertRaises(ValueError):
                read_index([], self.download(), NOW)
        self.page.update(total=2, items=[self.row, self.row])
        with self.assertRaises(ValueError):
            read_index([], self.download(), NOW)
