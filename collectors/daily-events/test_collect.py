import unittest,datetime as dt,json
from collect import Page,candidates,event_records,collect,safe_url
from analyse import validate,check_event

SOURCE={"name":"Test UCI event","listing":"https://ics.uci.edu/events/","host":"ics.uci.edu","pattern":r"^/event/[^/]+/?$","seeds":[]}
URL="https://ics.uci.edu/event/example/"
TODAY=dt.date(2026,12,24)
def fixture(**kwargs):
    node={"@type":"EducationEvent","name":"Data seminar","startDate":"2027-01-08T13:00:00-08:00","location":{"name":"Campus"},"description":"Data analytics and research career preparation."}
    node.update(kwargs)
    return Page('<script type="application/ld+json">'+json.dumps({"@graph":[node]})+'</script>')

class Tests(unittest.TestCase):
    def test_candidate_allowlist(self):
        landing=Page('<a href="/event/example/?utm_x=1">a</a><a href="https://evil.example/event/bad">b</a><a href="/jobs/">c</a>')
        self.assertEqual(candidates(landing,SOURCE),[URL])
        with self.assertRaises(ValueError): safe_url("http://ics.uci.edu/event/x","ics.uci.edu")
    def test_record_and_hash(self):
        result=list(event_records(fixture(),URL,SOURCE,TODAY)); self.assertEqual(len(result),1)
        self.assertEqual(result[0]["title"],"Data seminar")
        self.assertEqual(check_event(result[0]),result[0])
        with self.assertRaises(ValueError): check_event({**result[0],"title":"changed"})
    def test_cancelled_expired_unsourced(self):
        for page in (fixture(eventStatus="https://schema.org/EventCancelled"),fixture(startDate="2025-01-01"),fixture(startDate="unknown"),Page("<h1>No structured date</h1>")):
            self.assertEqual(list(event_records(page,URL,SOURCE,TODAY)),[])
    def test_robots_and_report(self):
        def blocked(url,host): return "User-agent: *\nDisallow: /"
        result,report=collect([SOURCE],TODAY,blocked);self.assertEqual(result,[]);self.assertEqual(report[0]["errors"],1)
    def test_analysis_validation(self):
        event=list(event_records(fixture(),URL,SOURCE,TODAY))[0]
        ok={"themes":["data"],"evidence":["Data seminar"],"suggested_questions":["Which skills are useful?"],"uncertainties":[]}
        self.assertEqual(validate(ok,event),ok)
        with self.assertRaises(ValueError): validate({**ok,"evidence":["Made up"]},event)
        with self.assertRaises(ValueError): validate({**ok,"themes":["fabricated"]},event)
        with self.assertRaises(ValueError): validate({**ok,"unexpected":"personal data"},event)
if __name__=="__main__": unittest.main()
