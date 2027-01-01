import tempfile
import time
import unittest
from unittest.mock import patch, Mock
from pathlib import Path
import worker as w

GOOD = w.FIXTURE
CASES = [
    (GOOD, True),
    (dict(GOOD, claims=[w.SAMPLE, dict(w.SAMPLE, Title="Manager")]), False),
    (dict(GOOD, claims=[]), False),
    (dict(GOOD, claims=[{}]), False),
    (dict(GOOD, card=dict(w.SAMPLE, Email="excluded")), False),
    (dict(GOOD, claims=[w.SAMPLE]*5), False),
    (dict(GOOD, card=None), False),
    (dict(GOOD, claims=[dict(w.SAMPLE, Name="")]), False),
    (None, False),
    (dict(GOOD, claims=[w.SAMPLE]*4), True),
]


class Offline(unittest.TestCase):
    def setUp(self):
        net = patch.object(w, "request", side_effect=AssertionError("network forbidden"))
        self.net = net.start()
        self.addCleanup(net.stop)
        self.calls = []

    def call(self, op, **data):
        self.calls.append((op, data))
        if op == "claim":
            return dict(id=1, lease="a", payload=GOOD)

    def run_step(self, prediction, running=lambda: True, idle=lambda m: True):
        return w.step(self.call, w.MODEL, running, prediction, idle)

    def test_rules(self):
        for item, expected in CASES:
            self.assertIs(w.supported(item), expected)

    def test_priority(self):
        self.run_step(None, idle=lambda m: False)
        self.run_step(None, running=lambda: False)
        self.assertEqual(self.calls, [])

    def test_yield(self):
        self.run_step(Mock(side_effect=w.YieldWork))
        self.assertEqual(self.calls[-1][0], "yield")

    def test_fail(self):
        self.run_step(Mock(side_effect=TimeoutError))
        self.assertEqual(self.calls[-1][0], "fail")

    def test_no_claim_on_missing_telemetry(self):
        with patch.object(w, "primary_idle", side_effect=TimeoutError):
            self.assertRaises(TimeoutError, w.step, self.call, w.MODEL, lambda: True)
        self.assertFalse(self.calls)

    def test_finish(self):
        for output, label in [(True, "consistent"), (False, "review"), ("true", "review")]:
            self.assertEqual(self.run_step(lambda *args: output), label)
            op, data = self.calls[-1]
            self.assertEqual(op, "finish")
            self.assertEqual(data["result"]["decision"], label)
            self.assertNotIn("Alex", str(data))

    def test_lost_ack(self):
        def lost(op, **kwargs):
            data = self.call(op, **kwargs)
            if op == "finish":
                raise TimeoutError
            return data
        self.assertRaises(TimeoutError, w.step, lost, w.MODEL, lambda: True,
                          lambda *args: True, lambda m: True)
        self.assertEqual([op for op, _ in self.calls], ["claim", "finish"])

    def test_model_detection(self):
        self.net.side_effect = None
        self.net.return_value = {"models": [{"name": w.MODEL}]}
        self.assertTrue(w.installed(w.MODEL))
        self.assertFalse(w.installed("other:1"))
        self.assertFalse(w.installed("remote:cloud"))

    def test_mock_response(self):
        self.net.side_effect = None
        for response, count in [('{"consistent":true}', 1), ('{"consistent":1}', 0), ('oops', 0)]:
            self.net.return_value = {"done": True, "response": response}
            pipe = Mock()
            w.generate(w.MODEL, GOOD, pipe)
            self.assertEqual(pipe.send.call_count, count)

    def test_activation_gate(self):
        with patch.object(w.sys, "argv", ["worker.py", "start"]):
            for op in ["start", "smoke"]:
                self.assertRaises(PermissionError, w.main, op)

    def test_endpoint(self):
        self.assertRaises(ValueError, w.rpc, {"project": "x.invalid", "key": "secret"}, "", "stats")
        self.net.assert_not_called()

    def test_loop_recovery_pause_and_stop(self):
        with tempfile.TemporaryDirectory() as root, patch.object(w, "HOME", Path(root)):
            control = Path(root)/"control"
            states = []
            def display(status, stats):
                states.append(status)
                if status == "empty":
                    control.write_text("pause")
                if status == "paused":
                    control.write_text("stop")
            with patch.object(w, "dashboard", display), patch.object(w.time, "sleep"), \
                    patch.object(w, "rpc", side_effect=[TimeoutError(), {"ready": 0, "expired": 0}]):
                w.loop({"model": w.MODEL}, "fixture")
            self.assertEqual(states, ["starting", "retry / TimeoutError", "empty", "paused", "stopped"])
            self.assertEqual(control.read_text(), "stop")

    def test_dashboard(self):
        with tempfile.TemporaryDirectory() as root, patch.object(w, "HOME", Path(root)):
            w.dashboard("paused", {"done": 4, "other": "<script>"})
            page = (Path(root)/"dashboard.html").read_text()
            self.assertIn("paused", page)
            self.assertNotIn("<script>", page)


if __name__ == "__main__":
    if not unittest.main(exit=False).result.wasSuccessful():
        raise SystemExit(1)
    start = time.perf_counter()
    results = sum(w.supported(item) == expected for _ in range(2000) for item, expected in CASES)
    print(f"Offline rules benchmark: {results}/20000 correct in {time.perf_counter()-start:.3f}s. No inference.")
