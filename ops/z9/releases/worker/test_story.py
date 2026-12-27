import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import story as s

CASE = dict(reasoning="A low average retention rate can hide differences between customer groups.",
            alternative="The bigger opportunity might instead be improving the experience for all customers.",
            watch="If retention falls equally across groups, I would investigate shared problems first.")
PLAN = dict(**CASE,decision="which customer groups to prioritise for retention",project="analysed customer retention",
            comparison="chart comparing retention rates across customer groups",subject="customer retention")
TAGS = dict.fromkeys(s.MODELS, "demo")
ROW = s.prepare(s.DEMO, {})[0]
FOCUS = {"title_id": "T1", "topic": "customer retention"}
DRAFT = {**CASE, "hypothesis": "One possibility is that the team needs to spot customers at risk of leaving.",
         "proof": "If you have analysed repeat orders, show how the results changed a campaign.",
         "question": "How do you decide which customers to contact first?"}
PASS = dict.fromkeys(s.CRITERIA, True) | {"reason": "Specific and conditional."}


def good(i, *args):
    return [FOCUS, DRAFT, PASS][i]


class Story(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name)

    def test_resume_after_interruption(self):
        def fail(i, *args):
            if i:
                raise RuntimeError("unavailable")
            return FOCUS
        with self.assertRaises(RuntimeError):
            s.execute([ROW], TAGS, self.out, fail)
        calls = []
        def resume(i, *args):
            calls.append(i)
            return good(i)
        result = s.execute([ROW], TAGS, self.out, resume)
        self.assertEqual(result[0]["state"], "human review")
        self.assertEqual(calls, [1, 2])
        s.execute([ROW], TAGS, self.out, resume)
        self.assertEqual(calls, [1, 2])

    def test_rejection_stays_held(self):
        def reject(i, *args):
            return PASS | {"specific": False} if i == 2 else good(i)
        result = s.execute([ROW], TAGS, self.out, reject)
        self.assertEqual(result[0]["issue"], "specific")
        self.assertEqual(s.execute([ROW], TAGS, self.out, good)[0]["state"], "held")

    def test_no_unknown_title_or_topic(self):
        for update in ({"title_id": "T9"}, {"topic": "rocket ships"}):
            with self.assertRaises(ValueError):
                s.validate(0, ROW, FOCUS | update)

    def test_causal_or_personal_claims(self):
        for claim in ("They are expanding.", "You have sales experience.", "Hiring is up 30%.",
                      "This is a replacement.", "Visit https://example.org"):
            with self.assertRaises(ValueError):
                s.validate(1, ROW, DRAFT | {"hypothesis": DRAFT["hypothesis"] + " " + claim})

    def test_boolean_only(self):
        with self.assertRaises(ValueError):
            s.validate(2, ROW, PASS | {"specific": "true"})

    def test_decode_error_bounded(self):
        with patch.object(s, "local", return_value={"message": {"content": "bad JSON"}}) as local:
            result = s.execute([ROW], TAGS, self.out)
            self.assertEqual(local.call_count, 2)
            self.assertEqual(result[0]["state"], "held")

    def test_sparse_evidence(self):
        item = s.DEMO["employers"][0]
        packet = s.DEMO | {"employers": [item | {"days": item["days"][:1]}]}
        row = s.prepare(packet, {})[0]
        self.assertEqual(row["observed_ads"], {})
        self.assertIn("don’t have two", s.facts(row))

    def test_scoped_and_expired_news(self):
        notes = s.read(s.HERE / "notes.json")
        news = notes["SpaceX"]
        for note in (news, news | {"scope": "", "date": "2020-01-01"},
                     news | {"scope": "", "date": "2030-01-01"}):
            self.assertNotIn("note", s.prepare(s.DEMO, {ROW["employer"]: note})[0])
        self.assertIn("note", s.prepare(s.DEMO, {ROW["employer"]: news | {"scope": "analyst"}})[0])

    def test_empty_employer(self):
        self.assertFalse(s.execute([ROW | {"examples": {}, "listings": 0}], TAGS, self.out, good))

    def test_cache_boundary(self):
        original = s.cache_id(ROW, TAGS)
        self.assertNotEqual(original, s.cache_id(ROW | {"listings": 8}, TAGS))
        self.assertNotEqual(original, s.cache_id(ROW, TAGS | {s.MODELS[0]: "new"}))

    def test_html_escapes(self):
        path = self.out / "index.html"
        s.report([ROW | {"employer": "<script>alert(5)</script>"}], [], path)
        self.assertNotIn("<script>", path.read_text(encoding="utf-8"))

    def test_phase_order_and_pilot_reuse(self):
        rows = [ROW | {"employer": str(n)} for n in range(6)]
        calls = []
        def track(i, *args):
            calls.append(i)
            return good(i)
        s.execute(rows, TAGS, self.out, track, limit=5)
        self.assertEqual(calls, [0]*5 + [1]*5 + [2]*5)
        s.execute(rows, TAGS, self.out, track)
        self.assertEqual(calls[15:], [0, 1, 2])

    def test_only_selected_title_and_facts_pass_to_writer(self):
        row = ROW | {"examples": ROW["examples"] | {"T2": "Unrelated Role"},
                     "note": {"date": "2026-12-22", "source": "Orchard", "fact": "An opening.",
                              "url": "private link", "outlook": "opinion"}}
        with patch.object(s, "local", return_value={"message": {"content": json.dumps(DRAFT)}}) as local:
            s.infer(1, row, {"focus": FOCUS}, "")
            payload = local.call_args.args[0]["messages"][1]["content"]
            for forbidden in ("Unrelated Role", "private link", "opinion"):
                self.assertNotIn(forbidden, payload)
            self.assertIn("Customer Retention Analyst", payload)


    def test_distinct_titles_are_bounded(self):
        item = s.DEMO["employers"][0]
        for n in (0, 8, True):
            with self.assertRaises(ValueError):
                s.prepare(s.DEMO | {"employers": [item | {"distinct_titles": n}]}, {})
        row = s.prepare(s.DEMO | {"employers": [item | {"distinct_titles": 2}]}, {})[0]
        self.assertIn("2 distinct titles", s.facts(row))

    def test_timing_skips_held_finished_and_partly_complete(self):
        rows = [ROW | {"employer": str(i)} for i in range(7)]
        pilot = s.execute(rows, TAGS, self.out, good, limit=5)
        for item in pilot:
            item["seconds"] = {"focus": 10, "draft": 20, "review": 30}
        s.save(self.out / "states" / (s.cache_id(rows[5], TAGS) + ".json"),
               {"state": "pending", "focus": FOCUS})
        self.assertAlmostEqual(s.estimate_minutes(rows, pilot, TAGS, self.out), 110/60)
        s.save(self.out / "states" / (s.cache_id(rows[6], TAGS) + ".json"), {"state": "held"})
        self.assertAlmostEqual(s.estimate_minutes(rows, pilot, TAGS, self.out), 50/60)
        self.assertIsNone(s.estimate_minutes(rows, pilot[:2], TAGS, self.out))

    def test_sources_are_dated_and_distinct(self):
        notes = s.read(s.HERE / "notes.json")
        self.assertEqual(len(notes), len({note["url"] for note in notes.values()}))
        for note in notes.values():
            self.assertTrue(note["url"].startswith("https://"))
            self.assertTrue(note["fact"] and note["source"] and note["outlook"])
            self.assertEqual(s.date.fromisoformat(note["date"]).isoformat(), note["date"])


    def test_legacy_reason_excluded_from_decision_and_output(self):
        self.assertEqual(set(s.properties(2, ROW)), set(s.CRITERIA))
        for i, reason in enumerate(("", "x"*351, "line one\nline two", "evidence < advice", None)):
            def legacy(stage, *args):
                return PASS | {"reason":reason} if stage == 2 else good(stage)
            result = s.execute([ROW], TAGS, self.out / str(i), legacy)[0]
            self.assertEqual(result["state"], "human review")
            self.assertIn("All four checks passed", result["review"]["reason"])

    def test_no_explanation_can_override_a_failed_check(self):
        for k in s.CRITERIA:
            def decline(stage, *args):
                return PASS | {k:False,"reason":"x"*999} if stage == 2 else good(stage)
            result = s.execute([ROW], TAGS, self.out / k, decline)[0]
            self.assertEqual(result["state"], "held")
            self.assertEqual(result["issue"], k)
            self.assertNotIn("xxx", result["review"]["reason"])

    def test_flags_required(self):
        verdict = dict.fromkeys(s.CRITERIA, True)
        s.validate(2, ROW, verdict)
        for invalid in ({"reason":"Looks good"}, verdict | {"extra":True},
                        verdict | {"specific":1}, verdict | {"grounded":None}):
            with self.assertRaises(ValueError):
                s.validate(2, ROW, invalid)

    def test_duplicate_flag_not_accepted(self):
        with patch.object(s, "local", return_value={"message":{"content":'{"grounded":false,"grounded":true}'}}):
            with self.assertRaisesRegex(ValueError, "duplicate"):
                s.infer(2, ROW, {"focus":FOCUS,"draft":DRAFT}, "")

    def test_state_roots_stay_separate(self):
        for name in ["HydraStackZ92", "HydraStackZ92Sync"]:
            actual = s.state_root(self.out / name / "versions" / "example",self.out)
            self.assertEqual(actual,self.out / name)



    def revised(self):
        return {**CASE, "hypothesis":"One possibility is that this role helps decide where to focus customer retention efforts.",
                "proof":"If you analysed retention, bring a chart comparing customer groups and explain which group your findings helped prioritise.",
                "question":"Which customer retention decisions would your team want this role to guide?"}

    def test_review_after_change_is_independent(self):
        calls = []
        def answer(i,row,history,retry):
            calls.append(i)
            if len(calls) == 3:
                return PASS | {"grounded":False,"useful":False}
            if len(calls) == 4:
                self.assertEqual(history["rejected"], DRAFT)
                self.assertIn(s.GUIDE["grounded"],retry)
                self.assertIn(s.GUIDE["useful"],retry)
                return self.revised()
            if len(calls) == 5:
                self.assertEqual(history,{"focus":FOCUS,"draft":self.revised()})
                self.assertEqual(retry,"")
            return good(i)
        result=s.execute([ROW],TAGS,self.out,answer)[0]
        self.assertEqual(calls,[0,1,2,1,2])
        self.assertEqual(result["state"],"human review")
        self.assertNotIn("issue",result)
        self.assertIn("Check evidence, practical advice.",s.smoke_text(result))
        self.assertEqual(result["original"]["draft"],DRAFT)
        self.assertEqual(result["draft"],self.revised())
        self.assertEqual(s.execute([ROW],TAGS,self.out,answer)[0], result)
        self.assertEqual(len(calls),5)

    def test_all_four_checks_apply_again(self):
        for k in s.CRITERIA:
            answers = iter([FOCUS,DRAFT,PASS | {"grounded":False},self.revised(),PASS | {k:False}])
            result = s.execute([ROW],TAGS,self.out/k,lambda *a:next(answers))[0]
            self.assertEqual(result["state"],"held")
            self.assertEqual(result["issue"],k)

    def test_invalid_recheck_or_unchanged_text_cannot_pass(self):
        for i,change in enumerate([DRAFT, DRAFT | {"proof":DRAFT["proof"].upper()}, {}, self.revised()]):
            answers = iter([FOCUS,DRAFT,PASS | {"useful":False},change,{"useful":True},{}])
            result=s.execute([ROW],TAGS,self.out/str(i),lambda *a:next(answers))[0]
            self.assertEqual(result["state"],"held")
            self.assertFalse(result["review"]["useful"])
            self.assertIn("revision_issue",result)
            self.assertNotIn("next_step",result)

    def test_resume_recheck(self):
        answers = iter([FOCUS,DRAFT,PASS | {"useful":False},self.revised()])
        def interrupted(*args):
            value=next(answers,None)
            if value is None:
                raise s.Transient("local failure")
            return value
        with self.assertRaises(s.Transient):
            s.execute([ROW],TAGS,self.out,interrupted)
        checkpoint=s.read(next((self.out/"states").glob("*.json")))
        self.assertEqual(checkpoint["state"],"pending")
        calls=[]
        def resume(i,row,history,retry):
            calls.append(i)
            self.assertEqual(history["draft"], self.revised())
            return PASS
        self.assertEqual(s.execute([ROW],TAGS,self.out,resume)[0]["state"],"human review")
        self.assertEqual(calls,[2])

    def test_no_new_sources_or_reviewer_leakage(self):
        with patch.object(s,"local",return_value={"message":{"content":json.dumps(PLAN)}}) as local:
            history={"focus":FOCUS,"draft":self.revised(),"rejected":DRAFT}
            for i in (1,2):
                s.infer(i,ROW,history,"")
                payload=json.loads(local.call_args.args[0]["messages"][1]["content"])
                self.assertNotIn("news", payload)
                self.assertNotIn("posting",payload)
                self.assertEqual("rejected_proposal" in payload,i==1)
                self.assertEqual("proposal" in payload,i==2)

    def test_unchanged_draft_is_not_reviewed_twice(self):
        calls = []
        def same(i,*args):
            calls.append(i)
            return PASS | {"grounded":False,"useful":False} if i==2 else good(i)
        result=s.execute([ROW],TAGS,self.out,same)[0]
        self.assertEqual(calls,[0,1,2,1])
        self.assertEqual(result["state"],"held")


    def test_plan(self):
        draft=s.compose(PLAN,"Customer Retention Analyst")
        s.validate(1, ROW, draft)
        self.assertIn("customer retention",draft["question"])
        for bad in ({"subject":"customer ret"},{"subject":"subscription loyalty"},{"decision":"which loyalty incentives work"},
                    {"comparison":"chart comparing discount structures"},{"project":"."},{"project":"you have planned"}):
            with self.assertRaises(ValueError):
                s.compose(PLAN|bad,"Customer Retention Analyst")

    def test_fresh_plan_after_rejection(self):
        answers=[FOCUS, PLAN, PASS|{"specific":False},PLAN|{"subject":"bad"},
            PLAN|{"decision":"how to compare retention across customer groups"},PASS]
        with patch.object(s,"local",side_effect=[{"message":{"content":json.dumps(a)}} for a in answers]) as calls:
            result=s.execute([ROW],TAGS,self.out)[0]
            self.assertEqual(result["state"],"human review")
            self.assertIn("copy the subject",result["format_retry"])
            self.assertEqual(calls.call_count,6)
            self.assertNotIn("prioritise",calls.call_args_list[3].args[0]["messages"][1]["content"])

    def test_distinct_rewrite_errors(self):
        for n,change in enumerate([DRAFT,{}]):
            answers=iter([FOCUS,DRAFT,PASS|{"specific":False},change,change])
            result=s.execute([ROW],TAGS,self.out/str(n),lambda *a:next(answers))[0]
            self.assertEqual(result["revision_issue"],"rewrite | "+["unchanged","wrong fields"][n])

    def test_six_fields_reviewed_and_shown(self):
        draft=s.compose(PLAN, "Customer Retention Analyst")
        with patch.object(s,"local",return_value={"message":{"content":json.dumps(PASS)}}) as local:
            s.infer(2,ROW,{"focus":FOCUS,"draft":draft},"")
            self.assertEqual(json.loads(local.call_args.args[0]["messages"][1]["content"])["proposal"],draft)
        result=s.execute([ROW],TAGS,self.out,good)[0]
        report=next(self.out.glob("batch-*/review.html")).read_text(encoding="utf-8")
        for line in CASE.values():
            self.assertIn(line,report)
            self.assertIn(line,s.smoke_text(result))

    def test_rejects_missing_repeated_or_unsupported_analysis(self):
        for key in CASE:
            for value in (None, DRAFT["hypothesis"], "Revenue will definitely rise across every market."):
                attempt=dict(DRAFT)
                if value is None:
                    del attempt[key]
                else:
                    attempt[key]=value
                with self.assertRaises(ValueError):
                    s.validate(1,ROW,attempt)

if __name__ == "__main__":
    unittest.main()
