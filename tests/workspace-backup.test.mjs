import {insertGuide} from './guide-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState, storageKey} from '../dist/core.mjs';
import {profiles} from '../dist/data.mjs';
import {exportWorkspace, readWorkspaceBackup, restoreWorkspaceBackup} from '../dist/workspace-backup.mjs';

const [alex, maya] = profiles;
const exportedAt = '2026-11-19T21:30:00.000Z';
const fixture = () => ({
  ...initialState(alex),
  profile: {...alex, name: 'Demo Student', initials: 'DS', skills: ['Writing'], resume: 'Synthetic experience'},
  leads: {'company:Test employer': {type: 'company', stage: 'Waiting', savedAt: exportedAt, notes: 'Check later'}},
  meetings: [{id: 'idea-1', person: 'Synthetic contact', topic: 'Ask about writing', date: '', status: 'Idea only'}],
  drafts: {'test-contact': {connection: 'Synthetic connection note', followup: 'Synthetic follow-up'}},
  tasks: [{id: 'task-1', title: 'Synthetic task', due: '2026-11-21', priority: 'High', completed: true, createdAt: exportedAt}],
  onboarded: true,
});

test('round-trips every supported workspace field through the current export format', () => {
  const state = fixture();
  const backup = readWorkspaceBackup(exportWorkspace(state, exportedAt), alex);
  assert.deepEqual(backup, {state, exportedAt});
});

test('restores a legacy export without tasks and preserves the other progress', () => {
  const {tasks, ...legacy} = fixture();
  assert.deepEqual(readWorkspaceBackup(exportWorkspace(legacy, exportedAt), alex).state, {...legacy, tasks: []});
});

test('rejects a backup for another demo profile before any storage write', () => {
  const backupFile = exportWorkspace(fixture(), exportedAt);
  assert.throws(() => readWorkspaceBackup(backupFile, maya), /different demo profile/);
  const backup = readWorkspaceBackup(backupFile, alex);
  const storage = {setItem: () => assert.fail('A stale profile must not write to storage')};
  assert.throws(() => restoreWorkspaceBackup(storage, maya.id, backup), /active demo profile changed/);
});

test('rejects an invalid workspace rather than silently importing partial progress', () => {
  const state = fixture();
  const exportWith = changes => exportWorkspace({...state, ...changes}, exportedAt);
  for (const bad of [
    '{bad json',
    JSON.stringify({product: 'Unrelated', exportedAt, state}),
    exportWorkspace(state, 'invalid timestamp'),
    exportWith({profile: {...state.profile, skills: [3]}}),
    exportWith({leads: {'test-lead': {stage: 'Invalid', type: 'job', savedAt: exportedAt}}}),
    exportWith({meetings: [null]}),
    exportWith({drafts: {'test-contact': {connection: {text: 'invalid type'}}}}),
    exportWith({tasks: [state.tasks[0], state.tasks[0]]}),
  ]) {
    assert.throws(() => readWorkspaceBackup(bad, alex), /valid Hydra Stack progress backup/);
  }
});

test('rejects reserved map keys and derives fixed persona metadata from the selected demo profile', () => {
  const state = fixture();
  state.drafts = JSON.parse('{"__proto__":{"connection":"reserved key"}}');
  assert.throws(() => readWorkspaceBackup(exportWorkspace(state, exportedAt), alex), /valid Hydra Stack progress backup/);
  const modified = fixture();
  modified.profile.colour = 'unexpected value';
  modified.profile.fictional = false;
  const {profile} = readWorkspaceBackup(exportWorkspace(modified, exportedAt), alex).state;
  assert.equal(profile.colour, alex.colour);
  assert.equal(profile.fictional, true);
});

test('writes the replacement to the active storage key only and leaves other saved profiles intact', () => {
  const state = fixture();
  const backup = readWorkspaceBackup(exportWorkspace(state, exportedAt), alex);
  const values = new Map([
    [storageKey(alex.id), JSON.stringify(initialState(alex))],
    [storageKey(maya.id), JSON.stringify(initialState(maya))],
  ]);
  const otherProfile = values.get(storageKey(maya.id));
  const writes = [];
  const storage = {setItem(key, value) { writes.push(key); values.set(key, value); }};
  assert.deepEqual(restoreWorkspaceBackup(storage, alex.id, backup), state);
  assert.deepEqual(JSON.parse(values.get(storageKey(alex.id))), state);
  assert.equal(values.get(storageKey(maya.id)), otherProfile);
  assert.deepEqual(writes, [storageKey(alex.id)]);
});

test('the My progress restore flow previews, cancels, rolls back on storage failure and retries', async t => {
  const handlers = new Map();
  const app = {insertAdjacentHTML: insertGuide};
  const main = {classList: {toggle() {}}};
  const error = {textContent: ''};
  const focusTarget = {focus() {}};
  const dialog = {
    open: false,
    html: '',
    set innerHTML(value) { this.html = value; error.textContent = ''; },
    get innerHTML() { return this.html; },
    showModal() { this.open = true; },
    close() { this.open = false; },
    addEventListener() {},
    setAttribute() {},
    removeAttribute() {},
    querySelector(selector) {
      if (selector === '#restoreError') return error;
      return selector.includes('data-action="close"') ? focusTarget : null;
    },
  };
  const toast = {classList: {add() {}, remove() {}}};
  // My progress renders its cards into #progressBoard (see the My Progress search).
  const board = {innerHTML: ''};
  const progressCount = {textContent: ''};
  const clearProgress = {disabled: true};
  // Conversation plans on My progress render into these elements.
  const stub = () => ({innerHTML: '', textContent: '', hidden: false, disabled: false, dataset: {},
    classList: {add() {}, remove() {}, toggle() {}}, setAttribute() {}, focus() {}, addEventListener() {},
    querySelector: () => null, querySelectorAll: () => []});
  const elements = {'#app': app, '#main': main, '#modal': dialog, '#toast': toast,
    '#progressBoard': board, '#progressCount': progressCount, '#clearProgress': clearProgress,
    '#meetingFilters': stub(), '#meetingResultStatus': stub(), '#meetingRows': stub()};
  const document = {
    querySelector: selector => elements[selector],
    addEventListener(event, fn) {
      handlers.set(event, [...(handlers.get(event) ?? []), fn]);
    },
  };
  const starting = {...initialState(alex), onboarded: true, leads: {
    'company:Starting lead': {type: 'company', stage: 'Saved', savedAt: exportedAt},
  }};
  const key = storageKey(alex.id);
  const otherKey = storageKey(maya.id);
  const stored = new Map([[key, JSON.stringify(starting)], [otherKey, JSON.stringify(initialState(maya))]]);
  // The demo keeps old Local Storage data read-only and commits changes to IndexedDB.
  const records = new Map();
  const writes = [];
  let unavailable = false;
  const storage = {
    getItem: key => stored.get(key) ?? null,
    setItem: () => assert.fail('Local Storage is read-only once workspaces use IndexedDB'),
  };
  const indexedDB = {
    open() {
      const request = {};
      queueMicrotask(() => {
        request.result = {transaction() {
          const transaction = {
            abort() { queueMicrotask(() => transaction.onabort?.()); transaction.aborted = true; },
            objectStore: () => ({
              get(id) {
                const get = {};
                queueMicrotask(() => {
                  get.result = structuredClone(records.get(id));
                  get.onsuccess();
                  if (transaction.aborted) return;
                  queueMicrotask(() => transaction.failed ? transaction.onabort() : transaction.oncomplete());
                });
                return get;
              },
              put(value, id) {
                if (unavailable) { transaction.failed = true; transaction.error = new DOMException('Storage full', 'QuotaExceededError'); return; }
                writes.push(id);
                records.set(id, structuredClone(value));
              },
            }),
          };
          return transaction;
        }};
        request.onsuccess();
      });
      return request;
    },
  };
  // A single-tab stand-in for the Web Locks API.
  const navigator = {locks: {request: (name, run) => Promise.resolve().then(run)}};
  const globals = {document, localStorage: storage, indexedDB, navigator, BroadcastChannel: undefined,
    window: {scrollTo() {}, addEventListener() {}}, fetch: async () => ({ok: false})};
  const descriptors = Object.fromEntries(Object.keys(globals).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, {configurable: true, value});
  t.after(() => {
    for (const [name, descriptor] of Object.entries(descriptors)) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });
  t.mock.timers.enable({apis: ['setTimeout']});
  await import('../dist/app.mjs');
  // Navigation and saves are asynchronous, so let queued storage work finish after each action.
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve)); };
  const click = async (action, data = {}) => {
    // The theme and workspace both listen for clicks. Exercise the full restore path.
    const button = {dataset: {action, ...data}};
    const event = {composedPath: () => [button], target: {closest: () => button}};
    for (const handler of handlers.get('click')) await handler(event);
    await settle();
  };
  const select = async (workspace, fileName = 'synthetic.json') => {
    const contents = exportWorkspace(workspace, exportedAt);
    const input = {
      id: 'backupFile', dataset: {format:'json'}, isConnected: true, matches: () => false,
      files: [{name: fileName, size: Buffer.byteLength(contents), text: async () => contents}],
    };
    for (const handler of handlers.get('change')) await handler({target: input});
    await settle();
  };

  await click('choose', {id: alex.id});
  await click('nav', {view: 'progress'});
  assert.match(main.innerHTML, /Restore backup/);
  assert.equal(main.innerHTML.match(/data-action="export"/g)?.length, 1);
  assert.doesNotMatch(main.innerHTML, /data-action="export-format"/);
  await click('export');
  assert.equal(dialog.open, true);
  assert.equal(dialog.innerHTML.match(/data-action="export-format"/g)?.length, 3);
  await click('close');
  assert.equal(dialog.open, false);
  await click('restore');
  assert.deepEqual([...dialog.innerHTML.matchAll(/data-action="restore-format" data-format="(\w+)"/g)].map(m => m[1]), ['pdf','xlsx','json']);
  assert.equal(writes.length, 0);
  await select(initialState(maya));
  assert.match(error.textContent, /different demo profile/);
  assert.deepEqual(writes, []);

  await select(fixture());
  assert.match(dialog.innerHTML, /Replace this demo workspace/);
  assert.match(dialog.innerHTML, /Tasks<\/span><b>1/);
  assert.deepEqual(writes, []);
  await click('close');
  assert.equal(records.size, 0);

  await click('restore');
  await select(fixture());
  unavailable = true;
  await click('confirm-restore');
  assert.match(error.textContent, /current progress is still available/);
  assert.equal(records.size, 0);
  assert.match(board.innerHTML, /Starting lead/);
  assert.doesNotMatch(board.innerHTML, /Test employer/);
  assert.equal(dialog.open, true);
  assert.deepEqual(writes, []);

  unavailable = false;
  await click('confirm-restore');
  assert.equal(dialog.open, false);
  assert.match(board.innerHTML, /Test employer/);
  assert.match(toast.textContent, /Workspace restored/);
  assert.deepEqual(records.get(alex.id).state, fixture());
  assert.equal(records.has(maya.id), false);
  assert.deepEqual(JSON.parse(stored.get(otherKey)), initialState(maya));
  assert.deepEqual(writes, [alex.id]);
});
