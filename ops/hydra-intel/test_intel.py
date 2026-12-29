import json
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from tempfile import TemporaryDirectory
import os

import collect
import publish


class Intel(unittest.TestCase):
    def setUp(self):
        self.row = dict(start='2025-01-01', end='2025-03-31', filed='2025-05-01',
                        form='10-Q', accn='0001234567-25-000001', val=12)

    def parse(self, *rows):
        tags = {'Revenues': {'units': {'USD': rows}}}
        return collect.quarters({'cik': 123, 'facts': {'us-gaap': tags}}, 123)

    def test_revisions(self):
        revised = dict(self.row, val=13, filed='2025-05-03', form='10-Q/A')
        self.assertEqual(self.parse(revised, self.row)[0]['metrics']['revenue']['usd'], 13)

    def test_reject_cumulative_and_invalid(self):
        for change in [dict(end='2025-06-30', filed='2025-08-01'),
                       dict(end='2025-12-31', filed='2026-02-01', form='10-K'),
                       dict(val=float('nan')), dict(accn='bad'), dict(form='8-K')]:
            self.assertEqual(self.parse(dict(self.row, **change)), [])

    def test_gaps_and_limit(self):
        rows = [dict(self.row, start=f'{y}-01-01', end=f'{y}-03-31') for y in range(2016,2025)]
        result = self.parse(*rows)
        self.assertEqual(len(result), 6)
        self.assertEqual(result[0]['end'], '2024-03-31')

    def test_wrong_issuer(self):
        with self.assertRaises(ValueError):
            collect.quarters({'cik': 1}, 2)

    def test_wrong_project(self):
        with patch.dict(os.environ, SUPABASE_URL='https://other.invalid'):
            with self.assertRaises(ValueError):
                publish.publish()

    @patch.dict(os.environ, SEC_CONTACT='test@example.com')
    @patch('collect.time.sleep')
    @patch('collect.urllib.request.build_opener')
    def test_rate_limit(self, opener, sleep):
        opener.return_value.open.side_effect = HTTPError('',429,'',{},None)
        with TemporaryDirectory() as tmp:
            cwd = os.getcwd()
            try:
                os.chdir(tmp)
                collect.collect()
                data = json.loads(Path('packet.json').read_text())
            finally:
                os.chdir(cwd)
        self.assertEqual(opener.return_value.open.call_count, 1)
        self.assertEqual(len(data), 14)
        self.assertEqual(sum(x['status']=='deferred' for x in data.values()), 13)
