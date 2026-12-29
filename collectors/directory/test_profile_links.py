"""Synthetic pages only. The fixture fetcher never opens a network connection."""
from contextlib import redirect_stdout
import datetime as dt
import io
import json
import unittest

import discover as d
from profile_links import canonical

LINK = 'https://www.linkedin.com/in/Test-Person_42'
OTHER = 'https://www.linkedin.com/in/Second-Person'
EVENT = 'https://ics.uci.edu/event/synthetic/'
LISTING = 'https://ics.uci.edu/events/'


def schema(data):
    return '<script type="application/ld+json">' + json.dumps(data) + '</script>'


def speaker(**fields):
    return {'@type': 'Person', 'name': 'Test Person', 'jobTitle': 'Director',
            'worksFor': {'name': 'Example'}, **fields}


def event(**fields):
    return {'@type': 'Event', 'name': 'Synthetic Seminar', 'startDate': '2027-01-02', **fields}


def card(extra, name='Test Person'):
    return f'<article><h3>{name}</h3><p>Chief Financial Officer</p>{extra}</article>'


class ProfileLinksTest(unittest.TestCase):
    def collect(self, leadership='', seminar=''):
        calls = []

        def fake(url, host):
            calls.append(url)
            if url.endswith('/robots.txt'):
                return 'User-agent: *\nAllow: /'
            return {d.EDWARDS: leadership, EVENT: seminar,
                    LISTING: f'<a href="{EVENT}">Test</a>'}.get(url, '')

        output = io.StringIO()
        with redirect_stdout(output):
            rows = d.discover(dt.date(2026, 12, 24), fake, delay=0)
        self.assertFalse(any('linkedin' in url.lower() for url in calls))
        self.assertNotIn('Test Person', output.getvalue())
        self.assertNotIn('https://', output.getvalue())
        self.assertIn('Public LinkedIn profiles:', output.getvalue())
        json.dumps(rows)
        return rows

    def test_canonical(self):
        self.assertEqual(canonical('https://uk.linkedin.com/in/Test-Person_42/?trk=campaign#top'), LINK)
        self.assertEqual(canonical('https://linkedin.com/in/Test-Person_42'), LINK)
        for value in [None, {}, 'http://linkedin.com/in/name', '//linkedin.com/in/name',
                      'https://linkedin.com@evil.example/in/name', 'https://foo.linkedin.com/in/name',
                      'https://linkedin.com.evil.example/in/name', 'https://linkedin.com:443/in/name',
                      'https://linkedin.com/company/name', 'https://linkedin.com/in/' + 'x' * 101,
                      LINK + '%2fother', LINK + '\n', LINK + '/posts', LINK + '/..', LINK + 'é']:
            with self.subTest(value=value):
                self.assertIsNone(canonical(value))

    def test_leadership_card_icon_with_sibling(self):
        content = card(f'<div><a href="{LINK}/?trk=test" aria-label="LinkedIn"><svg></svg></a></div>')
        content += card(f'<a href="{OTHER}">LinkedIn</a>', 'Second Person') + card('', 'Third Person')
        a, b, c = self.collect(content)
        self.assertEqual(a['linkedin_url'], LINK)
        self.assertEqual(a['source_url'], d.EDWARDS)
        self.assertEqual(b['linkedin_url'], OTHER)
        self.assertNotIn('linkedin_url', c)

    def test_exclude_unbound_and_ambiguous_links(self):
        anchor = f'<a href="{LINK}">LinkedIn</a>'
        for body in (card('') + anchor, f'<div>{card("")}{anchor}</div>',
                     card(f'<footer>{anchor}</footer>'),
                     card(f'<nav>{anchor}</nav>'), card(f'<div class="social-menu">{anchor}</div>'),
                     card(f'<a href="{LINK}" aria-label="Second Person">LinkedIn</a>'),
                     card(anchor + f'<a href="{OTHER}">LinkedIn</a>'),
                     card('<h3>Second Person</h3><p>Chief Executive Officer</p>' + anchor),
                     card('<a href="https://linkedin.com/company/example">LinkedIn</a>')):
            with self.subTest(body=body):
                rows = self.collect(body)
                self.assertTrue(rows)
                self.assertFalse(any('linkedin_url' in r for r in rows))

    def test_leadership_structured_metadata_only_augments_matching_rows(self):
        leader = speaker(jobTitle='Chief Financial Officer', worksFor={'name': 'Edwards Lifesciences'},
                         sameAs={'@id': LINK})
        body = card('') + schema({'@graph': [leader, speaker(sameAs=OTHER),
                                             dict(leader, worksFor='Different', sameAs=OTHER),
                                             dict(leader, name='Another Person', sameAs=OTHER)]})
        row, = self.collect(body)
        self.assertEqual(row['linkedin_url'], LINK)

    def test_speaker_reference_and_attendee(self):
        person = speaker(sameAs=['https://example.org', LINK + '?tracking=discard'], **{'@id': '#a'})
        data = {'@graph': [event(speaker={'@id': '#a'}, attendee=speaker(sameAs=OTHER)), person]}
        row, = self.collect(seminar=schema(data))
        self.assertEqual(row['linkedin_url'], LINK)
        self.assertEqual(row['source_url'], EVENT)
        self.assertEqual(row['kind'], 'speaker')
        data['@graph'].append(dict(person, sameAs=OTHER))
        row, = self.collect(seminar=schema(data))
        self.assertNotIn('linkedin_url', row)

    def test_name_anchor_and_nested_employee(self):
        body = card('').replace('Test Person', f'<a href="{LINK}">Test Person</a>')
        row, = self.collect(body)
        self.assertEqual(row['linkedin_url'], LINK)
        body = card(f'<button>Read bio</button><a href="{LINK}" aria-label="View Test Person on LinkedIn"></a>')
        row, = self.collect(body)
        self.assertEqual(row['linkedin_url'], LINK)
        person = speaker(jobTitle='Chief Financial Officer', worksFor='Edwards Lifesciences', sameAs=LINK)
        body = card('') + schema({'@type': 'Organization', 'name': 'Edwards Lifesciences', 'employee': person})
        row, = self.collect(body)
        self.assertEqual(row['linkedin_url'], LINK)

    def test_conflict_with_card_or_other_person(self):
        content = schema(event(performer=speaker(url=LINK)))
        conflict = f'<div><h3>Test Person</h3><p>Director, Example</p><a href="{OTHER}">LinkedIn</a></div>'
        row, = self.collect(seminar=content + conflict)
        self.assertNotIn('linkedin_url', row)
        rows = self.collect(card(f'<a href="{LINK.lower()}">LinkedIn</a>', 'Second Person'), content)
        self.assertEqual(len(rows), 2)
        self.assertFalse(any('linkedin_url' in r for r in rows))

    def test_duplicate_speaker_conflict_and_page_cap(self):
        row, = self.collect(seminar=schema(event(speaker=[speaker(url=LINK), speaker(sameAs=OTHER)])))
        self.assertNotIn('linkedin_url', row)
        rows = self.collect(seminar=schema(event(speaker=[speaker(name=f'Test Person{i}') for i in range(50)])))
        self.assertEqual(len(rows), 35)

    def test_same_name_at_same_employer_with_a_different_title(self):
        data = event(speaker=[speaker(), speaker(jobTitle='Vice President', url=LINK)])
        row, = self.collect(seminar=schema(data))
        self.assertEqual(row['title'], 'Director')
        self.assertNotIn('linkedin_url', row)
