# Shaun Version 73 | Networking prompt retries

Branch xzacutionar/network-prompt-retry from 8f554f4. See draft PR for commit.
The shared generator now separates instructions from JSON values. The 10 to 18 word target is guidance only. Existing acceptance criteria remain in force.

From the repository root run python -m unittest discover -s collectors/network-plan and python -m unittest discover -s collectors/network-lab (8 passed each here). Mocked replies cover all variants. Run python collectors/network-plan/nightly.py --smoke on Jordan's PC with qwen2.5:14b. This workspace had no Ollama listener. Inspect both outputs for unsupported topics even if review passes. Smoke returns nonzero if either draft fails. Keep pairing, uploads and queues disabled pending all tests and direct fingerprint confirmation.
