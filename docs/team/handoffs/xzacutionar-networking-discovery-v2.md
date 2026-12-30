# HydraStack Networking Discovery V2.0

Shaun (xzacutionar) · branch `xzacutionar/networking-discovery-v2` · main `2428364bd616d7da24199704d0ed4fe51527e9b7` after PR #223. The pull request records the checkpoint SHA.

## Discover people

Signed-in users can browse Network → Discover people without a job selection, CV, imported connections or an AI request. Multiple functions match any selected field. Career level, employer industry, source, free text and the direct link filter narrow that set. Industry labels come from the existing employer lookup. Unknowns stay unclassified. The deterministic title rules support overlapping fields. They describe the advertised work and do not imply hiring authority or alumni status.

The directory and historical archive remain separate. Existing directory records win when the same name and organisation appear in both. The archive keeps each role tied to the event at which it was listed. Conflicting profile ownership within a batch suppresses the disputed link. The UI never copies historical links onto a newer role. A search link opens only on a click and cannot become a profile record. Within the result set, direct links and practitioners or managers appear first. No changes to the Priority contacts score, job matching, Social Capital maps, networking AI, job workers or current events.

The signed-in tab loads its own module, stylesheet and up to 400 historical rows on demand. A failed read leaves the regular public directory usable. A session change disposes of state and prevents a late response from updating a new session. Only the selected UI is changed. Keep the unrelated changes to shared app and account entry points from other branches when integrating.

## Collection and review

Only public UC Irvine Merage and ICS programmes are approved. From six seed URLs, the preview also checks the two official listings and sitemaps and rotates eligible URLs across years. The window runs from the same calendar day five years ago through yesterday, with a 28 February adjustment for leap days. The collector can validate the date encoded in a Merage programme URL against its year, month and other date evidence. Unsupported or inconsistent records are omitted. This is a bounded discovery pass. It does not claim complete coverage of every programme.

The new workflow has only a manual trigger, a separate concurrency group, read-only checkout, a main-branch guard and an off-by-default `NETWORKING_V2_PREVIEW_ENABLED` variable. No paid search, LinkedIn crawl, identity token, database credentials, workflow artefacts, publication or schedule. Leave that variable unset for zero runner usage. The optional network pass is capped at 24 event attempts and six control requests, never follows redirects, respects robots exclusions and enforces timeouts, body limits and delays. Public logs show counts only.

Run locally from the repository root using a new path outside the public working tree. The first command validates the configured URLs offline. The second reads the approved pages.

```sh
python3 -B collectors/networking_v2/preview.py
python3 -B collectors/networking_v2/preview.py --fetch --output ../networking-candidates.json
```

Check the role, company, event date, source page and exact profile anchor together. Review any name discrepancy or dated role manually. Remove uncertain rows or set an unsupported link to null. Do not infer profile URLs. Keep the private reviewed copy outside Git. Check that copy before rendering SQL for separate review.

```sh
python3 -B collectors/networking_v2/preview.py --reviewed ../networking-reviewed.json
python3 -B collectors/networking_v2/preview.py --reviewed ../networking-reviewed.json --seed-sql > ../reviewed-networking.sql
```

Neither command writes to Supabase. A reviewed export can only insert into the isolated archive and skips existing source/name/company triples. Correct or withdraw an existing attribution separately after review. Never upload candidate or reviewed data to public CI logs or a public pull request.

## Validation on 29 December 2026

- `python3 -B -m unittest discover -s collectors/networking_v2` passed 20 tests.
- `python3 -B -m unittest discover -s collectors/directory` passed 15 tests.
- `node --test tests/{contacts,dashboard-history,directory-publisher,discovery-functions,job-network,network-discovery,network-lenses,network-map,network-plan,own-contacts,priority-directory}.test.mjs` passed 81 tests.
- The first archive pass identified an overly broad robots wildcard implementation. Fixed and regression-tested it. A second bounded run fetched 22 Merage and two ICS pages with one ICS request error. Replaying those pages through the final extractor yielded 19 distinct candidates. A separate private review retained 18 records from six programmes with 16 direct profile links and two search links. One record was withheld for a surname discrepancy. Profile availability and current employment remain unverified.
- Read-only PostgreSQL checks covered the record format, rolling window and URL rules with 18 synthetic records. The table has not been created in production. Browser layout, deployed RLS and a real signed-in session still need staging checks.

## Employer logos and release checks

Shaun Version 178 continues the same branch with the changes from main at `7718d95` preserved. The pull request records the checkpoint. Employer marks use the existing company logo renderer, error handler and initials. A Discovery-only list adds exact employer domains. An event host, a contact name or a profile link must never supply the domain. A past employer is shown beside the historical title and date. Ambiguous employers keep their initials.

Before release, the two Python suites passed 35 tests and the networking and dashboard Node suites passed 83. A Chromium session using a test customer, intercepted images and the reviewed archive exercised both themes, desktop and mobile navigation, filters, pagination, one archive load, failed images and a failed archive. A disposable PostgreSQL instance verified the migration and repeat-safe import, visibility of 18 reviewed rows, exclusion of four invalid or hidden controls, anonymous denial and client write denial. No real customer account was used. The authenticated archive is separate from the existing directory and its publisher.

### Signed-in logo checks

Shaun Version 180 fixes five employers whose favicon requests returned a generic globe. Only Discover people uses these static images. The exact employer label selects the asset, with initials on load failure. Logos identify the organisation listed by the source at that time. They do not indicate endorsement or verify current employment.

Image sources for `dist/discovery-logos/` are [Hyundai Capital America](https://www.prnewswire.com/news-releases/hyundai-capital-america-reinforces-decade-long-partnership-with-safe-guard-302108319.html), [US Army](https://jcpost.com/posts/1e480bad-2ebe-4074-a2d8-07c3678d932d), [Rockwell Automation](https://seekvectors.com/post/rockwell-automation-logo-vector), [NASHP](https://theorg.com/org/national-academy-for-state-health-policy) and [Metropolitan Water District](https://commons.wikimedia.org/wiki/File:Metropolitan_Water_District_Seal.jpg).

## Archive publication

Shaun Version 179 aligns the migration filename with the version assigned by Supabase. The migration was applied once in production. The live authenticated query returned all 18 reviewed entries and matched every field in the private import. The directory still held 164 published rows. Client grants on the new table are limited to authenticated SELECT and row-level security is enabled. No existing table or automation was changed. The import is a reviewed snapshot. Future additions require separate review.

## Staged release and rollback

Apply `supabase/migrations/20261230010541_networking_discovery_events.sql` once per environment. Check anon access is denied, authenticated access returns only published rows in the permitted window, and authenticated writes are denied. Import only the separately reviewed SQL with a trusted database owner. Confirm Network → Discover people → Source → Past programmes. The existing directory's optional profile field and publisher from PR #223 have a separate deployment procedure. V2 can operate without that field.

No existing workflow needs to be paused or modified. To roll back the feature, revert this branch's UI and collector changes and leave the standalone archive unused. Withdrawing a historical record can be done by the archive owner setting its published flag to false.
