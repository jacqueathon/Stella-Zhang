import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {readWorkspace, matchingColumns, basicWorkspace} from '../dist/account/workspace-store.mjs';
import {matchingFields, preferenceColumns} from '../dist/account/profile.mjs';
import {linkedinSignInEnabled, linkedinProvider, linkedinAuth, linkedinReturn, linkedinName} from '../dist/account/linkedin.mjs';

// Run the production entry controller with an isolated DOM and account service.
// Only module imports and import.meta.url are supplied by this harness.
const source = (await readFile(new URL('../dist/account/account.mjs', import.meta.url), 'utf8'))
  .replace(/^import .*;\r?\n/gm, '')
  .replaceAll('import.meta.url', JSON.stringify('http://localhost/account/account.mjs'));

async function openEntry(search = '', hash = '', configured = true, dataService, resume = {reset() {}, details: async () => undefined}) {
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
  const workspaceFields = ['display_name', 'career_goal', 'next_step', 'custom_focus', 'custom_location', ...matchingColumns, ...preferenceColumns]
    .map(name => Object.assign(control(), {name}));
  workspace.elements = Object.assign(workspaceFields, Object.fromEntries(workspaceFields.map(field => [field.name, field])));
  workspace.reset = () => workspaceFields.forEach(field => { field.value = ''; });
  element('recovery').reset = () => {};
  const document = {
    getElementById: element,
    querySelector: () => control(),
    querySelectorAll: () => [],
    createElement: () => control(),
    head: {append(script) { queueMicrotask(() => script.onload()); }}
  };
  const client = {auth: {
    onAuthStateChange(callback) { queueMicrotask(() => callback('INITIAL_SESSION', dataService ? {
      user: {id: 'owner-a', email: 'a@example.test'}, access_token: 'test-token', expires_at: Date.now()/1000 + 3600
    } : null)); },
    async signUp(value) { calls.push({action: 'signup', value}); return {}; },
    async signInWithPassword(value) { calls.push({action: 'signin', value}); return {}; }
  }};
  if (dataService) client.from = dataService;
  const location = {search, hash, pathname: '/account/', replace(path) { calls.push({action: 'redirect', path}); }};
  const context = {
    document, location, URL, URLSearchParams, setTimeout: (...args) => setTimeout(...args).unref(), clearTimeout, queueMicrotask,
    readWorkspace, matchingColumns, basicWorkspace, matchingFields, preferenceColumns,
    // The school picker and newsroom flag are separate modules; entry tests only need inert stand-ins.
    installSchoolPicker: () => () => {}, newsroomEnabled: false, installResumeUpload: () => resume,
    projectUrl: 'http://localhost', publicKey: 'sb_publishable_fixture',
    // Sign in with LinkedIn ships switched off; these tests run the page as shipped.
    linkedinSignInEnabled, linkedinProvider, linkedinAuth, linkedinReturn, linkedinName,
    publicSettings() { if (!configured) throw new Error('No public settings'); return {url:'http://localhost', key:'sb_publishable_fixture'}; },
    history: {replaceState() {}}, crypto: {randomUUID: () => 'fixture'},
    window: {addEventListener() {}, supabase: {createClient: () => client}},
    FormData: class { constructor(form) { this.values = form.elements.filter(field => !field.disabled).map(({name,value}) => [name,value]); } [Symbol.iterator]() { return this.values[Symbol.iterator](); } }
  };
  vm.runInNewContext(source, context);
  await new Promise(resolve => setImmediate(resolve));
  return {element, login, calls};
}

test('legacy account controller loads and saves basic fields without submitting missing matching columns', async () => {
  for (const existing of [false, true]) {
    const writes = [], reads = [];
    const saved = {display_name: 'Synthetic', career_goal: 'Research', next_step: 'Prepare', revision: 'r1'};
    const service = () => ({
      select(fields) {
        reads.push(fields);
        return {eq: () => ({maybeSingle: async () => fields.includes('skills')
          ? {status: 400, error: {code: '42703', message: 'column customer_workspaces.skills does not exist'}}
          : {status: 200, data: existing ? saved : null, error: null}})};
      },
      insert(values) { writes.push({method: 'insert', values}); return this.write(); },
      update(values) { writes.push({method: 'update', values}); return this.write(); },
      write() { return {eq() {return this;}, select() {return this;}, maybeSingle: async () => ({status: 200, data: {revision: 'r2'}})}; }
    });
    const {element, calls} = await openEntry('?view=workspace', '', true, service);
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(element('workspace').hidden, false);
    assert.equal(element('matching-fields').hidden, true);
    assert.equal(element('matching-notice').hidden, false);
    const controls = element('workspace').elements;
    for (const name of matchingColumns) assert.equal(controls[name].disabled, true);
    controls.display_name.value = 'Synthetic';
    controls.career_goal.value = 'Updated goal';
    controls.next_step.value = 'Prepare';
    await element('workspace').onsubmit({preventDefault() {}});
    assert.equal(reads.length, 2);
    assert.equal(writes[0].method, existing ? 'update' : 'insert');
    assert.deepEqual(JSON.parse(JSON.stringify(writes[0].values)), {
      display_name: 'Synthetic', career_goal: 'Updated goal', next_step: 'Prepare'
    });
    assert.equal(calls.at(-1).path, '/account/');
  }
});

test('a new account needs a resume, and its details are saved before the profile', async () => {
  const run = async ({existing = false, details, insightError = null, insightStatus = 201}) => {
    const writes = [], resets = [];
    const saved = {display_name: 'Synthetic', career_goal: 'Research', next_step: '', revision: 'r1'};
    const service = name => name === 'customer_insights' ? {
      async upsert(values, options) { writes.push({table: name, values, options}); return {error: insightError, status: insightStatus}; }
    } : {
      // The stand-in page has no option lists, so this uses the basic profile fields.
      select: fields => ({eq: () => ({maybeSingle: async () => fields.includes('skills')
        ? {status: 400, error: {code: '42703', message: 'column customer_workspaces.skills does not exist'}}
        : {status: 200, data: existing ? saved : null, error: null}})}),
      insert(values) { writes.push({table: name, method: 'insert', values}); return this.write(); },
      update(values) { writes.push({table: name, method: 'update', values}); return this.write(); },
      write() { return {eq() {return this;}, select() {return this;}, maybeSingle: async () => ({status: 200, data: {revision: 'r2'}})}; }
    };
    const {element, calls} = await openEntry('?view=workspace', '', true, service, {reset(required) { resets.push(required); }, details: async () => details});
    await new Promise(resolve => setTimeout(resolve, 20));
    const controls = element('workspace').elements;
    Object.assign(controls.display_name, {value: 'Synthetic'}); Object.assign(controls.career_goal, {value: 'Goal'});
    await element('workspace').onsubmit({preventDefault() {}});
    return {writes, element, resets, redirected: calls.some(call => call.action === 'redirect')};
  };
  const missing = await run({details: null});
  assert.equal(missing.resets.at(-1), true, 'required for a new account');
  assert.equal(missing.writes.length, 0);
  assert.equal(missing.redirected, false);
  assert.match(missing.element('profile-error').textContent, /Upload your resume to create your account/);

  const ready = await run({details: {years_experience: 5}});
  assert.deepEqual(ready.writes.map(write => write.table), ['customer_insights', 'customer_workspaces']);
  assert.equal(ready.writes[0].options.onConflict, 'owner_id');
  assert.equal(ready.writes[0].values.owner_id, undefined, 'the database supplies the owner');
  assert.equal(ready.redirected, true);

  const failed = await run({details: {years_experience: 5}, insightError: {code: '23514'}, insightStatus: 400});
  assert.deepEqual(failed.writes.map(write => write.table), ['customer_insights'], 'no account without its details');
  assert.match(failed.element('status').textContent, /Save unconfirmed/);
  const pending = await run({details: {years_experience: 5}, insightError: {code: 'PGRST205'}, insightStatus: 404});
  assert.equal(pending.redirected, true, 'sign-up works until the table is created');

  const returning = await run({existing: true, details: undefined});
  assert.equal(returning.resets.at(-1), false, 'optional for an existing account');
  assert.deepEqual(returning.writes.map(write => [write.table, write.method]), [['customer_workspaces', 'update']]);
});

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
