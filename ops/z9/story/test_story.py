import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import story as s

TAGS = dict.fromkeys(s.MODELS, "demo")
ROW = s.prepare(s.DEMO, {})[0]
FOCUS = {"title_id": "T1", "topic": "customer retention"}
DRAFT = {"hypothesis": "One possibility is that the team needs to spot customers at risk of leaving.",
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


if __name__ == "__main__":
    unittest.main()
