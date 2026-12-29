import datetime as dt
import io
from contextlib import redirect_stderr, redirect_stdout
from email.message import Message
from unittest import TestCase
from unittest.mock import patch

import fetch_pages as pages

TODAY = dt.date(2026, 12, 29)
MERAGE = 'https://merage.uci.edu'
ICS = 'https://ics.uci.edu'
EVENT = MERAGE + '/events/2023/02/spotlight-022323.html'
TALK = ICS + '/event/career-panel/'
ALLOW = 'User-agent: *\nAllow: /'
PAGE = '<html><a href="https://www.linkedin.com/in/demo">Profile</a></html>'


class DiscoveryTransport(TestCase):
    def collect(self, bodies, seeds=(), today=TODAY, **kwargs):
        calls = []

        def fake(url):
            calls.append(url)
            if url in bodies:
                value = bodies[url]
                if isinstance(value, Exception):
                    raise value
                return value
            if url.endswith('/robots.txt'):
                return ALLOW
            return PAGE

        output = io.StringIO()
        stdout = io.StringIO()
        with redirect_stderr(output), redirect_stdout(stdout):
            rows = list(pages.public_pages(seeds, today, fetcher=fake, delay=0, **kwargs))
        self.assertEqual(stdout.getvalue(), '')
        self.assertNotIn('/event', output.getvalue())
        self.assertNotIn('linkedin', output.getvalue())
        self.assertNotIn('personal', output.getvalue())
        return [url for url, html in rows], calls

    def test_only_exact_event_urls(self):
        self.assertTrue(pages.allowed_event(EVENT))
        self.assertTrue(pages.allowed_event(TALK))
        for bad in [None, 123, MERAGE + '/events/', TALK[:-1], TALK + '?', EVENT + '#',
                    EVENT + '\n', EVENT.replace('https:', 'http:'), EVENT.replace('02/', '13/'),
                    EVENT.replace('02/', '00/'), TALK.replace('.edu', '.edu:443'),
                    TALK.replace('.edu', '.edu.example'), TALK.replace('ics.', 'user@ics.'),
                    TALK.replace('career', '%63areer'), TALK.replace('career', '../career'),
                    TALK.replace('career', 'other/../career'), TALK + 'x', TALK + '?id=1']:
            self.assertFalse(pages.allowed_event(bad), bad)

    def test_seeds_precede_discovery_and_external_pages_are_never_fetched(self):
        listing = '''<a href="/events/2023/02/spotlight-022323.html">duplicate</a>
        <a href="/events/2025/05/demo.html">new</a>
        <a href="/events/a/../2025/05/nested.html">traversal</a>
        <a href="https://ics.uci.edu/event/alien/">cross-host</a>
        <a href="https://example.org/">outside</a>'''
        other = ICS + '/event/other/'
        sitemap = '<urlset><url><loc>' + other + '</loc></url></urlset>'
        rows, calls = self.collect({MERAGE + '/events/': listing, ICS + '/sitemap.xml': sitemap},
                                   [EVENT, TALK, EVENT, 'https://example.org/', TALK + '#a'])
        self.assertEqual(rows[:2], [EVENT, TALK])
        self.assertCountEqual(rows[2:], [other, MERAGE + '/events/2025/05/demo.html'])
        self.assertEqual(len(calls), 10)
        self.assertEqual(len(set(calls)), 10)

    def test_robots_failure_and_disallowed_pages_do_not_affect_other_host(self):
        for bad in ['', '<h1>Not available</h1>', TimeoutError('personal'),
                    'User-agent: *\nDisallow: /events/', ALLOW + '\nDisallow: /events/*/02/']:
            rows, calls = self.collect({MERAGE + '/robots.txt': bad}, [EVENT, TALK], max_pages=1)
            self.assertEqual(rows, [TALK])
            self.assertNotIn(EVENT, calls)
            self.assertEqual(calls.count(MERAGE + '/robots.txt'), 1)
        with patch.object(pages.time, 'sleep') as sleep:
            self.collect({ICS + '/robots.txt': ALLOW + '\nCrawl-delay: 3'}, [TALK], max_pages=1)
            sleep.assert_called_with(3)

    def test_request_budget_includes_failures_and_zero_means_no_io(self):
        urls = [ICS + '/event/panel-' + str(i) + '/' for i in range(100)]
        listing = ''.join(f'<a href="{url}">panel</a>' for url in urls)
        bodies = {url: TimeoutError('personal') for url in urls}
        bodies[ICS + '/events/'] = listing
        rows, calls = self.collect(bodies, max_pages=500)
        self.assertFalse(rows)
        self.assertEqual(len(calls), 30)
        self.assertEqual(self.collect(bodies, [EVENT], max_pages=0), ([], []))
        with self.assertRaises(ValueError):
            self.collect(bodies, max_pages=0.5)
        rows, calls = self.collect({EVENT: '\0binary', TALK: 'a' * (pages.MAX_BYTES + 1)}, [EVENT, TALK])
        self.assertFalse(rows)

    def test_rotates_years_and_never_requests_out_of_window_merage_months(self):
        urls = [MERAGE + f'/events/{year}/02/panel-{i}.html' for year in range(2022, 2027) for i in range(6)]
        body = ''.join(f'<a href="{url}">panel</a>' for url in urls)
        seeds = [EVENT.replace('2023', '2021'), EVENT.replace('2023', '2027')]
        first, calls = self.collect({MERAGE + '/events/': body}, seeds, max_pages=5)
        second, _ = self.collect({MERAGE + '/events/': body}, seeds, today=TODAY + dt.timedelta(days=1), max_pages=5)
        self.assertEqual(len({url.split('/')[4] for url in first}), 5)
        self.assertNotEqual(set(first), set(second))
        self.assertFalse(set(seeds) & set(calls))

    def test_http_boundary_rejects_wrong_mime_status_size_and_redirects(self):
        class Response(io.BytesIO):
            def __init__(self, content_type, target, status, body):
                super().__init__(body)
                self.headers = Message()
                self.headers['Content-Type'] = content_type
                self.target, self.status = target, status

            def geturl(self):
                return self.target

        self.assertIsNone(pages.NoRedirect().redirect_request(None, None, 302, '', {}, EVENT))
        with patch.object(pages.request, 'build_opener') as build:
            opener = build.return_value
            for args in [('image/jpeg', EVENT, 200, b'image'), ('text/html', TALK, 200, b'html'),
                         ('text/html', EVENT, 302, b'html'), ('text/html', EVENT, 200, b'x' * (pages.MAX_BYTES+1))]:
                opener.open.return_value = Response(*args)
                with self.assertRaises(ValueError):
                    pages._download(EVENT)
            opener.open.return_value = Response('text/html', EVENT, 200, PAGE.encode())
            self.assertEqual(pages._download(EVENT), PAGE)
            self.assertEqual(opener.open.call_args.args[0].get_method(), 'GET')
            self.assertLessEqual(opener.open.call_args.kwargs['timeout'], 15)
