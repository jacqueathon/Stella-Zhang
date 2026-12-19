# Atlas WARN collection

Shaun Version 30, shaun/atlas-warn from 186ee50. See the PR for the exact checkpoint.

Production attempts logged a curl failure before parsing. A separate hosted runner succeeded with the original URL. The old logs do not identify the HTTP status. The updated collector logs curl codes and available HTTP errors without dumping headers or bodies. It retries after 5, 20 and 60 seconds and checks the EDD directory link before attempt three. It rejects empty reports and only accepts one official workbook link for rediscovery.

The daily workflow runs independent feeds and warn jobs. A full attempt shares one coverage ID. Reruns use fresh IDs so a failure remains in the history. A WARN-only run should have one row per employer. It will not contain other channels. To recover, dispatch Atlas alternative data on main with Check only the California WARN report and Save selected. The separate Atlas WARN source check tests the public download without secrets or writes.

Run python -m unittest -v in collectors/atlas with workflow dependencies. For an isolated preview use python collect.py --scope warn with the existing Supabase environment. The local check parsed 671 populated entries with no matches against 86 employers. No schema changes or Ollama actions.
