# Z2 pilot releases

Shaun · xzacutionar/z2-release-pipeline · see PR for commit and validation.
This uses the original Windows Z2ai-9.2 manager only. The public asset contains VERSION, story.py and test_story.py. Never include the local employer snapshot, notes, generated HTML, secrets or logs. The local manager rebuilds its six-file input from the verified code and existing data. Nothing enables sync or a full batch.

## Approval

From ops/z9/releases change the source and increase worker/VERSION. Run python3 build.py --prepare and bash check.sh. Inspect the diff, the three archive entries and approved.json before submitting one release per PR. Merging a change to approved.json as xzacutionar authorises that exact digest for all opted-in local machines. Get explicit owner approval before merging. The push workflow publishes a prerelease after verification. Never reuse a version or overwrite a tag. For a failed publication inspect the Actions run before retrying. Use a new version to correct a bad release.

## Windows

Copy updater.py once from the reviewed merge to the original local Z2ai-9.2 directory after verifying its separately supplied SHA256. Keep this bootstrap fixed. From that directory run py -3 -I updater.py to check or add --install to install and run the gated pilot once for a newer version. The public GitHub API needs no token. The client compares the current manifest to the merge by the designated GitHub account, verifies the release bytes and defers on active work. Trust depends on GitHub and the designated account. The local manager performs its own version, checksum, lock and test checks. A blocked pilot stays blocked until reviewed.

For unattended checks use a separate limited Windows task Z2-Pilot-Updates while signed in, every hour with the same working directory and --install. Ignore overlapping runs. Leave the existing recovery task intact. Inspect manager.py summary for progress. Disable Z2-Pilot-Updates before rollback. Then run py -3 -I manager.py rollback while idle. Never downgrade automatically. If the PC has a local fix at the same or higher version, retain it. Review any unpublished changes before opting in.

## Tests

Run bash check.sh from ops/z9/releases. Offline tests use fictional notes and mock GitHub responses. Windows scheduling, live downloads and Ollama require operator verification. The pull request does not change other workflows, Supabase or the website.
