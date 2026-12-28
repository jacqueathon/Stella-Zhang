# V12 worker pairing

Shaun · xzacutionar/v12-device · base PR #175 at 9410c1f

This supersedes the direct database instructions for #175. The no-login role inherited access to the shared net schema. Do not create a login, grant membership, configure a PostgreSQL service or change shared grants. The replacement uses a publishable key and a separate random device secret. The installed device migration adds no schedules and enrols no device.

## On the worker PC

Use a trusted Windows account and a verified source directory. Run the following from the root.

    python -m unittest discover -s ops/z12 -p "test_*.py"
    py -3 -I ops/z12/worker.py --pair
    py -3 -I ops/z12/worker.py --smoke

Pair creates a local secret encrypted by Windows DPAPI under the current account. Repeating pair reuses it. Only send the 64-character public fingerprint to the project owner through the agreed channel. Keep the encrypted file on that PC. Smoke uses only fictional inputs, local Ollama and no database.

## Owner verification

Independently confirm the fingerprint came from the intended PC. Insert the fingerprint only, with enabled false and a finite expiry, into z12_private.device. The singleton prevents silent replacement. Never enrol a different device over the existing record. Keep accepting false in z12_private.control.

For probe, set SUPABASE_PUBLISHABLE_KEY in the worker session from the project's default publishable key. Do not use any service or secret key. Run py -3 -I ops/z12/worker.py --probe. Check last_seen and verify paired true, enabled false and accepting false. No live job is claimed. An invalid credential must fail. Keep request headers out of logs.

Do not turn either switch on until the fictional test, end-to-end signed-in staging review and explicit launch approval are complete. The device can only probe, claim one pending request and submit draft content for review. It cannot publish or approve. Revoking access requires deleting the device record. Setting enabled false stops work but permits probes. Coordinate before expiry. The browser remains on #175.

## Test

Run python ops/z12/check_device.py to print rollback-only synthetic SQL for an isolated test database. It includes the #175 fixtures. No production data is required. The worker now requires an explicit mode, including --once or --watch for authorised processing. Neither is scheduled by this change.
