"""Synthetic public event programmes. No network or database."""
import datetime as dt
import json
import unittest

from extract import extract_events


TODAY = dt.date(2026, 12, 29)
ICS = 'https://ics.uci.edu/event/fixture/'
MERAGE = 'https://merage.uci.edu/events/2023/02/example-022323.html'
LINK = 'https://www.linkedin.com/in/fixture-01'
SECOND = 'https://www.linkedin.com/in/fixture-02'
PERSON = {'@type': 'Person', 'name': 'Test Person', 'jobTitle': 'Marketing Analyst',
          'worksFor': {'name': 'Example Labs'}, 'sameAs': [LINK + '/?trk=test']}
EVENT = {'@type': 'EducationEvent', 'startDate': '2023-02-23T19:00:00-08:00', 'name': 'Panel',
         'speaker': PERSON}
PANEL = f"""<h1>Career panel</h1><h2>Speakers</h2>
<p><a href="{LINK}">Test Person, EMBA 2021</a><br>Sales Director, Example Labs</p>"""


def schema(data):
    return '<script type="application/ld+json">' + json.dumps(data) + '</script>'


class ArchiveExtractTest(unittest.TestCase):
    def test_structured_references_and_strict_fields(self):
        person = dict(PERSON, worksFor={'@id': '#org'}, email='personal@example.org',
                      telephone='555-011-1234', **{'@id': '#p'})
        org = {'@id': '#org', '@type': 'Organization', 'name': 'Example Labs', 'url': SECOND}
        event = dict(EVENT, speaker={'@id': '#p'}, attendee=dict(PERSON, name='Attending Guest'))
        body = schema({'@graph': [event, person, org]})
        self.assertEqual(extract_events(body, ICS, TODAY), [
            dict(name='Test Person', title='Marketing Analyst', company='Example Labs',
                 event_date='2023-02-23', source_url=ICS, topic='Panel', linkedin_url=LINK)])
        self.assertEqual(extract_events(body + schema(person), ICS, TODAY), [])

    def test_five_calendar_years_and_valid_dates_only(self):
        for today, date, ok in [
            (TODAY, '2021-12-28', False), (TODAY, '2021-12-29', True),
            (TODAY, '2026-12-28', True), (TODAY, '2026-12-29', False),
            (TODAY, '2027-02-01', False), (TODAY, '2024-02-30', False),
            (TODAY, '2024-02-29T99:00', False), (TODAY, '2024-01-01junk', False),
            (dt.date(2028, 2, 29), '2023-02-28', True),
            (dt.date(2028, 2, 29), '2023-02-27', False),
        ]:
            self.assertEqual(bool(extract_events(schema(dict(EVENT, startDate=date)), ICS, today)), ok, date)

    def test_cancelled_invalid_and_non_speakers(self):
        for patch in [{'eventStatus': 'https://schema.org/EventCancelled'},
                      {'name': 'Postponed panel'}, {'eventStatus': 'EventRescheduled'},
                      {'speaker': None, 'attendee': PERSON}, {'speaker': [], 'organizer': PERSON},
                      {'speaker': dict(PERSON, **{'@type': 'Organization'})},
                      {'speaker': dict(PERSON, worksFor=[])},
                      {'speaker': dict(PERSON, name='oneword')},
                      {'speaker': dict(PERSON, jobTitle='Director personal@example.org')},
                      {'speaker': dict(PERSON, jobTitle='call 555 555 1234')},
                      {'speaker': dict(PERSON, jobTitle='Former Director')}]:
            self.assertEqual(extract_events(schema(dict(EVENT, **patch)), ICS, TODAY), [], patch)

    def test_untrusted_and_ambiguous_profiles_are_never_assigned(self):
        for links in [[LINK, SECOND], ['https://www.linkedin.com/company/fixture'],
                      ['https://www.linkedin.com.evil.org/in/fixture-01'], ['https://linkedin.com@evil.org/in/p'],
                      ['javascript:alert(0)'], [{'@id': LINK + '/posts'}]]:
            row, = extract_events(schema(dict(EVENT, speaker=dict(PERSON, sameAs=links))), ICS, TODAY)
            self.assertIsNone(row['linkedin_url'])
        rows = extract_events(schema(dict(EVENT, speaker=[PERSON, dict(PERSON, name='Other Person')])), ICS, TODAY)
        self.assertEqual([row['linkedin_url'] for row in rows], [None, None])

    def test_merage_linked_speakers_only(self):
        body = f"""<nav><a href="{SECOND}">Speakers</a></nav><div>February 23, 2023</div>{PANEL}
        <p><strong><a href="{SECOND}/?trk=a">Next Person, FTMBA 2022</a></strong><br />
        Associate Marketing Manager, Demo Company</p><h3>Attendees</h3>
        <p>Other Person, MBA 2019<br>Analyst, Other Company</p>"""
        rows = extract_events(body, MERAGE, TODAY)
        self.assertEqual([(r['name'], r['title'], r['company'], r['linkedin_url']) for r in rows],
                         [('Test Person', 'Sales Director', 'Example Labs', LINK),
                          ('Next Person', 'Associate Marketing Manager', 'Demo Company', SECOND)])
        self.assertEqual(rows[0]['event_date'], '2023-02-23')

    def test_merage_three_line_cards_and_degree_formats(self):
        for label, title in [("Test Person MFin '23", 'Servicing & Loyalty Analytics Senior Associate'),
                             ('Test Person(Opens in new tab)', 'Private Equity Analyst'),
                             ('Test Person', 'Strategic Partnerships Lead, AI & Next-Gen Computing'),
                             ('Test Person MBA 2023', 'Program Management Office, Team Consultant'),
                             ('Test Person EMBA 2024', 'Director - Intelligent Devices, Sales')]:
            body = f"""<title>Finance day | Paul Merage School of Business | UCI</title>
            <h2>Event Schedule</h2><div><a href="{LINK}">{label}</a>
            <h3>{title}</h3><p>Example Labs</p></div>"""
            row, = extract_events(body, MERAGE, TODAY)
            self.assertEqual((row['name'], row['title'], row['company'], row['topic'], row['linkedin_url']),
                             ('Test Person', title, 'Example Labs', 'Finance day', LINK))

    def test_unlinked_alumni_panel_and_missing_link(self):
        body = """<h1>Alumni panel meeting</h1><p>Our alumni will share their experiences.</p>
        <p>Test Person<br>MPAc ‘21<br>Senior Accountant at Example Labs</p>"""
        row, = extract_events(body, MERAGE, TODAY)
        self.assertEqual(row['company'], 'Example Labs')
        self.assertIsNone(row['linkedin_url'])

    def test_unlinked_degree_does_not_use_a_nearby_profile(self):
        for body in [PANEL.replace(LINK, 'https://linkedin.com/company/example'),
                     PANEL.replace('href=', 'title="Other Person" href='),
                     PANEL.replace('href=', 'href="https://www.linkedin.com/in/another" href=')]:
            row, = extract_events(body + f'<footer><a href="{SECOND}">Test Person</a></footer>', MERAGE, TODAY)
            self.assertIsNone(row['linkedin_url'])
        self.assertEqual(extract_events('<div hidden>' + PANEL + '</div>', MERAGE, TODAY), [])

    def test_merage_missing_wrong_and_conflicting_dates(self):
        for url in [ICS, MERAGE.replace('023', '024'), MERAGE.replace('022323', '023023'),
                    MERAGE.replace('022323', '032323'), MERAGE.replace('022323', 'unknown'),
                    MERAGE.replace('.edu/', '.edu.evil.org/')]:
            self.assertEqual(extract_events(PANEL, url, TODAY), [], url)
        for body in ['<div>February 22, 2023</div>', '<time datetime="2023-03-05"></time>',
                     '<div>Cancelled</div>', schema(dict(EVENT, eventStatus='EventCancelled')),
                     schema(dict(EVENT, startDate='2023-02-24')),
                     schema(dict(EVENT, startDate='bad'))]:
            self.assertEqual(extract_events(body + PANEL, MERAGE, TODAY), [], body)
