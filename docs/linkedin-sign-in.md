# Sign in with LinkedIn

An optional **Continue with LinkedIn** button on the account page. It is **switched off** in `dist/account/linkedin.mjs` and does nothing until the steps below are done.

## What it does and does not do

- Lets a student create an account or sign in with their LinkedIn login instead of a password.
- LinkedIn shares three things with HydraStack: **name, email address and profile photo**. A new customer's name is filled into the workspace form.
- It does **not** give access to the student's connections. LinkedIn only offers that to approved partners. Connections still come from the export file in **Network → Social Capital**.
- It requests no permission to post or message.

## Set-up (team, about 20 minutes)

Do this in the staging project first.

1. **LinkedIn developer app.** At LinkedIn's Developer Portal choose **Create app**. An app must be linked to a LinkedIn Page (create one for HydraStack if needed). Under **Products**, request **Sign In with LinkedIn using OpenID Connect**.
2. **Callback URL.** In Supabase open **Authentication → Providers → LinkedIn (OIDC)** and copy the callback URL shown there (it looks like `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`). In the LinkedIn app's **Auth** tab add it under **Authorized redirect URLs for your app**.
3. **Credentials.** Copy the LinkedIn app's Client ID and Client Secret into the Supabase LinkedIn (OIDC) provider and enable it. The secret belongs only in Supabase. Never put it in this repository or in Vercel's public build variables.
4. **Return address.** In Supabase **Authentication → URL Configuration**, make sure the site's account page (`https://YOUR-HOST/account/`) is in the redirect allow-list. `docs/customer-accounts.md` step 1 already asks for this.
5. **Switch on.** Set `linkedinSignInEnabled` to `true` in `dist/account/linkedin.mjs` and merge through normal review.
6. **Test in staging** with a real LinkedIn account:
   - New person: Continue with LinkedIn → approve → lands on "Set up your workspace" with their name filled in.
   - Returning person: lands on the dashboard.
   - Cancel on LinkedIn's screen: returns to the sign-in form with "LinkedIn sign-in was cancelled."
   - Someone who already has an email-and-password account with the same verified email: confirm they reach the same account (Supabase links identities by verified email) and see the same workspace.
   - Sign out, then sign in again by each method.

## How it works

- The button starts Supabase's `signInWithOAuth` with provider `linkedin_oidc` using the PKCE flow, on a client created only for that step. The page's regular client and the email-link flow are unchanged.
- LinkedIn returns the browser to `/account/?code=…`. The page removes the code from the address bar, then exchanges it once. The exchange only works in the browser that started the sign-in.
- A page opened with an email-link fragment is never treated as a LinkedIn return. With the switch off, a `?code=` address is handled exactly as before.

## Switching it off

Set `linkedinSignInEnabled` back to `false`. People who signed up with LinkedIn can use **Send password reset email** to set a password for the same address.

## Privacy note

Using this button means LinkedIn learns that the person uses HydraStack, and HydraStack receives their LinkedIn name, email and photo URL in the account record. The button's caption says what is shared. Update the site's privacy wording before switching it on.
