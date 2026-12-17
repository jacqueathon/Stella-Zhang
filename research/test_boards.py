from datetime import datetime, timezone, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from research.boards import collect, normalize

T = datetime(2026, 12, 16, tzinfo=timezone.utc)
JOB = dict(id=17, title="Data Analyst", location={"name": "Irvine, CA"},
           content="&lt;p&gt;Use SQL and Excel.&lt;/p&gt;",
           absolute_url="https://job-boards.greenhouse.io/figma/jobs/17")


class BoardTests(unittest.TestCase):
    def test_reject_wrong_sources_and_expired_duplicates(self):
        items = [JOB, JOB, dict(JOB, absolute_url=JOB["absolute_url"]+"?gh_jid=18"),
                 dict(JOB, id=18), dict(JOB, id=19, absolute_url="http://evil.test/19"),
                 dict(JOB, id=20, absolute_url="https://job-boards.greenhouse.io/figma/jobs/20",
                      application_deadline="2026-12-15T10:00:00Z")]
        rows = normalize("figma", items, T)
        self.assertEqual([r["id"] for r in rows], ["figma:17"])
        self.assertEqual(rows[0]["description"], "Use SQL and Excel.")

    def test_cache_recovery_removal_and_expiry(self):
        def fail(board):
            raise TimeoutError()
        with TemporaryDirectory() as tmp:
            def run(hours, fetch):
                return collect(Path(tmp), T + timedelta(hours=hours), fetch, boards=["figma"])
            self.assertEqual(len(run(0, lambda _: [JOB])[0]), 1)
            self.assertFalse(run(2, fail)[0][0]["cached"])
            jobs, sources = run(7, fail)
            self.assertTrue(jobs[0]["cached"])
            self.assertEqual(sources[0]["checked"], T.isoformat())
            self.assertEqual(run(24, fail)[0], [])
            self.assertEqual(run(25, lambda _: [JOB])[0][0]["checked"], (T+timedelta(hours=25)).isoformat())
            self.assertEqual(run(32, lambda _: [])[0], [])
            self.assertEqual(run(39, fail)[0], [])
