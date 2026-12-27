# Z2.0ai V9 employer story pilot

Shaun Version 109 · xzacutionar/z9-story-worker. The draft PR records the checkpoint hash and main base.

The self-contained worker in ops/z9/story is a manual local pilot. The only SQL is a read-only export of employer names, listing counts, title samples and daily activity counts. The employer packet and generated reports stay out of Git. The five public editorial notes mirror the existing jobs module at the base commit. Keep their dates and scope aligned when rebuilding a packet. No live code imports the worker.

From ops/z9/story, python3 -m unittest -b passed 13 tests. A separate isolated simulation exercised check, smoke, pilot and the full batch on the private packet. The repeated run made no inference calls. Simulations only establish workflow behaviour. Real Ollama JSON output, GPU performance, usefulness, Windows behaviour and any future ingestion remain unverified.

Keep any future shared facts separate from the selected role guidance. Never serve an example as the explanation for another listing. Do not route profile data into this worker. No changes to matching, networking, collectors, legacy queues or publication. No credentials or scheduled work required. See README.md in the worker directory for pilot and recovery steps.

Shaun Version 110 · Same task branch. Expanded the pilot only with dated editorial summaries and direct links, a read-only count of distinct titles, stronger instructions on geography and role relevance, and a local runtime estimate based on measured stage durations. The new notes are private pilot inputs, not live editorial approvals. The three extra tests cover counting, timing and source shape. Validate the Windows pilot and review actual stories before considering release.
