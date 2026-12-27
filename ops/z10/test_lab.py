import unittest
from unittest.mock import patch

import lab

DUTY = "Build a campaign plan with retail partners."
ROW = dict(company_id="fixture",job_id="one",revision="r",title="Account manager",
           employer="Example",url="https://example.org/jobs/1",location="California",
           observed="2026-12-25T16:00:00+00:00",as_of="2026-12-26",body=DUTY*5,
           question="How do priorities change?",department_ads=[dict(day="2026-12-25",ads=8)],
           events=[dict(company_id="fixture",origin="watch",scope="retail",
                        fact="A new campaign tool was announced.",topic="product",
                        dt="2026-12-01",url="https://example.org/news") ])


class TestLab(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.patch = {}

    def fake(self,model,instruction,payload,fields):
        self.calls.append((model,payload))
        event = next(iter(payload.get("events",{})), "")
        samples = [dict(duty=DUTY,event_id=event),
                   dict(role="Plan retail campaigns.",strategy="Bring a campaign calendar.",
                        ask="How does a partner approve the plan?",
                        implication="The tool could affect how plans are shared." if event else ""),
                   dict(accuracy=4,advice=4,specificity=4,writing=4,company=4 if event else 0,
                        coherent=True,unsupported=False,reason="Matches the posting.")]
        answer = samples[lab.MODELS.index(model)]
        answer.update({k:v for k,v in self.patch.items() if k in fields})
        return answer,500

    def evaluate(self,**changes):
        self.patch = changes
        return lab.run(lab.prepare(ROW),"B",self.fake)

    def test_matched(self):
        a,b = lab.pair(ROW,self.fake)
        self.assertEqual([x[0] for x in self.calls],list(lab.MODELS)*2)
        self.assertTrue(all(x[1]["body"]==ROW["body"] for x in self.calls))
        self.assertTrue(all(not x[1].get("events") for x in self.calls[:3]))
        self.assertTrue(all(x[1]["events"] for x in self.calls[3:]))
        self.assertEqual((a["weight_base"],b["weight_base"]),(80,100))
        self.assertEqual(a["score"],b["score"])
        self.assertEqual(lab.summary([[a,b]])["used"],1)
        with self.assertRaises(ValueError):
            lab.summary([[a,dict(b,job="other")]])

    def test_sparse(self):
        b = lab.pair(dict(ROW,events=[]),self.fake)[1]
        self.assertIsNone(b["source"])
        self.assertEqual(b["draft"]["implication"],"")
        self.assertEqual(b["status"],"human_review")

    def test_excluded(self):
        for row in [dict(ROW,observed="2026-10-01T12:00:00+00:00"),dict(ROW,body=""),
                    dict(ROW,events=[dict(ROW["events"][0],company_id="other")]),
                    dict(ROW,events=[dict(ROW["events"][0],origin="headline")])]:
            self.assertEqual(lab.pair(row,self.fake)[0]["status"],"insufficient")
        self.assertFalse(self.calls)

    def test_dates(self):
        for day in ("2025-01-01","2027-12-01"):
            self.assertFalse(lab.prepare(dict(ROW,events=[dict(ROW["events"][0],dt=day)]))["events"])

    def test_no_unsupported(self):
        for changes in [dict(accuracy=3),dict(unsupported=True),dict(coherent=False),
                        dict(duty="A fake duty long enough for a quote."),
                        dict(event_id="invented"),dict(strategy="Claim 37% growth."),
                        dict(company=0),dict(ask="")]:
            self.assertEqual(self.evaluate(**changes)["status"],"held",changes)

    def test_style_not_safety(self):
        result = self.evaluate(writing=0)
        self.assertEqual(result["score"],90)
        self.assertEqual(result["status"],"human_review")

    def test_failure(self):
        self.assertEqual(self.evaluate(accuracy=True)["status"],"error")
        self.assertEqual(self.evaluate(accuracy=6)["status"],"error")
        with patch("lab.http.client.HTTPConnection") as client:
            response=client.return_value.getresponse.return_value
            response.status=500
            result=lab.run(lab.prepare(ROW),"B")
            self.assertEqual(result["status"],"error")
            client.assert_called_once_with("127.0.0.1",11434,timeout=300)
            response.status=200
            response.read.return_value=b'{"done":true,"prompt_eval_count":16000}'
            self.assertEqual(lab.run(lab.prepare(ROW),"B")["status"],"error")

    def test_questions(self):
        result=self.evaluate()
        self.assertEqual(result["separate_interview_prompt"],ROW["question"])
        self.assertNotIn("question_only",self.calls[-1][1])
        self.assertNotIn("question_only",self.calls[-2][1])
        self.assertEqual(result["observed_ads"]["days"],1)


if __name__=="__main__":
    unittest.main()
