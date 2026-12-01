import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

// Run the production entry controller with an isolated DOM and account service.
// Only module imports and import.meta.url are supplied by this harness.
const source = (await readFile(new URL('../dist/account/account.mjs', import.meta.url), 'utf8'))
  .replace(/^import .*;\r?\n/gm, '')
  .replaceAll('import.meta.url', JSON.stringify('http://localhost/account/account.mjs'));

async function openEntry(search = '', hash = '', configured = true) {
  const elements = new Map(), calls = [];
  const control = () => ({hidden: true, textContent: '', value: '', disabled: false, focus() {}, after() {}});
  const element = id => {
    if (!elements.has(id)) elements.set(id, control());
    return elements.get(id);
  };
  const fields = ['email', 'password'].map(name => Object.assign(control(), {name}));
  const login = element('login');
  login.elements = Object.assign(fields, Object.fromEntries(fields.map(field => [field.name, field])));
  login.reset = () => fields.forEach(field => { field.value = ''; });
  const workspace = element('workspace');
  workspace.elements = []; workspace.reset = () => {};
  element('recovery').reset = () => {};
  const document = {
    getElementById: element,
    querySelector: () => control(),
    querySelectorAll: () => [],
    createElement: () => control(),
    head: {append(script) { queueMicrotask(() => script.onload()); }}
  };
  const client = {auth: {
    onAuthStateChange(callback) { queueMicrotask(() => callback('INITIAL_SESSION', null)); },
    async signUp(value) { calls.push({action: 'signup', value}); return {}; },
    async signInWithPassword(value) { calls.push({action: 'signin', value}); return {}; }
  }};
  const location = {search, hash, pathname: '/account/'};
  const context = {
    document, location, URL, URLSearchParams, setTimeout, clearTimeout, queueMicrotask,
    projectUrl: 'http://localhost', publicKey: 'sb_publishable_fixture',
    publicSettings() { if (!configured) throw new Error('No public settings'); return {url:'http://localhost', key:'sb_publishable_fixture'}; },
    history: {replaceState() {}}, crypto: {randomUUID: () => 'fixture'},
    window: {addEventListener() {}, supabase: {createClient: () => client}},
    FormData: class { constructor(form) { this.values = form.elements.map(({name,value}) => [name,value]); } [Symbol.iterator]() { return this.values[Symbol.iterator](); } }
  };
  vm.runInNewContext(source, context);
  await new Promise(resolve => setImmediate(resolve));
  return {element, login, calls};
}

test('homepage signup link opens signup mode and submits to signup, not sign-in', async () => {
  const {element, login, calls} = await openEntry('?view=signup');
  assert.equal(element('credentials').hidden, false);
  assert.equal(element('account-title').textContent, 'Create your account');
  assert.equal(login.elements.password.autocomplete, 'new-password');
  assert.equal(login.elements.password.minLength, 8);
  login.elements.email.value = 'synthetic@example.test';
  login.elements.password.value = 'synthetic-password';
  login.onsubmit({preventDefault() {}});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].action, 'signup');
  assert.equal(calls[0].value.options.emailRedirectTo, 'http://localhost/account/');
  assert.match(element('status').textContent, /Check your email/);
  assert.equal(login.elements.password.value, '');
});

test('sign-in entry and signup mode switch retain the right password behavior', async () => {
  const {element, login} = await openEntry();
  assert.equal(element('submit-login').textContent, 'Sign in');
  assert.equal(login.elements.password.autocomplete, 'current-password');
  element('mode').onclick();
  assert.equal(element('submit-login').textContent, 'Sign up');
  login.elements.password.value = 'discard-on-mode-switch';
  element('mode').onclick();
  assert.equal(element('account-title').textContent, 'Welcome back');
  assert.equal(login.elements.password.minLength, 1);
  assert.equal(login.elements.password.value, '');
});

test('email links take precedence over signup and invalid links never expose credentials', async () => {
  for (const type of ['email', 'recovery']) {
    const {element, calls} = await openEntry('?view=signup', `#type=${type}&token_hash=synthetic`);
    assert.equal(element('verify').hidden, false);
    assert.equal(element('credentials').hidden, true);
    assert.equal(calls.length, 0);
  }
  const {element} = await openEntry('?view=signup', '#unexpected');
  assert.match(element('status').textContent, /Invalid email link/);
  assert.equal(element('credentials').hidden, true);
});

test('unconfigured account service offers the demo without exposing an unusable form', async () => {
  const {element, calls} = await openEntry('?view=signup', '', false);
  assert.equal(element('account-fallback').hidden, false);
  assert.equal(element('credentials').hidden, true);
  assert.equal(element('account-title').textContent, 'Accounts are unavailable here');
  assert.equal(calls.length, 0);
});
