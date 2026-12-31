// Run against isolated static assets only. Every external request is blocked.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {resolve,extname,sep} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE_URL?pathToFileURL(process.env.PLAYWRIGHT_MODULE_URL).href:'playwright');
const root=fileURLToPath(new URL('../../dist/',import.meta.url));
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH,headless:true});
try {
 for(const theme of ['hissy','standard'])for(const width of [1280,390,320]){
  const context=await browser.newContext({viewport:{width,height:840},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.origin!=='https://workspace.test'||r.request().method()!=='GET')return r.abort();
    const path=resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
    if(!path.startsWith(root))return r.abort();
    const contentType={'.mjs':'application/javascript','.js':'application/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'}[extname(path)];
    try{await r.fulfill({body:await readFile(path),contentType})}
    catch{await r.fulfill({status:404,body:''})}
  });
  await context.addInitScript(t=>localStorage.setItem('hydrastack.appearance.v1',t),theme);
  const p=await context.newPage();
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message); console.error(e.stack)});
  p.setDefaultTimeout(4000);
  async function check(s){
    if(process.env.JOURNEY_SHOTS)await p.screenshot({path:process.env.JOURNEY_SHOTS+'/'+theme+width+s+'.png'});
    const size=await p.evaluate(()=>[document.documentElement.scrollWidth,window.innerWidth]);
    assert.ok(size[0]<=size[1]+1,theme+' '+s+' overflows '+size);
    assert.deepEqual(errors,[]);
  }
  const click=selector=>p.locator(selector).first().click();
  const nav=where=>click('nav [data-action="nav"][data-view="'+where+'"]:visible');
  await p.goto('https://workspace.test/');
  await p.waitForSelector('[data-guide] .sj-guide');
  await check('landing');
  await click('[href="#how-it-works"]');
  await p.waitForSelector('[data-guide] .sj-guide[open]');
  await click('[data-guide] a[href="/demo/?guide=alex"]');
  await p.waitForSelector('hs-market h2');
  await check('home');
  assert.equal(await p.locator('[data-intent]').count(),8);
  await click('[data-action="alex-task"]');
  await click('#leadTaskForm button[type=submit]');
  await p.waitForSelector('[data-section="tasks"]');
  assert.match(await p.locator('#main').innerText(),/campaign workflow/);
  await check('tasks');
  await nav('radar');
  await p.waitForSelector('.mr-compare select');
  await check('radar');
  await click('.mr-compare [data-action="save"]');
  await p.waitForSelector('.mr-compare [data-action="save"][aria-pressed=true]');
  await click('.mr-compare [data-action="save"][aria-pressed=true]');
  await p.waitForSelector('#leadRemovalDescription');
  await click('#modal [data-action=close]');
  assert.equal(await p.locator('.mr-compare [aria-pressed=true]').count(),1);
  await nav('home');
  await click('.sj-start summary');
  await p.waitForSelector('.sj-start[open]');
  await check('start');
  await click('[data-intent="practice"]');
  await p.waitForSelector('#leadTaskForm');
  await click('#modal [data-action=close]');
  await click('[data-intent="graduate"]');
  await p.waitForSelector('.sj-goal');
  await click('[data-action=plan-week]');
  assert.match(await p.locator('#leadTaskForm input[name=title]').inputValue(),/Shortlist two roles/);
  await click('#modal [data-action=close]');
  await click('[data-action=dismiss-goal]');
  assert.equal(await p.locator('.sj-goal').count(),0);
  await nav('jobs');
  await p.waitForSelector('[data-action="job"]');
  await check('jobs');
  await nav('network');
  await p.waitForSelector('.network-tabs');
  await check('network');
  await context.close();
  console.log(theme,width,'demo passed');
 }
}finally{await browser.close()}
