"""Run offline, including a full synthetic archive and a reviewed SQL export."""
import contextlib
import datetime as dt
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from fetch_pages import public_pages
from preview import candidates, checked_row, consolidate, main, reviewed, sources

TODAY = dt.date(2026, 12, 29)
URL = 'https://merage.uci.edu/events/2024/05/panel-051524.html'
LINK = 'https://www.linkedin.com/in/synthetic-42'
SPEAKER = {'name': 'Example Person', 'title': 'Financial Analyst', 'company': 'Sample',
           'topic': 'Alumni evening', 'event_date': '2024-05-15', 'checked_on': '2026-12-29',
           'source_url': URL, 'linkedin_url': LINK}


class PreviewTests(unittest.TestCase):
    def test_discovery_through_robots_realistic_headings_and_employer_first(self):
        body = f"""<h1>Alumni evening</h1><h2>Speakers</h2>
          <h3><a href="{LINK}">Example Person</a> , Flex MBA 2025</h3>
          <p>Sample, Financial Analyst</p>
          <h3><a href="{LINK}2">Other Person MiM '24</a></h3>
          <h4>Pricing Specialist</h4><p>Life Sciences</p>
          <h3><a href="{LINK}3">Third Person MIE '26</a></h3>
          <p>Program Manager, Another Company (Served from 2018 to 2020)</p>
          <h3>Attendees</h3><p>Unlisted Person, MBA 2024</p><p>Sales Manager, Other</p>"""
        calls = []
        def get(url):
            calls.append(url)
            if url.endswith('robots.txt'):
                return 'User-agent: *\nDisallow: /*-thank-you$\nDisallow: /*-thank-you.html$'
            return body if url == URL else ''
        blocked = URL.replace('panel-051524', 'panel-thank-you')
        with contextlib.redirect_stderr(io.StringIO()) as log:
            rows = candidates(public_pages([blocked, URL], TODAY, fetcher=get, delay=0), TODAY)
        self.assertNotIn(blocked, calls)
        self.assertIn(URL, calls)
        self.assertFalse(any('linkedin.com' in u for u in calls))
        self.assertNotIn('Example Person', log.getvalue())
        self.assertEqual(len(rows), 2)
        self.assertIn(SPEAKER, rows)
        self.assertEqual(len(sources()), len(set(sources())))

    def test_dedup_does_not_copy_a_link_from_an_older_role(self):
        newer = dict(SPEAKER, title='Sales Manager', event_date='2025-01-02', linkedin_url=None,
                     source_url='https://ics.uci.edu/event/sales/')
        for rows in [[SPEAKER,newer],[newer,SPEAKER]]:
            self.assertEqual(consolidate(rows), [newer])
        conflict = dict(SPEAKER, name='Different Person')
        self.assertFalse(any(r['linkedin_url'] for r in consolidate([SPEAKER, conflict])))
        self.assertIsNone(consolidate([SPEAKER, dict(SPEAKER, linkedin_url=LINK+'1')])[0]['linkedin_url'])
        self.assertEqual(SPEAKER['linkedin_url'], LINK)

    def test_untrusted_values_rejected_before_export(self):
        for change in [dict(source_url='https://example.org/page'),dict(source_url=URL+'?q=1'),
                       dict(checked_on='2027-01-01'),dict(event_date='2024-05-16'),
                       dict(title='Manager 123 123 1234'),dict(company='a@b.com'),dict(topic='<img src=x>')]:
            with self.assertRaises(ValueError):
                checked_row(dict(SPEAKER, **change), TODAY)
        for extra in [dict(email='demo@example.test'),dict(linkedin_url=LINK+'?q=1'),
                      dict(linkedin_url=LINK.replace('linkedin.com','linkedin.com.example'))]:
            with self.assertRaises(ValueError):
                reviewed([dict(SPEAKER, **extra)], TODAY)
        with self.assertRaises(ValueError):
            reviewed([SPEAKER,SPEAKER],TODAY)
        with self.assertRaises(ValueError):
            consolidate([dict(SPEAKER,name=str(i)) for i in range(401)])

    def test_empty_transport_never_becomes_publication(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(RuntimeError):
            candidates([], TODAY)
        with patch('preview.public_pages', side_effect=AssertionError('Network attempt')), \
                patch.object(sys,'argv',['preview.py']), contextlib.redirect_stdout(io.StringIO()):
            main()

    def test_sql_is_an_explicit_local_export_and_respects_the_review_boundary(self):
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stderr(io.StringIO()):
            path = Path(tmp)/'sample.json'
            now = dt.datetime.now(dt.timezone.utc).date()
            sample = dict(SPEAKER, event_date=(now-dt.timedelta(days=3)).isoformat(), checked_on=now.isoformat(),
                          source_url='https://ics.uci.edu/event/test/')
            def export(row):
                path.write_text(json.dumps([row]))
                with patch.object(sys,'argv',['preview.py','--reviewed',str(path),'--seed-sql']), \
                        contextlib.redirect_stdout(io.StringIO()) as stream:
                    main()
                return stream.getvalue()
            sql = export(sample)
            self.assertIn('insert into public.networking_discovery_events',sql)
            self.assertNotIn('priority_directory',sql)
            self.assertIn('do nothing',sql)
            with self.assertRaises(SystemExit):
                export(dict(sample, title='Analyst $people$'))
            with patch.object(sys, 'argv', ['preview.py','--fetch','--seed-sql']), self.assertRaises(SystemExit):
                main()
