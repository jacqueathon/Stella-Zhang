// Run with node tests/account/hissy-profile-browser.mjs after building dist.
// Chromium is offline. The SDK and account rows are synthetic. Browser storage is real.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {extname, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const {chromium} = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../../dist', import.meta.url));
const origin = 'http://localhost:5555';
const types = {'.html':'text/html', '.mjs':'text/javascript', '.css':'text/css',
  '.js':'text/javascript', '.woff':'font/woff', '.svg':'image/svg+xml', '.json':'application/json'};
const project = 'Designed a book exchange for a campus club.';
const text = ['Education', 'Irvine Valley College', 'Bachelor of Arts', 'Projects', project, 'Experience', 'Operations Analyst | Harbor Coast Bank | Jan 2022 - Dec 2023',
  '• Built reports using Python and SQL.', '• Never used Salesforce.', 'Skills: Power BI', 'me@example.test'].join('\n');

function sdk() {
  let owner = 'owner-a';
  const session = () => ({user:{id:owner, email:owner+'@example.test'},
    access_token:'fixture-'+owner, expires_at:Math.floor(Date.now()/1000)+3600});
  window.supabase = {createClient() {
    return {
      auth:{onAuthStateChange(callback) {
        window.switchAccount = id => { owner = id; callback('SIGNED_IN', session()); };
        queueMicrotask(() => callback('INITIAL_SESSION', session()));
      }},
      from(table) {
        const q = {table, owner, where:{}};
        return {
          select(cols, options) { q.cols = cols; q.options = options; return this; },
          eq(field, value) { q.where[field] = value; return this; },
          filter(...args) { q.filter = args; return this; },
          insert(value) { q.insert = value; return this; },
          update(value) { q.update = value; return this; },
          single() { return this; },
          maybeSingle() { return this; },
          abortSignal() { return window.queryFixture(q); },
          then(ok, fail) { return window.queryFixture(q).then(ok, fail); }
        };
      }
    };
  }};
}

async function serve(route) {
  const url = new URL(route.request().url());
  if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
  const path = url.pathname;
  const js = body => route.fulfill({contentType:'text/javascript', body});
  if (path === '/account/config.mjs') return js("export const projectUrl=location.origin, publicKey='sb_publishable_fixture';");
  if (path === '/account/supabase.js') return js('('+sdk.toString()+')()');
  const file = resolve(root, '.'+path.replace(/\/$/, '/index.html'));
  if (!file.startsWith(root+sep)) return route.abort();
  const body = await readFile(file).catch(() => null);
  return body ? route.fulfill({body, contentType:types[extname(file)] || 'application/octet-stream'})
    : route.fulfill({status:404, body:''});
}

const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH,
  args:['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND']});
try {
  const context = await browser.newContext({offline:true, serviceWorkers:'block', viewport:{width:1280,height:900}});
  await context.route('**/*', serve);
  await context.addInitScript(() => localStorage.setItem('hydrastack.appearance.v1', 'hissy'));
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const rows = new Map(), calls = [], errors = [];
  const permissions = [], workspaceWrites = [];
  let failPermission = false;
  await page.addInitScript(() => {
    window.fileReads = 0;
    const read = File.prototype.text;
    File.prototype.text = function () { window.fileReads++; return read.call(this); };
  });
  page.on('pageerror', error => errors.push(error.message));
  let release, failNextSave = false;
  const loading = new Promise(resolve => { release = resolve; });
  await page.exposeFunction('queryFixture', async q => {
    try {
      assert.equal(q.insert?.owner_id ?? q.where.owner_id, q.owner);
      if (q.table === 'customer_matching_consents') {
        assert.deepEqual(q.insert, {owner_id:q.owner, surface:'profile', notice_version:'2027-01-01.2'});
        assert.equal(q.cols, undefined);
        if (failPermission) return {data:null, error:{message:'Unavailable'}};
        permissions.push(q.insert);
        return {data:null, error:null};
      }
      if (q.table === 'customer_workspaces') {
        assert.ok(!q.insert);
        if (q.update) {
          assert.equal(q.owner,'owner-a');
          assert.equal(q.where.revision,1);
          assert.equal(q.cols,'revision');
          workspaceWrites.push(q.update);
          return {status:200, data:{revision:2}, error:null};
        }
        const saved = q.owner === 'owner-a' && workspaceWrites.at(-1);
        return {status:200, data:saved ? {...saved,revision:2} : {display_name:q.owner, career_goal:'Find an analyst role',
          career_focus:'Data & analytics', skills:'SQL', revision:1}, error:null};
      }
      assert.equal(q.table, 'customer_resume_vault');
      const row = rows.get(q.owner);
      if (q.options?.head) {
        assert.equal(q.cols, 'revision');
        assert.equal(q.options.count, 'exact');
        assert.deepEqual(q.filter, ['payload->>resumeText', 'match', '[^[:space:]]']);
        calls.push('count');
        await loading;
        return {data:null, count:row?.payload.resumeText.trim() ? 1 : 0, error:null};
      }
      const write = q.insert || q.update;
      if (write) {
        if (failNextSave) {
          failNextSave = false;
          return {data:null, error:{message:'Network unavailable'}};
        }
        calls.push('write');
        assert.equal(q.cols, 'revision');
        if (q.insert) assert.ok(!row);
        else assert.equal(q.where.revision, row.revision);
        assert.equal(write.revision, (row?.revision ?? 0)+1);
        rows.set(q.owner, {revision:write.revision, payload:write.payload});
        return {data:{revision:write.revision}, error:null};
      }
      if (q.cols === 'resumeText:payload->>resumeText') {
        calls.push('review');
        return {data:row ? {resumeText:row.payload.resumeText} : null, error:null};
      }
      assert.equal(q.cols, 'revision,payload');
      calls.push('sync');
      return {data:row ?? null, error:null};
    } catch (error) {
      errors.push(error.message);
      throw error;
    }
  });

  const card = page.locator('#profile-resume');
  const review = page.locator('#resume-actions button').filter({hasText:/review/i});
  const save = page.locator('#save-main-resume');
  const empty = () => page.locator('#profile-resume[data-state=empty]').waitFor();
  const permission = page.locator('#resume-permission');
  const proceed = page.locator('#resume-continue');
  const reads = () => page.evaluate(() => window.fileReads);
  async function selectFile() {
    const before = await reads();
    if (!await save.isVisible()) await page.locator('#resume-start').click();
    await page.locator('#school-file').setInputFiles({name:'example.txt', mimeType:'text/plain', buffer:Buffer.from(text)});
    await permission.waitFor();
    assert.equal(await permission.isChecked(), false);
    assert.equal(await proceed.isDisabled(), true);
    assert.equal(await reads(), before);
  }
  async function choose() {
    const before = permissions.length;
    await selectFile();
    await permission.check();
    await proceed.click();
    await save.waitFor();
    assert.equal(permissions.length, before+1);
  }
  async function saved() {
    await review.first().waitFor();
    assert.match(await page.locator('#resume-state').innerText(), /saved/i);
  }
  async function theme(value) {
    const menu = page.locator('#account-panel hs-theme');
    await menu.locator('.toggle').click();
    await menu.locator('[data-id="'+value+'"]').click();
  }

  await page.goto(origin+'/account/?view=workspace');
  await page.locator('#profile-resume[data-state=checking]').waitFor();
  assert.equal(await review.count(), 0);
  release();
  await empty();
  assert.equal(await save.isVisible(), false);
  assert.equal(await page.locator('#school-file').evaluate(file => file.required), false);
  const workEstimate = page.locator('#school-options .resume-work');
  await selectFile();
  assert.equal(await workEstimate.count(), 0);
  await page.keyboard.press('Escape');
  await permission.waitFor({state:'hidden'});
  assert.equal(await reads(), 0);
  assert.equal(permissions.length, 0);
  await selectFile();
  failPermission = true;
  await permission.check();
  await proceed.click();
  await page.locator('#resume-consent [role=alert]').waitFor();
  assert.equal(await reads(), 0);
  assert.equal(permissions.length, 0);
  assert.equal(await workEstimate.count(), 0);
  failPermission = false;
  await proceed.click();
  await save.waitFor();
  assert.equal(await reads(), 1);
  assert.equal(permissions.length, 1);
  assert.match(await workEstimate.textContent(), /2 years/);
  assert.match(await workEstimate.textContent(), /Operations Analyst/);
  assert.match(await workEstimate.textContent(), /Finance & banking/);
  assert.equal(await workEstimate.locator('input,textarea,select').count(), 0);
  const choices = page.locator('#school-options');
  assert.equal(await choices.locator('input:checked').count(),0);
  assert.equal(await choices.getByRole('checkbox',{name:'Add skill Python'}).count(),1);
  assert.equal(await choices.getByRole('checkbox',{name:/Add skill (SQL|Salesforce)/}).count(),0);
  assert.equal(await choices.getByLabel(/Edit past role suggestion/).inputValue(),'Operations Analyst');
  await workEstimate.locator('summary').click();
  assert.equal(await workEstimate.locator('li').first().isVisible(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await page.locator('#workspace').evaluate(form =>
    [...new FormData(form).values()].some(value => String(value).includes('Operations Analyst'))), false);
  // Dismissing a new selection must preserve the previously approved draft.
  await selectFile();
  await page.locator('#resume-cancel').click();
  await permission.waitFor({state:'hidden'});
  assert.equal(await page.locator('#main-resume-text').inputValue(), text);
  assert.equal(await reads(), 1);
  assert.equal(permissions.length, 1);
  // Unsaved text gets a navigation warning. Leaving anyway must not persist it.
  assert.equal(await page.evaluate(() => !dispatchEvent(new Event('beforeunload', {cancelable:true}))), true);
  page.once('dialog', dialog => dialog.accept());
  await page.reload();
  await empty();
  assert.equal(await review.count(), 0);
  assert.deepEqual(calls, ['count','count']);
  await choose();
  await page.locator('#discard-resume').click();
  assert.equal(await save.isVisible(), false);
  assert.deepEqual(calls, ['count','count']);
  assert.equal(await page.locator('#school-options .resume-choice').count() > 0, true);
  await choose();
  failNextSave = true;
  await save.click();
  await page.getByText(/Save unconfirmed/).waitFor();
  assert.equal(rows.size, 0);
  assert.equal(await page.locator('#main-resume-text').inputValue(), text);
  assert.equal(await page.locator('#workspace').evaluate(form => [...new FormData(form).values()].includes(document.getElementById('main-resume-text').value)), false);
  await save.click();
  await saved();
  assert.equal(rows.get('owner-a')?.payload.resumeText, text);
  assert.doesNotMatch(JSON.stringify(rows.get('owner-a')), /Finance & banking|topIndustry|industry_history/);
  assert.equal(await page.evaluate(() => dispatchEvent(new Event('beforeunload', {cancelable:true}))), true);
  assert.equal(calls.filter(call => call === 'write').length, 1);
  calls.length = 0;
  await page.setViewportSize({width:390, height:844});
  await page.reload();
  await saved();
  assert.deepEqual(calls, ['count']);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await page.locator('#school-file').evaluate(el => el.files.length), 0);
  // A remote copy alone must not mask a broken browser save.
  const device = await page.evaluate(async () => {
    const {deviceResume} = await import('/account/profile-resume.mjs');
    return (await deviceResume('owner-a')).text;
  });
  assert.equal(device, text);
  await review.first().click();
  await page.locator('#saved-review .resume-choice').first().waitFor();
  assert.equal(await page.locator('#saved-review textarea').first().inputValue(), project);
  assert.equal(await page.locator('#saved-review input:checked').count(), 0);
  // A saved copy uses the same review. Only explicitly chosen profile details
  // survive the workspace write. The original file and private estimate stay out.
  const savedReview = page.locator('#saved-review');
  await savedReview.getByLabel(/Add past role suggestion/).check();
  await savedReview.getByLabel(/Edit past role suggestion/).fill('Operations Analyst II');
  await savedReview.getByLabel('Add skill Python').check();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await savedReview.getByRole('button',{name:'Add selected to draft'}).click();
  assert.equal(await page.locator('[name=experience]').inputValue(),'Operations Analyst II');
  assert.equal(await page.locator('[name=skills]').inputValue(),'SQL, Python');
  assert.equal(workspaceWrites.length,0);
  // Focus this fixture on the account editor, with a fresh read after saving.
  await page.route(origin+'/account/', route=>route.fulfill({contentType:'text/html',body:'<a href="?view=workspace">My workspace</a>'}));
  await page.getByRole('button',{name:'Save workspace'}).click();
  await page.getByRole('link',{name:'My workspace'}).click();
  await saved();
  assert.equal(workspaceWrites.length,1);
  assert.equal(workspaceWrites[0].experience,'Operations Analyst II');
  assert.equal(workspaceWrites[0].skills,'SQL, Python');
  assert.doesNotMatch(JSON.stringify(workspaceWrites[0]),/Irvine|example.test|book exchange|Bank|Power BI|Finance|résumé|resume/i);
  assert.equal(await page.locator('[name=experience]').inputValue(),'Operations Analyst II');
  assert.equal(await page.locator('[name=skills]').inputValue(),'SQL, Python');
  await theme('standard');
  await card.waitFor({state:'hidden'});
  await page.locator('#workspace #resume-start').waitFor();
  await selectFile();
  await permission.check();
  await proceed.click();
  await page.locator('#school-options .resume-choice').first().waitFor();
  assert.match(await workEstimate.textContent(), /Operations Analyst/);
  assert.equal(await choices.getByRole('checkbox',{name:'Add skill Power BI'}).count(),1);
  assert.equal(await choices.getByRole('checkbox',{name:'Add skill Python'}).count(),0);
  assert.equal(await choices.locator('input:checked').count(),0);
  assert.equal(await reads(), 1);
  await theme('hissy');
  await saved();
  await review.first().click();
  await page.locator('#saved-review .resume-choice').first().waitFor();
  const beforeSwitch = permissions.length;
  await selectFile();
  await permission.check();
  await page.evaluate(() => window.switchAccount('owner-b'));
  await empty();
  assert.equal(await permission.isVisible(), false);
  assert.equal(await reads(), 1);
  assert.equal(permissions.length, beforeSwitch);
  assert.equal(await review.count(), 0);
  assert.equal(await page.locator('#saved-review .resume-choice').count(), 0);
  assert.equal(await workEstimate.count(), 0);
  assert.equal(await page.locator('#workspace').evaluate((form, value) =>
    [...form.elements].some(field => field.value?.includes(value)), project), false);
  assert.equal(rows.has('owner-b'), false);
  assert.equal(workspaceWrites.length,1);
  assert.equal(await page.locator('[name=experience]').inputValue(),'');
  assert.equal(await page.locator('[name=skills]').inputValue(),'SQL');
  assert.deepEqual(errors, []);
  console.log('Hissy profile passed: opt-in save, refresh, review, mobile, theme and account isolation.');
} finally {
  await browser.close();
}
