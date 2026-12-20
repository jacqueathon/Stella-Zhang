# Task handoff: Sign in with LinkedIn (switched off)

- Contributor / GitHub username: Mike Khant / mikekhant
- Task branch: mike/linkedin-sign-in
- Latest main commit integrated: 24975d5
- Checkpoint label: Mike Version 7 - Add optional Sign in with LinkedIn, switched off
- Checkpoint commit: see pull request/session message
- Pull request: not opened yet
- Status: local only

## Goal
Let a new user connect their LinkedIn account. LinkedIn's sign-in gives ordinary apps a member's name, email and photo only, not their connections, so this branch covers account sign-in. The network maps use the export file and are a separate branch.

## Completed
- `dist/account/linkedin.mjs`: the switch (`linkedinSignInEnabled = false`), provider name, PKCE settings, and two small helpers.
- `dist/account/index.html` and `account.css`: a hidden **Continue with LinkedIn** block with a caption saying what LinkedIn shares.
- `dist/account/account.mjs`: starts the sign-in; on return removes the one-time code from the address bar and exchanges it; shows a plain message if it fails or is cancelled; fills a new customer's name from LinkedIn.
- `docs/linkedin-sign-in.md`: set-up steps for the LinkedIn developer app and Supabase, test plan, how to switch off.
- `tests/linkedin-sign-in.test.mjs`.

## Decisions
- **Off by default**, because it needs a LinkedIn developer app, a client secret stored in Supabase, and a privacy wording update, none of which can be done from a code branch.
- **PKCE on a separate short-lived client.** The account page deliberately does not read sessions from the address bar and treats unknown links as invalid. The regular client keeps those settings; only the LinkedIn start and return use a PKCE client.
- No extra LinkedIn permissions are requested.

## Validation
- `node --check dist/account/account.mjs dist/account/linkedin.mjs`: pass.
- `node --test tests/linkedin-sign-in.test.mjs`: 8 tests, 8 pass. They run the real `account.mjs` with a stand-in SDK: switch off (no button, `?code=` not exchanged), switch on (PKCE start with `linkedin_oidc` and return address `/account/`), failed start, return with a code (address cleaned first, exchanged once, regular client unchanged, name filled in), failed exchange, cancellation (address-bar text not echoed), email links unaffected.
- `node --test tests/*.test.mjs`: 156 tests, 150 pass, 6 fail. The same 6 fail on `main` (24975d5) and are fixed by `mike/fix-stale-tests`.
- Headless Chrome with a stand-in SDK file: with the switch off the page is unchanged; with it on the button shows, starts the sign-in, and a return with a code is exchanged once with the address bar cleaned. 4 checks pass, 0 JavaScript errors.
- **Not tested: a real LinkedIn app or Supabase project.** Nothing here has spoken to LinkedIn. The staging test plan in `docs/linkedin-sign-in.md` must be run before switching on.

## Remaining work
- Team: create the LinkedIn app, configure Supabase, update privacy wording, run the staging tests, flip the switch.
- Possible later: let a signed-in customer link LinkedIn to an existing account from Account settings.

## Conflicts or questions
- Touches `dist/account/account.mjs` in `signedOut`, `loginBusy`, `loadWorkspace` (one expression) and `start`, and adds one handler.

## Local work
None.
