"""Exercise the scheduled monitor entry point against recorded API shapes."""
import contextlib
import datetime as dt
import io
import json
import os
import unittest
from unittest.mock import patch
import health

UTC = dt.timezone.utc

class Monitor(unittest.TestCase):
    def test_bootstrap_windows(self):
        for name, due in [('research-review',dt.datetime(2027,1,5,16,31,tzinfo=UTC)),
                          ('hydrastack-public-indicators',dt.datetime(2027,1,2,11,43,tzinfo=UTC))]:
            with self.subTest(name=name):
                now = due-dt.timedelta(hours=1)
                manual = dict(event='workflow_dispatch',head_branch='main',status='completed',
                              conclusion='success',updated_at=now.isoformat())
                self.assertEqual(health.assess([manual],now,216,name)[0],'notice')
                self.assertEqual(health.assess([],due+dt.timedelta(hours=1),216,name)[0],'warning')
                self.assertEqual(health.assess([],due+dt.timedelta(hours=12),216,name)[0],'error')
                failure = dict(manual,event='schedule',conclusion='failure')
                self.assertEqual(health.assess([failure],now,216,name)[0],'error')
                self.assertEqual(health.assess([dict(failure,conclusion='skipped')],now,216,name)[0],'error')
                success = dict(failure,conclusion='success')
                self.assertEqual(health.assess([success],due+dt.timedelta(days=10),216,name)[0],'error')
        self.assertEqual(health.assess([],now,40,'hydra-intel')[0],'error')

    def test_end_to_end(self):
        now = dt.datetime.now(UTC)
        good = dict(event='schedule',head_branch='main',status='completed',conclusion='success',
                    updated_at=now.isoformat())
        calls = []
        def reply(req, timeout):
            calls.append(req.full_url)
            rows = [good]
            if 'hydra-intel.yml' in req.full_url:
                rows = [dict(good, conclusion='failure')]
            if 'atlas-intelligence-v12.yml' in req.full_url:
                rows = [dict(good, conclusion='failure'),good]
            return io.BytesIO(json.dumps(dict(workflow_runs=rows)).encode())
        out = io.StringIO()
        with patch.dict(os.environ,GH_TOKEN='synthetic'), patch.object(health.http,'urlopen',side_effect=reply), contextlib.redirect_stdout(out):
            self.assertEqual(health.main(),1)
        self.assertEqual(len(calls),len(health.LIMITS))
        self.assertTrue(all('branch=main&event=schedule' in url for url in calls))
        self.assertIn('::warning::atlas-intelligence-v12',out.getvalue())
        self.assertIn('::error::hydra-intel',out.getvalue())
        self.assertNotIn('synthetic',out.getvalue())
        self.assertIn('1 warning, 1 error',out.getvalue())
