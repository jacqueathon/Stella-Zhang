import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {readWorkspace, matchingColumns, basicWorkspace} from '../dist/account/workspace-store.mjs';
import {matchingFields, preferenceColumns} from '../dist/account/profile.mjs';
import {linkedinSignInEnabled, linkedinProvider, linkedinAuth, linkedinReturn, linkedinName} from '../dist/account/linkedin.mjs';

// Runs the production account controller with an isolated DOM and a stand-in account
// service, as tests/account-entry.test.mjs does. `enabled` overrides the feature switch.
const source = (await readFile(new URL('../dist/account/account.mjs', import.meta.url), 'utf8'))
  .replace(/^import .*;\r?\n/gm, '')
  .replaceAll('import.meta.url', JSON.stringify('http://localhost/account/account.mjs'));
const html = await readFile(new URL('../dist/account/index.html', import.meta.url), 'utf8');

async function openEntry({search = '', hash = '', enabled = true, exchangeError = null, startError = null, signedIn = false} = {}) {
  const elements = new Map(), calls = [], clients = [];
  const control = () => ({hidden: true, textContent: '', value: '', disabled: false, focus() {}, after() {}});
  const element = id => { if (!elements.has(id)) elements.set(id, control()); return elements.get(id); };
  const fields = ['email', 'password'].map(name => Object.assign(control(), {name}));
  const login = element('login');
  login.elements = Object.assign(fields, Object.fromEntries(fields.map(field => [field.name, field])));
  login.reset = () => {};
  const workspace = element('workspace');
  const workspaceFields = ['display_name', 'career_goal', 'next_step', 'custom_focus', 'custom_location', ...matchingColumns, ...preferenceColumns].map(name => Object.assign(control(), {name}));
  workspace.elements = Object.assign(workspaceFields, Object.fromEntries(workspaceFields.map(field => [field.name, field])));
  workspace.reset = () => {};
  element('recovery').reset = () => {};
  const document = {getElementById: element, querySelector: () => control(), querySelectorAll: () => [], createElement: () => control(),
    head: {append(script) { queueMicrotask(() => script.onload()); }}};
  let stored = signedIn;
  const makeClient = options => {
    const client = {options, auth: {
      onAuthStateChange(callback) {
        calls.push({action: 'listen'});
        queueMicrotask(() => callback('INITIAL_SESSION', stored ? {user: {id: 'owner-a', email: 'a@example.test', app_metadata: {provider: 'linkedin_oidc'}, user_metadata: {full_name: 'Ada Example'}},
          access_token: 'test-token', expires_at: Date.now() / 1000 + 3600} : null));
      },
      async signInWithOAuth(value) { calls.push({action: 'oauth', value, flow: options?.auth?.flowType}); if (startError) return {error: startError}; return {data: {}, error: null}; },
      async exchangeCodeForSession(code) { calls.push({action: 'exchange', code, flow: options?.auth?.flowType}); if (exchangeError === 'throw') throw new Error('network'); if (!exchangeError) stored = true; return {error: exchangeError}; },
      async signUp() { return {}; }, async signInWithPassword() { return {}; },
    // A new customer has no workspace row yet. The stand-in answers as a database without the
    // optional matching columns does, so only the basic form is prepared (no <select> needed).
    }, from: () => ({select: fields => ({eq: () => ({maybeSingle: async () => fields.includes('skills')
      ? {status: 400, error: {code: '42703', message: 'column customer_workspaces.skills does not exist'}}
      : {status: 200, data: null, error: null}})})})};
    clients.push(client);
    return client;
  };
  const location = {search, hash, pathname: '/account/', replace() {}};
  const context = {
    document, location, URL, URLSearchParams, setTimeout: (...args) => setTimeout(...args).unref(), clearTimeout, queueMicrotask,
    readWorkspace, matchingColumns, basicWorkspace, matchingFields, preferenceColumns,
    installSchoolPicker: () => () => {}, newsroomEnabled: false,
    installResumeUpload: () => ({reset() {}, details: async () => undefined}),
    linkedinSignInEnabled: enabled, linkedinProvider, linkedinAuth, linkedinReturn, linkedinName,
    projectUrl: 'http://localhost', publicKey: 'sb_publishable_fixture',
    publicSettings() { return {url: 'http://localhost', key: 'sb_publishable_fixture'}; },
    history: {replaceState(...args) { calls.push({action: 'clean-url', path: args[2]}); }}, crypto: {randomUUID: () => 'fixture'},
    AbortSignal, fetch: async () => { throw new Error('no network in tests'); },
    window: {addEventListener() {}, supabase: {createClient: (url, key, options) => makeClient(options)}},
    FormData: class { constructor(form) { this.values = form.elements.filter(field => !field.disabled).map(({name, value}) => [name, value]); } [Symbol.iterator]() { return this.values[Symbol.iterator](); } }
  };
  vm.runInNewContext(source, context);
  for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve));
  // Loading the workspace is scheduled on a timer after sign-in.
  await new Promise(resolve => setTimeout(resolve, 20));
  for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve));
  return {element, calls, clients, status: () => element('status').textContent};
}

test('the feature ships switched off and the page says what LinkedIn shares', () => {
  assert.equal(linkedinSignInEnabled, false);
  assert.equal(linkedinProvider, 'linkedin_oidc');
  assert.deepEqual({...linkedinAuth}, {flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: false});
  assert.match(html, /<div id="linkedin-entry" hidden>/);
  assert.match(html, /<button id="linkedin-login" class="secondary" type="button">Continue with LinkedIn<\/button>/);
  assert.match(html, /does not share your connections/);
});

test('switched off: no button, and a code in the address bar is not exchanged', async () => {
  const page = await openEntry({enabled: false, search: '?code=abcdefgh12345678'});
  assert.equal(page.element('linkedin-entry').hidden, true);
  assert.ok(!page.calls.some(call => call.action === 'exchange'));
  assert.match(page.status(), /Invalid email link/);
  await page.element('linkedin-login').onclick();
  assert.ok(!page.calls.some(call => call.action === 'oauth'));
});

test('switched on: the button starts a PKCE sign-in that returns to the account page', async () => {
  const page = await openEntry();
  assert.equal(page.element('linkedin-entry').hidden, false);
  assert.equal(page.element('credentials').hidden, false);
  await page.element('linkedin-login').onclick();
  const start = page.calls.find(call => call.action === 'oauth');
  assert.equal(start.flow, 'pkce');
  assert.equal(start.value.provider, 'linkedin_oidc');
  assert.equal(start.value.options.redirectTo, 'http://localhost/account/');
  assert.equal(JSON.stringify(start.value).includes('r_'), false, 'no extra LinkedIn permissions are requested');
  assert.equal(page.element('linkedin-login').disabled, true, 'controls stay disabled while the browser leaves for LinkedIn');
});

test('a failed start re-enables the form and points to email sign-in', async () => {
  const page = await openEntry({startError: {message: 'provider is not enabled'}});
  await page.element('linkedin-login').onclick();
  assert.match(page.status(), /LinkedIn sign-in is unavailable right now/);
  assert.equal(page.element('linkedin-login').disabled, false);
});

test('returning with a code: the address bar is cleaned first, then the code is exchanged once', async () => {
  const page = await openEntry({search: '?code=abcdefgh12345678'});
  const order = page.calls.map(call => call.action);
  assert.deepEqual(order.slice(0, 3), ['clean-url', 'exchange', 'listen']);
  assert.equal(page.calls[0].path, '/account/');
  assert.deepEqual(page.calls.filter(call => call.action === 'exchange').map(call => [call.code, call.flow]), [['abcdefgh12345678', 'pkce']]);
  // The regular client is separate and keeps its existing settings.
  assert.equal(page.clients.find(client => client.options?.auth?.autoRefreshToken === true).options.auth.flowType, undefined);
  assert.equal(page.element('account').hidden, false, 'the signed-in area opens');
  assert.equal(page.element('workspace').elements.display_name.value, 'Ada Example', 'a new customer’s name is filled in from LinkedIn');
});

test('a code that cannot be exchanged, or a refusal, returns to the sign-in form with a message', async () => {
  for (const exchangeError of [{message: 'invalid grant'}, 'throw']) {
    const failed = await openEntry({search: '?code=abcdefgh12345678', exchangeError});
    assert.equal(failed.element('credentials').hidden, false);
    assert.match(failed.status(), /LinkedIn sign-in could not be completed/);
  }
  const refused = await openEntry({search: '?error=access_denied&error_description=user+cancelled'});
  assert.ok(!refused.calls.some(call => call.action === 'exchange'));
  assert.match(refused.status(), /LinkedIn sign-in was cancelled/);
  assert.doesNotMatch(refused.status(), /user cancelled/, 'text from the address bar is not shown');
});

test('email links and ordinary pages are unaffected when the feature is on', async () => {
  const mail = await openEntry({hash: '#type=email&token_hash=abc', search: '?code=abcdefgh12345678'});
  assert.ok(!mail.calls.some(call => call.action === 'exchange'), 'a page with an email-link fragment is never treated as a LinkedIn return');
  assert.equal(mail.element('verify').hidden, false);
  const odd = await openEntry({search: '?code=not valid!'});
  assert.match(odd.status(), /Invalid email link/);
  const signup = await openEntry({search: '?view=signup'});
  assert.ok(!signup.calls.some(call => call.action === 'clean-url' || call.action === 'exchange'));
  assert.match(signup.status(), /Create your account/);
});

test('helpers accept only what is expected', () => {
  assert.deepEqual(linkedinReturn('?code=abcdefgh12345678', ''), {code: 'abcdefgh12345678'});
  assert.deepEqual(linkedinReturn('?code=abcdefgh12345678', '#x'), {});
  assert.deepEqual(linkedinReturn('?code=short', ''), {});
  assert.deepEqual(linkedinReturn('?code=<script>alert(1)</script>', ''), {});
  assert.deepEqual(linkedinReturn('?error=access_denied', ''), {refused: true});
  assert.deepEqual(linkedinReturn('?view=jobs', ''), {});
  assert.equal(linkedinName({app_metadata: {provider: 'linkedin_oidc'}, user_metadata: {full_name: '  Ada Example  '}}), 'Ada Example');
  assert.equal(linkedinName({app_metadata: {provider: 'linkedin_oidc'}, user_metadata: {name: 'A'.repeat(100)}}).length, 70);
  assert.equal(linkedinName({app_metadata: {provider: 'email'}, user_metadata: {full_name: 'Ada'}}), '');
  assert.equal(linkedinName({app_metadata: {provider: 'linkedin_oidc'}, user_metadata: {full_name: {evil: true}}}), '');
  assert.equal(linkedinName(null), '');
});
