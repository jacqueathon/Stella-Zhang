// Run with CHROMIUM_PATH=/path/to/chromium node tests/account/matching-consent-browser.mjs.
// Browser forms, file inputs and dialogs are real. The SDK and résumé are synthetic.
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

function sdk() {
  window.authCalls = [];
  window.supabase = {createClient: () => ({auth:{
    onAuthStateChange(callback) { queueMicrotask(() => callback('INITIAL_SESSION', null)); },
    async signUp({options}) { window.authCalls.push(['signup', options.data]); return {}; },
    async signInWithPassword() { window.authCalls.push(['signin']); return {}; }
  }})};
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

async function registration(page) {
  await page.goto(origin+'/account/?view=signup');
  const terms = page.locator('#terms-accepted'), matching = page.locator('#matching-accepted');
  const submit = page.locator('#submit-login');
  const calls = () => page.evaluate(() => window.authCalls);
  const password = () => page.locator('#login [name=password]').fill('password-fixture');
  await page.locator('#login [name=email]').fill('registration@example.test');
  await password();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const href = await page.locator('#signup-consent a[href="/terms/"]').getAttribute('href');
  assert.equal(await page.locator('#signup-consent a[href="/terms/#matching"]').count(), 1);
  const notice = await page.context().newPage();
  await notice.setViewportSize(page.viewportSize());
  const response = await notice.goto(origin+href);
  assert.equal(response.status(), 200);
  assert.equal(await notice.locator('#matching').count(), 1);
  assert.equal(await notice.locator('#choices a[href="mailto:jacqueathon@gmail.com"]').innerText(), 'jacqueathon@gmail.com');
  assert.match(await notice.locator('.version').innerText(), /2027-01-01\.1/);
  assert.match(await notice.locator('body').innerText(), /questionnaire/i);
  assert.equal(await notice.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await notice.close();

  for (const box of [terms, matching]) {
    assert.equal(await box.isChecked(), false);
    assert.equal(await box.evaluate(el => el.required && el.labels.length > 0), true);
    await submit.click();
    assert.deepEqual(await calls(), []);
    await box.check();
  }
  await terms.uncheck();
  await submit.click();
  assert.deepEqual(await calls(), []);
  await terms.check();
  await submit.click();
  assert.deepEqual(await calls(), [['signup', {
    matching_notice_version:'2027-01-01.1', accepted_terms:true, accepted_job_matching:true
  }]]);

  await terms.check();
  await matching.check();
  await page.locator('#mode').click();
  assert.equal(await page.locator('#signup-consent').isVisible(), false);
  await password();
  await submit.click();
  assert.deepEqual((await calls()).at(-1), ['signin']);
  await page.locator('#mode').click();
  assert.equal(await terms.isChecked(), false);
  assert.equal(await matching.isChecked(), false);
}

async function exerciseUpload(page, fileSelector, textSelector) {
  const file = page.locator(fileSelector), text = page.locator(textSelector);
  const dialog = page.locator('#resume-consent'), permission = page.locator('#resume-permission');
  const proceed = page.locator('#resume-continue');
  const reads = () => page.evaluate(() => window.resumeReads);
  const before = await reads();
  const original = 'A draft to preserve after cancellation.';
  const content = 'EXPERIENCE\n- Analysed a synthetic data set.';
  const select = () => file.setInputFiles({name:'synthetic.txt', mimeType:'text/plain', buffer:Buffer.from(content)});
  await text.fill(original);
  for (const action of ['cancel', 'escape', 'backdrop', 'accept']) {
    await select();
    await dialog.waitFor();
    assert.equal(await dialog.evaluate(el => {
      const {left, right, top, bottom} = el.getBoundingClientRect();
      return el.matches(':modal') && el.contains(document.activeElement) && el.scrollWidth <= el.clientWidth
        && left > 1 && top > 1 && Math.abs(innerWidth-left-right) < 2 && Math.abs(innerHeight-top-bottom) < 2;
    }), true, 'The dialog should centre without clipping and contain keyboard focus.');
    assert.match(await dialog.innerText(), /Let me know if it[’']s OK/i);
    assert.equal(await dialog.locator('a[href="/terms/#matching"]').count(), 1);
    assert.equal(await permission.isChecked(), false);
    assert.equal(await proceed.isDisabled(), true);
    assert.equal(await reads(), before);
    await permission.check();
    assert.equal(await proceed.isEnabled(), true);
    assert.equal(await reads(), before);
    if (action === 'cancel') await page.locator('#resume-cancel').click();
    if (action === 'escape') await page.keyboard.press('Escape');
    if (action === 'backdrop') await page.mouse.click(1, 1);
    if (action === 'accept') await proceed.click();
    await dialog.waitFor({state:'hidden'});
    if (action !== 'accept') {
      await page.waitForFunction(selector => document.querySelector(selector).files.length === 0, fileSelector);
      assert.equal(await reads(), before);
      assert.equal(await text.inputValue(), original);
    }
  }
  await page.waitForFunction(([selector, value]) => document.querySelector(selector).value === value, [textSelector, content]);
  // Approving one read must not authorise another selection, even of the same file.
  await select();
  await dialog.waitFor();
  assert.equal(await permission.isChecked(), false);
  await page.locator('#resume-cancel').click();
  await dialog.waitFor({state:'hidden'});
  assert.equal(await text.inputValue(), content);
  assert.equal(await reads(), before+1);
}

const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH,
  args:['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND']});
try {
  const context = await browser.newContext({offline:true, serviceWorkers:'block', viewport:{width:375,height:790}});
  await context.route('**/*', serve);
  await context.addInitScript(() => {
    localStorage.setItem('hydrastack.appearance.v1', innerWidth < 500 ? 'hissy' : 'standard');
    window.resumeReads = 0;
    for (const method of ['text','arrayBuffer']) {
      const read = File.prototype[method];
      File.prototype[method] = function() { window.resumeReads++; return read.call(this); };
    }
  });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(6000);
  await registration(page);
  await page.goto(origin+'/demo/');
  await page.getByRole('button', {name:'Explore as Maya'}).click();
  await page.locator('button[data-view="profile"]:visible').first().click();
  await exerciseUpload(page, '#resumeFile', '#resumeNotes');

  await page.setViewportSize({width:1280,height:900});
  await registration(page);
  await page.goto(origin+'/demo/');
  await page.getByRole('button', {name:'Explore as Maya'}).click();
  await page.locator('button[data-view="jobs"]:visible').first().click();
  await page.locator('#main[data-section="jobs"]').waitFor();
  // The demo has no package tab in its menu. Exercise its real delegated route and editor.
  await page.evaluate(() => {
    const tab = document.createElement('button');
    tab.dataset.action = 'jobtab';
    tab.dataset.tab = 'package';
    document.body.append(tab);
    tab.click();
    tab.remove();
  });
  await page.locator('button[data-action="company-step"][data-step="resumes"]').click();
  await exerciseUpload(page, '#companyResumeFile', '#companyResumeForm textarea');
  assert.deepEqual(errors, []);
  console.log('Passed signup, sign-in and both demo résumé prompts with synthetic files.');
} finally {
  await browser.close();
}
