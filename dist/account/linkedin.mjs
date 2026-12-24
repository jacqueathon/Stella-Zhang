// Sign in with LinkedIn (OpenID Connect) on the account page.
//
// Off by default. Turn it on only after the LinkedIn developer app and the Supabase
// "LinkedIn (OIDC)" provider are configured: see docs/linkedin-sign-in.md.
// LinkedIn shares the member's name, email address and profile photo. It does not share
// their connections; those still come from the export file in Network → Social Capital.
export const linkedinSignInEnabled = false;
export const linkedinProvider = 'linkedin_oidc';
// The sign-in leaves the site and returns with a one-time code. PKCE ties that code to
// this browser, and nothing is read from the address bar automatically.
export const linkedinAuth = Object.freeze({flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: false});

// What came back in the address bar after LinkedIn: a code to exchange, a refusal, or nothing.
export function linkedinReturn(search, hash) {
  if (hash) return {};
  const query = new URLSearchParams(search);
  const code = query.get('code');
  if (code && /^[A-Za-z0-9._~-]{8,512}$/.test(code)) return {code};
  if (query.has('error') || query.has('error_description')) return {refused: true};
  return {};
}

// A new customer's name, when LinkedIn supplied one, to start their workspace form.
export function linkedinName(user) {
  if (user?.app_metadata?.provider !== linkedinProvider) return '';
  const name = user.user_metadata?.full_name || user.user_metadata?.name || '';
  return typeof name === 'string' ? name.trim().slice(0, 70) : '';
}
