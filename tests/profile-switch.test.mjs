import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState, storageKey} from '../dist/core.mjs';
import {profiles} from '../dist/data.mjs';

// Exercise the application's delegated events with synthetic forms and storage.
// Browser checks additionally cover native dialog focus and FormData behavior.
test('profile switching preserves drafts on dismissal, discards explicitly and isolates saves', async t => {
  const handlers = new Map(), modalHandlers = new Map(), records = new Map();
  const [alex, maya] = profiles;
  const stored = new Map(profiles.map(p => [storageKey(p.id), JSON.stringify(initialState(p))]));
  const originalStored = [...stored];
  let form = null, active = null;
  const control = () => ({isConnected: true, dataset: {}, focus() { active = this; }});
  const heading = control(), keepEditing = control();
  const error = {textContent: ''};
  const decode = value => value.replaceAll('&amp;', '&').replaceAll('&#39;', "'").replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>');
  const main = {
    classList: {toggle() {}},
    set innerHTML(html) {
      this.html = html;
      if(form)form.isConnected = false;
      form = null;
      if(!html.includes('id="profileForm"'))return;
      const elements = {};
      for(const match of html.matchAll(/<input name="([^"]+)"[^>]*value="([^"]*)"/g))elements[match[1]] = {value: decode(match[2])};
      for(const match of html.matchAll(/<textarea[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g))elements[match[1]] = {value: decode(match[2])};
      for(const match of html.matchAll(/<select name="([^"]+)">([\s\S]*?)<\/select>/g)) {
        const selected = match[2].match(/<option selected>([^<]*)<\/option>/);
        elements[match[1]] = {value: decode(selected[1])};
      }
      form = {...control(), id: 'profileForm', elements};
    },
    get innerHTML() { return this.html; },
  };
  const app = {
    // The persistent guide is a sibling of the replaceable profile page.
    insertAdjacentHTML(where, html) {
      assert.equal(where, 'afterend');
      assert.match(html, /sj-chat/);
      this.nextElementSibling = {
        isConnected:true, remove() { this.isConnected = false; },
        addEventListener() {}, toggleAttribute() {},
        querySelector: () => ({setAttribute() {}})
      };
    },
    set innerHTML(html) {
      this.html = html;
      if(form)form.isConnected = false;
      form = null;
    },
    get innerHTML() { return this.html; },
  };
  const modal = {
    open: false, html: '', attributes: {},
    set innerHTML(html) { this.html = html; },
    get innerHTML() { return this.html; },
    showModal() { this.open = true; },
    close() { this.open = false; for(const listener of modalHandlers.get('close') ?? [])listener(); },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    querySelector(selector) {
      if(selector === '.modal-actions [data-action="close"]')return keepEditing;
      if(selector === '#restoreError')return error;
      return null;
    },
    addEventListener(name, listener) { modalHandlers.set(name, [...(modalHandlers.get(name) ?? []), listener]); },
  };
  const toast = {classList: {add() {}, remove() {}}};
  const elements = {'#app': app, '#main': main, '#main h1': heading, '#modal': modal, '#toast': toast};
  const document = {
    body: {append() {}},
    createElement(tag) {
      assert.equal(tag, 'dialog');
      const controls = {};
      return {
        setAttribute() {}, remove() {},
        querySelector(key) { return controls[key] ??= {}; },
        showModal() {
          this.open = true;
          controls['#resume-permission'].checked = true;
          controls['#resume-permission'].onchange();
          controls['#resume-continue'].onclick();
        },
        close() { this.open = false; this.onclose(); }
      };
    },
    querySelector(selector) { return selector === '#profileForm' ? form : elements[selector] ?? null; },
    addEventListener(name, listener) { handlers.set(name, [...(handlers.get(name) ?? []), listener]); },
  };
  const indexedDB = {
    open() {
      const request = {};
      queueMicrotask(() => {
        request.result = {transaction() {
          const transaction = {
            abort() { this.aborted = true; queueMicrotask(() => this.onabort?.()); },
            objectStore: () => ({
              get(id) {
                const read = {};
                queueMicrotask(() => {
                  read.result = structuredClone(records.get(id));
                  read.onsuccess();
                  if(!transaction.aborted)queueMicrotask(() => transaction.oncomplete());
                });
                return read;
              },
              put(value, id) { records.set(id, structuredClone(value)); },
            }),
          };
          return transaction;
        }};
        request.onsuccess();
      });
      return request;
    },
  };
  class FormData {
    constructor(target) { this.entries = Object.entries(target.elements).map(([name, item]) => [name, item.value]); }
    [Symbol.iterator]() { return this.entries[Symbol.iterator](); }
  }
  const globals = {document, FormData, indexedDB, BroadcastChannel: undefined,
    localStorage: {getItem: key => stored.get(key) ?? null, setItem: () => assert.fail('Unexpected legacy storage write')},
    navigator: {locks: {request: (name, run) => Promise.resolve().then(run)}},
    window: {scrollTo() {}, addEventListener() {}}, fetch: async () => ({ok: false})};
  const descriptors = Object.fromEntries(Object.keys(globals).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for(const [name, value] of Object.entries(globals))Object.defineProperty(globalThis, name, {configurable: true, value});
  t.after(() => {
    for(const [name, descriptor] of Object.entries(descriptors)) {
      if(descriptor)Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });
  t.mock.timers.enable({apis: ['setTimeout']});
  await import('../dist/app.mjs');
  const settle = async () => { for(let i = 0; i < 20; i++)await new Promise(resolve => setImmediate(resolve)); };
  const click = async (action, data = {}) => {
    const button = {...control(), dataset: {action, ...data}};
    for(const listener of handlers.get('click'))await listener({composedPath: () => [button], target: {closest: () => button}});
    await settle();
    return button;
  };
  const choose = async id => {
    await click('choose', {id});
    assert.equal(form, null, 'demo starts at recommendations without a profile gate');
    await click('nav', {view:'profile'});
  };
  const values = () => Object.fromEntries(new FormData(form));
  const escape = () => {
    let prevented = false;
    for(const listener of modalHandlers.get('cancel'))listener({preventDefault() { prevented = true; }});
    if(!prevented)modal.close();
  };

  await choose(alex.id);
  const pristine = values();
  assert.equal(Object.keys(pristine).length, 11);
  await click('switch');
  assert.equal(form, null);
  assert.equal(modal.open, false);
  assert.equal(active, heading);
  assert.equal(records.size, 0);

  await choose(alex.id);
  for(const name of Object.keys(pristine)) {
    form.elements[name].value = `${pristine[name]} changed`;
    const draftForm = form, draft = values();
    const trigger = await click('switch');
    assert.equal(modal.open, true, name);
    assert.equal(active, keepEditing);
    assert.equal(modal.attributes['aria-describedby'], 'profileSwitchDescription');
    assert.match(modal.html, /Discard unsaved profile edits/);
    await click('close');
    assert.equal(form, draftForm);
    assert.deepEqual(values(), draft);
    assert.equal(active, trigger);
    const escapeTrigger = await click('switch');
    escape();
    assert.equal(modal.open, false);
    assert.equal(active, escapeTrigger);
    assert.deepEqual(values(), draft);
    form.elements[name].value = pristine[name];
  }
  await click('switch');
  assert.equal(modal.open, false, 'reverted edits switch immediately');
  assert.equal(records.size, 0);

  await choose(alex.id);
  for(const name of Object.keys(pristine))form.elements[name].value = `unsaved ${name}`;
  await click('switch');
  await click('discard-profile-edits');
  assert.equal(active, heading);
  assert.equal(records.size, 0);
  assert.deepEqual([...stored], originalStored);
  await choose(maya.id);
  assert.equal(form.elements.name.value, maya.name);
  await click('switch');
  await choose(alex.id);
  assert.deepEqual(values(), pristine);

  const saved = {...pristine, name: 'Aster Test', skills: 'Testing, Writing', resume: 'Synthetic saved résumé'};
  for(const [name, value] of Object.entries(saved))form.elements[name].value = value;
  const submittedForm = form;
  for(const listener of handlers.get('submit'))await listener({target: submittedForm, preventDefault() {}});
  await settle();
  // The optional questionnaire is available on demand after the first result.
  assert.equal(modal.open, false);
  await click('style-open');
  assert.equal(modal.open, true);
  await click('style-skip');
  assert.equal(modal.open, false);
  assert.ok(records.get(alex.id).state.style.skippedAt, 'declining is remembered so the invitation is not repeated');
  assert.equal(records.get(alex.id).state.profile.name, saved.name);
  assert.deepEqual(records.get(alex.id).state.profile.skills, ['Testing', 'Writing']);
  assert.equal(records.has(maya.id), false);
  await click('nav', {view: 'profile'});
  assert.deepEqual(values(), saved);
  await click('switch');
  assert.equal(modal.open, false, 'saved profile switches immediately');
  await choose(alex.id);
  await click('nav', {view: 'profile'});
  assert.deepEqual(values(), saved);

  // A slow import must stay tied to its original form even after switching back.
  let finishRead;
  const sourceForm = form;
  const file = {name: 'synthetic.txt', size: 20, text: () => new Promise(resolve => { finishRead = resolve; })};
  const input = {id: 'resumeFile', dataset: {}, files: [file], closest: () => sourceForm, matches: () => false};
  const reads = handlers.get('change').map(listener => listener({target: input}));
  await settle();
  assert.equal(typeof finishRead, 'function', 'approved file read started');
  await click('switch');
  await choose(maya.id);
  finishRead('Delayed Aster résumé');
  await Promise.all(reads);
  assert.equal(form.elements.resume.value, maya.resume);
  await click('switch');
  await choose(alex.id);
  await click('nav', {view: 'profile'});
  assert.equal(form.elements.resume.value, saved.resume);
});
