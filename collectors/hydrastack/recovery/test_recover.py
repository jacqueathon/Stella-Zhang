import unittest
import recover
from tempfile import TemporaryDirectory
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch

row = dict(id='11111111-1111-4111-8111-111111111111', title='Analyst',
           company_name='Example, Inc.', date_posted=1768000000,
           url='https://example.org/job/1?token=no', locations=['Irvine, CA'])
plan = dict(slot=dict(provider='New-Grad-Positions', cutoff='2026-03-15',
                      q='2026-01-01'), targets={'Example': ['exampleinc']})
commit = dict(sha='a'*40, commit=dict(committer=dict(date='2026-03-14T00:00:00Z')))


class Recovery(unittest.TestCase):
    @patch('builtins.print',new=lambda *args,**kwargs: None)
    def test_workflow_preview_never_saves_and_write_failure_never_replays(self):
        with TemporaryDirectory() as d, patch.object(recover,'Path',side_effect=lambda name:Path(d)/name), \
                patch.dict(recover.os.environ,{},clear=True), \
                patch.object(recover,'rpc',side_effect=[dict(plan,capacity=True),OSError('network')]) as rpc, \
                patch.object(recover,'read_public',side_effect=[[commit],[row]]):
            recover.main('plan')
            recover.main('fetch')
            recover.main('preview')
            rpc.assert_called_once_with('plan',{})
            with self.assertRaises(OSError):
                recover.main('save')
            self.assertEqual(rpc.call_count,2)
            self.assertEqual(rpc.call_args.args[0],'append')
            self.assertEqual(rpc.call_args.args[1]['batch']['revision'],commit['sha'])

    @patch('builtins.print',new=lambda *args,**kwargs: None)
    def test_archive_window_and_pinned_content_survive_retry(self):
        error=HTTPError('',500,'',{},None)
        with patch.object(recover,'read_public',side_effect=[error,[commit],recover.IncompleteRead(b''),[row]]) as read, \
             patch.object(recover.time,'sleep') as sleep:
            result=recover.snapshot(plan)
        self.assertEqual(result['rows'][0]['id'],row['id'])
        calls=[c.args[0] for c in read.call_args_list]
        self.assertEqual(calls[0],calls[1])
        self.assertEqual(calls[2],calls[3])
        params=parse_qs(urlsplit(calls[0]).query)
        self.assertEqual(params['since'],['2026-02-12T00:00:00Z'])
        self.assertEqual(params['until'],['2026-03-15T23:59:59Z'])
        self.assertEqual(params['path'],[recover.PATH])
        self.assertTrue(calls[2].endswith('?ref='+commit['sha']))
        self.assertEqual(sleep.call_count,2)

    @patch('builtins.print',new=lambda *args,**kwargs: None)
    def test_retries_are_bounded_and_respect_server_delay(self):
        for status,headers,attempts,kind in [
                (403,{},1,'throttled'),(429,{},1,'throttled'),(404,{},1,'download'),
                (503,{'Retry-After':'600'},1,'download'),(503,{'Retry-After':'6'},3,'download')]:
            def fail(_):
                raise HTTPError('',status,'',headers,None)
            with self.subTest(status=status), patch.object(recover,'read_public',side_effect=fail) as read, \
                    patch.object(recover.time,'sleep') as sleep:
                self.assertEqual(recover.snapshot(plan)['error'],kind)
                self.assertEqual(read.call_count,attempts)
                self.assertEqual(sleep.call_count,attempts-1)
                if attempts>1:
                    self.assertEqual([c.args[0] for c in sleep.call_args_list],[6,6])

    def test_public_fetch_has_no_database_credentials(self):
        with patch.dict(recover.os.environ,{'SUPABASE_SECRET_KEY':'fixture'}), \
                patch.object(recover,'read_public') as read, self.assertRaises(SystemExit):
            recover.main('fetch')
        read.assert_not_called()

    def test_outside_window_rejected(self):
        for date in ('2026-02-11','2026-03-16'):
            c=dict(commit,commit=dict(committer=dict(date=date+'T12:00:00Z')))
            self.assertEqual(recover.snapshot(plan,lambda _: [c])['error'],'unavailable')

    def test_replay(self):
        result = recover.snapshot(plan, lambda p: [commit] if 'commits?' in p else [
            row, dict(row, company_name='Example'), dict(row, date_posted=1760000000),
            dict(row, date_posted=1790000000), dict(row, locations=[])])
        self.assertEqual(len(result['rows']), 1)
        self.assertEqual(result['rows'][0]['url'], 'https://example.org/job/1')
        self.assertEqual(result['rows'][0]['reported'], '2026-01-09')

    def test_missing(self):
        self.assertEqual(recover.snapshot(plan, lambda _: [])['error'], 'unavailable')

    def test_schema(self):
        self.assertEqual(recover.snapshot(plan, lambda p: [commit])['error'], 'schema')

    def test_bad_revision(self):
        self.assertEqual(recover.snapshot(plan, lambda _: [dict(commit, sha='main')])['error'], 'unavailable')

    def test_throttle(self):
        def fail(_):
            raise HTTPError('', 429, '', {}, None)
        self.assertEqual(recover.snapshot(plan, fail)['error'], 'throttled')
