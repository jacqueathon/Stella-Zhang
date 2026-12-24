import datetime as dt
import json
import unittest
import discover as d


class DirectoryTest(unittest.TestCase):
    def test_leaders(self):
        html = '<h3>Test Person</h3><p>Corporate Vice President,<br>Finance</p><h3>Our leaders</h3><p>About</p>'
        items = list(d.leaders(html, 'Test', d.EDWARDS, dt.date.today()))
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]['title'], 'Corporate Vice President, Finance')
        self.assertEqual(items[0]['id'], d.row('Test Person','New title','Test','Test',d.EDWARDS,'2026-01-01','leadership')['id'])

    def test_event(self):
        today = dt.date(2026, 12, 24)
        person = {'@type':'Person','name':'Test Person','jobTitle':'Director','worksFor':{'name':'Example'},'alumniOf':{'name':'UCI'}}
        event = {'@type':'Event','name':'Analytics Expo','startDate':'2027-01-02','attendee':person}
        def run():
            page=d.web.Page('<script type="application/ld+json">'+json.dumps(event)+'</script>')
            return list(d.speakers(page,{'name':'University'},'https://ics.uci.edu/event/test/',today))
        self.assertEqual(run(), [])
        event['performer']=person
        self.assertEqual(run()[0]['school'],'UCI')
        event['eventStatus']='EventCancelled'
        self.assertEqual(run(), [])
        event.update(startDate='2025-12-12',eventStatus='')
        self.assertEqual(run(), [])

    def test_private_or_incomplete(self):
        for value in ['','Former director','email@example.com','555-123-4567']:
            self.assertIsNone(d.row('Test Person',value,'Test','Test',d.EDWARDS,'2026-01-01','speaker'))
