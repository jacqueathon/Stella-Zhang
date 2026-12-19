# Atlas people search

Shaun Version 19 on shaun/atlas-brave-quota. Base 04fec1d. Checkpoint in PR.

Supabase migration applied and atlas-people deployed. The Edge Function verifies the user's bearer token against Auth /user before using a service-only RPC. Deploy with gateway verify_jwt=false because this handler checks the token itself. Only the live site origin is allowed in browsers. Signed-in account search uses the existing Supabase client. Demo and external links require no API.

Use a dedicated prepaid Brave Search key with zero prepayment, no auto-reload and no purchased credits. Check the monthly free allowance before activation. Set ATLAS_BRAVE_SEARCH_KEY and then ATLAS_BRAVE_FREE_ONLY=confirmed as server-side Edge Function secrets. The flag records operator confirmation, not a billing check. Remove the flag to disable. Do not use the collector key or enable Actions for this. Never expose keys to the browser.

Monthly limits are five per signed-in account and 900 total, starting on the first UTC day. Calls reserve atomically before sending, including empty results and provider failures. No automatic retries. No result database or stored queries. Supabase stores monthly counts by user ID. Check usage via select period,attempts from public.atlas_search_usage where subject='pool' order by period desc. Only the prepaid provider controls prevent charges outside this endpoint.

Checks: 28 focused Node tests, module syntax, rolled-back quota test (5 allowed, sixth blocked, global cap blocked another account), live unauthenticated 401 and local Chromium simulated results, exhaustion and draft handoff. Live Brave search pending activation. After merge check one signed-in job search and remaining count. Reverting frontend and removing the flag leaves usage history intact.
