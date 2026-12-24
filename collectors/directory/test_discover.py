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

class ExpandedDirectoryTest(unittest.TestCase):
    def test_explicit_cards_and_sections(self):
        from leadership import pairs
        source={'mode':'pairs','start':'Executive Leadership','stop':'Board of Directors'}
        body='<h2>Other board</h2><p>Outside Person</p><p>Chief Officer</p><h2>Executive Leadership</h2><div><h3>Test Person</h3><p>Chief Marketing Officer</p></div><div>Next Person<br>Senior Vice President, Finance</div><h3>Not Person</h3><p>Former Chief Executive Officer</p><h2>Board of Directors</h2><p>Other Person</p><p>Chief Executive Officer</p>'
        self.assertEqual(list(pairs(body,source)),[('Test Person','Chief Marketing Officer'),('Next Person','Senior Vice President, Finance')])
        self.assertEqual(list(pairs(body,{'mode':'pairs','start':'nonexistent'})),[])
    def test_university_leaders_and_programme(self):
        from leadership import pairs
        self.assertEqual(list(pairs('<h2>Chancellor</h2><p>Test Person, Chancellor</p><p>Another Person, Vice Provost, Research</p>',{'mode':'comma','start':'Chancellor'})),[('Test Person','Chancellor'),('Another Person','Vice Provost, Research')])
        self.assertEqual(list(pairs('<h1>Our Leadership</h1><h2>Dean Test Person</h2><h2>Graduate Program Faculty Directors</h2><p>Other Person</p><p>Master in Management</p>',{'mode':'merage','start':'Our Leadership'})),[('Test Person','Dean, Paul Merage School of Business'),('Other Person','Graduate Program Faculty Director, Master in Management')])
    def test_schema_graph_references(self):
        today=dt.date(2026,12,24)
        nodes={'@graph':[{'@type':['EducationEvent'],'name':'Test seminar','startDate':'2027-01-02','speaker':{'@id':'#speaker'}},{'@id':'#speaker','@type':['Person'],'name':'Test Person','jobTitle':'Chief Data Officer','worksFor':{'@id':'#company'}},{'@id':'#company','@type':'Organization','name':'Demo Corp'}]}
        page=d.web.Page('<script type="application/ld+json">'+json.dumps(nodes)+'</script>')
        self.assertEqual(list(d.speakers(page,{'name':'UCI'},'https://ics.uci.edu/event/test/',today))[0]['company'],'Demo Corp')
