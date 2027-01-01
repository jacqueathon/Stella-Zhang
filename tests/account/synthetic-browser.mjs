// Run with PLAYWRIGHT_MODULE_URL and PLAYWRIGHT_BROWSERS_PATH, or an installed Playwright package.
// Mock account service; exercises the real static entry, workspace form and dashboard in Chromium.
import {openView} from './workspace-nav.mjs';
import {matchingNoticeVersion} from '../../dist/account/matching-consent.mjs';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE_URL ? pathToFileURL(process.env.PLAYWRIGHT_MODULE_URL).href : 'playwright');
const root = resolve(import.meta.dirname, '../../dist');
const rows = new Map();

// An upload only proposes local edits, even when the user returns later.
async function attachResume(page, name) {
  await page.locator('#resume-start').click();
  const input=page.locator('#school-file');
  assert.equal(await input.evaluate(el=>document.activeElement===el&&!el.required),true);
  const {resumeDocx}=await import('../../dist/company-docx.mjs');
  const file=resumeDocx({header:[name, 'Irvine, CA | student@example.test'],sections:[
    {title:'EDUCATION',entries:[{lines:['UC Irvine, September 2023 - June 2027'],bullets:[]}]},
    {title:'EXPERIENCE',entries:[{lines:['Campus Studio, January 2024 - December 2025','Student assistant'],
      bullets:['Organized weekly events for students and reviewed signup totals for the campus team.']}]}
  ]});
  await input.setInputFiles({name:'student.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:Buffer.from(file)});
  const consent=page.locator('#resume-consent');
  await consent.waitFor();
  assert.equal(await consent.getByRole('checkbox').isChecked(),false);
  assert.equal(await consent.getByRole('button',{name:'Continue'}).isDisabled(),true);
  assert.deepEqual(await page.evaluate(()=>window.receipts),[]);
  await consent.getByRole('checkbox').check();
  await consent.getByRole('button',{name:'Continue'}).click();
  await consent.waitFor({state:'detached'});
  assert.deepEqual(await page.evaluate(()=>window.receipts),[{
    owner_id:await page.evaluate(()=>localStorage.getItem('synthetic-owner')),surface:'profile',notice_version:matchingNoticeVersion
  }]);
}

const mockSdk = `window.receipts=[]; window.supabase = {createClient() {
  const owner = localStorage.getItem('synthetic-owner') || 'a';
  const identity = {id: owner, email: owner+'@example.test'};
  const session = {user: identity, access_token: 'test-'+owner, expires_at: Math.floor(Date.now()/1000)+3600};
  function request(method, values) {
    return {eq(){return this},select(){return this},async maybeSingle(){
      const response = await fetch('/__rows?owner='+encodeURIComponent(owner),
        {method,headers:{'content-type':'application/json'},body:method==='GET'?undefined:JSON.stringify(values)});
      return {data:await response.json(),status:response.status,error:null};
    }};
  }
  return {auth:{onAuthStateChange(cb){queueMicrotask(()=>cb('INITIAL_SESSION',localStorage.getItem('signed-out')?null:session))},
    async signOut(){localStorage.setItem('signed-out','true');return {error:null}}},
    rpc(name,params){return {async abortSignal(signal){
      const response=await fetch('/__rpc/'+name,{method:'POST',body:JSON.stringify(params),signal});
      return response.json();
    }}},
    from(table){
      if(table==='customer_matching_consents')return {insert(row){return {async abortSignal(){
        window.receipts.push(row);
        return {status:201,error:null};
      }}}};
      if(table==='customer_insights')return {async upsert(){return {status:201,error:null}}};
      return {select(){return request('GET')},insert(v){return request('POST',v)},update(v){return request('PATCH',v)}}}};
}};`;
const server = createServer(async (req,res) => {
  if(req.url.startsWith('/__rows')) {
    const id = new URL(req.url,'http://localhost').searchParams.get('owner');
    if(req.method === 'GET') return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(rows.get(id)||null));
    let body=''; for await (const part of req) body += part;
    const previous = rows.get(id);
    const revision = String(Number(previous?.revision||0)+1);
    rows.set(id,{...JSON.parse(body),revision});
    return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({revision}));
  }
  if(req.url === '/account/config.mjs') return res.writeHead(200,{'content-type':'text/javascript'}).end("export const projectUrl='http://localhost:PLACEHOLDER'; export const publicKey='sb_publishable_fixture';".replace('PLACEHOLDER',String(server.address().port)));
  if(req.url === '/account/supabase.js') return res.writeHead(200,{'content-type':'text/javascript'}).end(mockSdk);
  const filename = resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));
  if(!filename.startsWith(root+sep)) return res.writeHead(403).end();
  try {
    const content=await readFile(filename);
    res.writeHead(200,{'content-type':({'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml'})[extname(filename)]||'application/octet-stream'}).end(content);
  } catch {res.writeHead(404).end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const serverOrigin=`http://127.0.0.1:${server.address().port}`;
const url=serverOrigin+'/account/';
let browser;
try {
  browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL,executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH});
  for(const [width,height] of [[1440,900],[390,844]]) {
    async function offlineContext(){
      const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block'});
      if(process.env.JOURNEY_TEST_TIMEOUT)ctx.setDefaultTimeout(Number(process.env.JOURNEY_TEST_TIMEOUT));
      await ctx.route('**/*',route=>new URL(route.request().url()).origin===serverOrigin
        ? route.continue() : route.abort());
      return ctx;
    }
    const a=await offlineContext();
    const requests=[];
    const feedCalls=[],overviewCalls=[];
    let failRefresh=false;
    await a.route('**/__rpc/*',route=>{
      const req=route.request();
      const name=req.url().split('/').pop();
      // Background lookups and sync are independent of paginated job searches.
      if(name==='atlas_h1b_summary')return route.fulfill({json:{data:[]}});
      if(!['z12_job','explore_jobs','explore_job_detail'].includes(name)){
        return route.fulfill({json:{data:null,error:'Service unavailable in the offline fixture'}});
      }
      const params=req.postDataJSON();
      if(name==='z12_job'){
        overviewCalls.push(params);
        return route.fulfill({json:{data:{context:'The analyst uses Tableau to measure the effect of campaigns.',question:'Which channels had the biggest impact?'}}});
      }
      if(name==='explore_jobs'&&params.company==='Figma'){
        const row={id:'fg-17',title:posting.title,employer:'Figma',location:'Irvine',url:posting.absolute_url,observed:'2026-12-18T12:00:00Z'};
        return route.fulfill({json:{data:{rows:[row],employers:['Figma'],total:1,updated:row.observed}}});
      }
      feedCalls.push({name,params});
      if(name==='explore_job_detail') return route.fulfill({json:{data:{
        description:'Create marketing campaigns using Tableau and Python.',
        facts:{skills:['tableau','python']}}}});
      if(failRefresh) return route.fulfill({json:{error:'Test failure'}});
      const page=params.page_number;
      const row={id:'id-'+page,title:'Marketing analyst '+page,employer:'Studio',location:'Irvine',
        url:'https://jobs.lever.co/studio/'+page,observed:'2026-12-18T12:00:00Z'};
      return route.fulfill({json:{data:{rows:[row],employers:['Studio'],total:21,updated:row.observed}}});
    });
    const posting={id:17,title:'Marketing Associate',location:{name:'Irvine, CA'},
      absolute_url:'https://job-boards.greenhouse.io/figma/jobs/17'};
    const secondRole={...posting,id:18,title:'Marketing Analyst',absolute_url:'https://job-boards.greenhouse.io/figma/jobs/18'};
    await a.route('https://boards-api.greenhouse.io/**',route=>{
      const path=new URL(route.request().url()).pathname;
      requests.push(path);
      const json=path.endsWith('/figma/jobs/17') ? {...posting,content:'Plan marketing campaigns.'}
        : path.endsWith('/figma/jobs/18') ? {...secondRole,content:'Measure marketing campaigns.'}
        : {jobs:path.endsWith('/figma/jobs')?[posting,secondRole]:[]};
      return route.fulfill({json,headers:{'access-control-allow-origin':'*'}});
    });
    await a.addInitScript(()=>localStorage.setItem('synthetic-owner','a'));
    const first=await a.newPage(); await first.goto(url);
    const errors=[];
    first.on('pageerror',error=>errors.push(error.message));
    await first.getByText('Your workspace is empty').waitFor();
    await first.getByLabel('Your name').fill('Alex Synthetic');
    await first.getByRole('button',{name:/Add your résumé/i}).waitFor();
    assert.equal(await first.locator('#workspace input[type=file]:required').count(),0);
    await first.getByLabel('Career goal').fill('Marketing');
    await first.getByLabel('Career focus').selectOption({label:'Marketing & growth'});
    await first.getByLabel('Skills (comma separated)').fill('Marketing, Campaigns');
    assert.equal(await first.locator('#profile-options').evaluate(el=>el.open),false);
    await first.locator('#profile-options > summary').click();
    await first.getByLabel('Preferred location').selectOption({label:'Orange County'});
    await first.getByLabel('Graduation month (optional)').fill('2027-08');
    await first.getByLabel('Target job titles').fill('Marketing Associate');
    await first.getByLabel('Work arrangement').selectOption({label:'Hybrid'});
    await first.getByLabel('Opportunity type').selectOption({label:'Entry level'});
    await first.getByLabel('Degree or field of study').fill('Communications');
    await first.getByText('Find skills in my experience or résumé').click();
    await first.getByLabel('Optional résumé excerpt').fill('Used Tableau for private-sample-821.');
    await first.getByRole('button',{name:'Suggest skills'}).click();
    await first.getByRole('button',{name:'+ Tableau'}).click();
    assert.match(await first.getByLabel('Skills (comma separated)').inputValue(),/Tableau/);
    await first.getByLabel('Available to start').fill('2027-09');
    assert.equal(await first.evaluate('document.documentElement.scrollWidth <= innerWidth'),true);
    await first.getByRole('button',{name:'Save workspace'}).click();
    const openArchive = async page => {
      await openView(page,'jobs');
      await page.locator('.job-tabs [data-tab=jobs]').click();
      await page.locator('#jobSearch').waitFor();
      return page.locator('#main .grid-3');
    };
    await first.locator('.fy-upcoming').waitFor();
    assert.equal(await first.locator('.home-jobs').count(),0);
    assert.ok(!JSON.stringify(rows.get('a')).includes('private-sample-821'));
    const dialog=first.locator('#modal');
    const navigate = async view => {
      await openView(first,view);
      await first.locator('main[data-section="'+view+'"]').waitFor();
    };
    assert.equal(await dialog.isVisible(),false);
    await first.locator('.fy-styles').click();
    await first.locator('[data-action="style-open"]').click();
    await dialog.getByRole('button',{name:'Not now'}).click();
    await dialog.waitFor({state:'hidden'});
    await navigate('radar');
    await first.getByRole('heading',{name:'Hiring Radar',exact:true}).waitFor();
    await navigate('tasks');
    await first.locator('#taskForm').waitFor();
    const closeTool=async()=>{
      assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
      await dialog.getByRole('button',{name:'Close dialog'}).click();
      await dialog.waitFor({state:'hidden'});
    };
    await navigate('progress');
    await first.getByRole('button',{name:'Plan my next steps'}).click();
    await dialog.getByRole('button',{name:'Find a role'}).click();
    await dialog.getByRole('button',{name:'Marketing coordinator',exact:true}).click();
    await dialog.getByRole('button',{name:'Review Compare two campaigns'}).click();
    await dialog.getByLabel('Task title').fill('Review my marketing portfolio');
    await dialog.getByRole('button',{name:'Save task'}).click();
    await dialog.getByText('Review my marketing portfolio',{exact:true}).waitFor();
    await closeTool();
    await first.getByRole('button',{name:'Plan my next steps'}).click();
    await dialog.getByText('Review my marketing portfolio',{exact:true}).waitFor();
    await closeTool();
    await navigate('home');
    await first.locator('.task-widget').getByText('Review my marketing portfolio',{exact:true}).waitFor();
    if(process.argv.includes('--planner-only')){
      assert.deepEqual(errors,[]);
      console.log('PASS',width+'x'+height,'account setup, planner save, reopen and home widget');
      await a.close();
      rows.clear();
      continue;
    }
    await first.getByRole('button',{name:'Explore career paths'}).click();
    await dialog.getByText('Marketing coordinator',{exact:true}).waitFor();
    await closeTool();
    await first.locator('.fy-upcoming [data-tab=events]').waitFor();
    assert.equal(requests.length,0);
    await first.locator('.customer-menu summary').click();
    await first.getByRole('link',{name:'My workspace'}).click();
    await first.getByRole('link',{name:'Back to dashboard'}).waitFor();
    assert.equal(await first.locator('#back-home').isVisible(),false);
    await attachResume(first,'Alex Synthetic');
    await first.locator('#school-options').getByRole('button',{name:'Skip'}).click();
    assert.equal(await first.locator('[name=university]').inputValue(),'');
    assert.equal(await first.locator('#school-file').inputValue(),'');
    await first.getByRole('link',{name:'Back to dashboard'}).click();
    await first.locator('.fy-upcoming').waitFor();
    assert.equal(new URL(first.url()).pathname,'/account/');
    assert.equal(await first.locator('.customer-menu summary').getAttribute('aria-label'),'Account menu for Alex Synthetic');
    assert.equal(await first.locator('.customer-menu summary .avatar').innerText(),'AS');
    assert.equal(await first.locator('#credentials').isVisible(),false);
    const archive=await openArchive(first);
    assert.match(await archive.innerText(),/overlaps with your profile/);
    assert.equal(await first.getByRole('button',{name:'Archive',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(requests.length,0);
    await navigate('network');
    for(const name of ['Events','Mentorship','Social Capital','Priority contacts']) {
      const tab=first.locator('.network-tabs').getByRole('button',{name});
      await tab.press('Enter');
      assert.equal(await tab.getAttribute('aria-pressed'),'true');
      assert.equal(await first.evaluate('document.documentElement.scrollWidth <= innerWidth'),true);
    }
    await first.getByRole('button',{name:'Find relevant contacts'}).click();
    await dialog.getByRole('button',{name:'Contact details'}).first().click();
    await dialog.getByRole('button',{name:'Prepare talking points'}).click();
    assert.match(await dialog.getByLabel('Connection note').inputValue(),/Marketing Associate/);
    await closeTool();
    await navigate('jobs');
    await first.locator('.job-tabs [data-tab=live]').click();
    await first.getByRole('button',{name:'Find matching jobs'}).waitFor();
    assert.equal(requests.length,0);
    await first.getByRole('button',{name:'Compare a job description'}).click();
    await dialog.getByLabel('Job description').fill('Marketing analyst using Tableau and Python');
    await dialog.getByLabel('Résumé or project examples').fill('Built Tableau dashboards for private-sample-422.');
    await dialog.getByRole('button',{name:'Compare with my profile'}).click();
    await dialog.getByText('Python',{exact:true}).waitFor();
    assert.match(await dialog.locator('.coach-results').innerText(),/private-sample-422/);
    await closeTool();
    await first.locator('#modal .coach').waitFor({state:'detached'});
    assert.equal(requests.length,0);
    await first.getByRole('button',{name:'Find matching jobs'}).click();
    const results=first.locator('#live-careers');
    const card=results.locator('[data-match-id="figma:17"]');
    const closeBrief=first.getByRole('button',{name:'Close job brief'});
    const openBrief=async panel=>{
      // The toggle handler can move an already visible button into a hidden tab.
      await Promise.all([
        panel.evaluate(el=>new Promise(done=>el.addEventListener('toggle',()=>done(),{once:true}))),
        panel.locator('summary').first().click()
      ]);
      const sources=first.locator('.jb[open] [data-jb=sources]');
      if(await sources.count())assert.equal(await sources.getAttribute('aria-pressed'),'true');
      await panel.getByRole('button',{name:'Prepare for this role'}).waitFor();
    };
    const match=card.locator('details.z-match');
    await openBrief(match);
    await card.locator('.z-match[data-role-state="ready"]').waitFor();
    assert.deepEqual(overviewCalls.at(-1),{p_action:'overview',p_url:posting.absolute_url,p_listing_id:'fg-17'});
    assert.equal(requests.length,12);
    assert.deepEqual(requests.slice(-2).sort(),['/v1/boards/figma/jobs/17','/v1/boards/figma/jobs/18']);
    assert.equal(await card.getByRole('link',{name:'View employer posting'}).getAttribute('href'),posting.absolute_url);
    assert.match(await card.innerText(),/Skills mentioned: marketing, campaigns/i);
    await card.getByRole('button',{name:'Prepare for this role'}).click();
    await dialog.getByText('Practice question').waitFor();
    assert.match(await dialog.innerText(),/campaigns/i);
    await closeTool();
    if(await closeBrief.isVisible())await closeBrief.click();
    await results.getByRole('button',{name:'Compare skills across matches'}).click();
    await dialog.getByText('Campaigns · 2 of 2').waitFor();
    await closeTool();
    await first.getByRole('button',{name:'Refresh matches'}).click();
    await first.getByRole('button',{name:'Refresh matches'}).waitFor();
    assert.equal(requests.length,24);
    assert.match(await results.innerText(),/Last checked/);
    assert.equal(await first.evaluate('document.documentElement.scrollWidth <= innerWidth'),true);
    // The daily briefing may read the catalogue. Clear the count only after checking
    // that the only opened vacancy is Figma's verified board ID.
    assert.deepEqual(feedCalls.filter(c=>c.name==='explore_job_detail').map(c=>c.params.listing_id),['fg-17']);
    feedCalls.length=0;
    const explore=first.getByRole('button',{name:'Explore jobs',exact:true});
    const feed=first.locator('#job-feed');
    const search=feed.getByRole('searchbox',{name:'Role or company'});
    const place=feed.getByRole('searchbox',{name:'Location'});
    const employer=feed.getByRole('combobox',{name:'Employer'});
    await explore.press('Enter');
    await feed.getByText('Page 1 of 2').waitFor();
    assert.equal(await explore.evaluate(el=>el===document.activeElement),true);
    await search.fill('Marketing');
    await explore.click();
    assert.equal(await search.inputValue(),'Marketing');
    assert.equal(feedCalls.length,1);
    await feed.locator('.z-filters > summary').click();
    await place.fill('Irvine');
    await employer.selectOption('Studio');
    await feed.getByRole('button',{name:'Search',exact:true}).click();
    await feed.getByRole('button',{name:'Next'}).click();
    await feed.getByText('Page 2 of 2').waitFor();
    assert.equal(await feed.locator('.feed-bar [role=status]').evaluate(el=>el===document.activeElement),true);
    const matches=first.locator('.job-tabs [data-tab="live"]');
    await matches.click();
    await explore.click();
    await feed.getByText('Page 2 of 2').waitFor();
    assert.deepEqual(feedCalls.at(-1),{name:'explore_jobs',params:{keywords:'Marketing',place:'Irvine',company:'Studio',page_number:2}});
    assert.deepEqual(await Promise.all([search.inputValue(),place.inputValue(),employer.inputValue()]),['Marketing','Irvine','Studio']);
    assert.ok(feedCalls.every(c=>c.name==='explore_jobs'));
    const listing=feed.locator('details[data-job]');
    await openBrief(listing);
    const prepare=feed.getByRole('button',{name:'Prepare for this role'});
    await prepare.click();
    await dialog.getByText('Practice question').waitFor();
    assert.match(await dialog.innerText(),/Collected listing/);
    assert.match(await dialog.innerText(),/Tableau/);
    assert.match(await dialog.innerText(),/Python/);
    assert.equal(await dialog.getByRole('link',{name:'Employer posting'}).getAttribute('href'),'https://jobs.lever.co/studio/2');
    assert.deepEqual(feedCalls.at(-1),{name:'explore_job_detail',params:{listing_id:'id-2'}});
    assert.equal(feedCalls.filter(c=>c.name==='explore_job_detail').length,1);
    await closeTool();
    // A dialog must close to reach Refresh. Inline details should stay open across refreshes.
    const separateBrief=await closeBrief.isVisible();
    if(separateBrief)await closeBrief.click();
    const checkListing=async()=>{
      assert.equal(await listing.getAttribute('data-job'),'id-2');
      if(separateBrief)await openBrief(listing);
      await prepare.waitFor();
      if(separateBrief)await closeBrief.click();
    };
    const refresh=feed.getByRole('button',{name:'Refresh'});
    failRefresh=true;
    await refresh.click();
    await feed.getByText(/Refresh failed/).waitFor();
    await checkListing();
    failRefresh=false;
    await refresh.click();
    await feed.getByText(/Newest first/).waitFor();
    await checkListing();
    assert.equal(feedCalls.filter(c=>c.name==='explore_job_detail').length,2);
    assert.equal(await first.evaluate('document.documentElement.scrollWidth <= innerWidth'),true);
    await feed.getByRole('button',{name:'Clear'}).click();
    await feed.getByText('Page 1 of 2').waitFor();
    assert.deepEqual(feedCalls.at(-1).params,{keywords:'',place:'',company:'',page_number:1});
    assert.equal(requests.length,24);
    await first.getByRole('button',{name:'Archive',exact:true}).click();
    await first.getByRole('searchbox',{name:'Search jobs'}).waitFor();
    await first.locator('.job-tabs [data-tab="companies"]').click();
    await first.getByRole('button',{name:'Search company evidence'}).click();
    await dialog.getByLabel('Research scope').selectOption('');
    await dialog.getByLabel('Topic or question').fill('Anduril campus');
    await dialog.getByRole('button',{name:'Search evidence'}).click();
    await dialog.locator('.coach-card').filter({hasText:/Anduril/i}).first().waitFor();
    assert.match(await dialog.getByRole('link',{name:'Read source'}).first().getAttribute('href'),/^https:/);
    await closeTool();
    await matches.click();
    assert.equal(requests.length,24);
    await first.getByRole('link',{name:'Edit search preferences'}).click();
    await first.getByLabel('Target job titles').waitFor();
    assert.equal(await first.getByLabel('Target job titles').inputValue(),'Marketing Associate');
    assert.equal(await first.getByLabel('Available to start').inputValue(),'2027-09');
    await first.getByLabel('Preferred location').selectOption('other');
    await first.getByLabel('Cities or regions').fill('Irvine, Seattle');
    await first.getByLabel('Career focus',{exact:true}).selectOption('other');
    await first.getByLabel('Your field of interest').fill('Brand storytelling');
    await first.getByRole('button',{name:'Save workspace'}).click();
    await first.getByRole('button',{name:'Find matching jobs'}).waitFor();
    assert.equal(rows.get('a').career_focus,'Brand storytelling');
    assert.equal(rows.get('a').preferred_location,'Irvine, Seattle');
    assert.equal(requests.length,24);
    await first.getByRole('link',{name:'Edit search preferences'}).click();
    await first.getByLabel('Your field of interest').waitFor();
    assert.equal(await first.getByLabel('Your field of interest').inputValue(),'Brand storytelling');
    await first.getByRole('link',{name:'Back to jobs'}).click();
    await first.getByRole('button',{name:'Find matching jobs'}).waitFor();
    await first.getByRole('link',{name:'Edit search preferences'}).click();
    await first.getByLabel('Career focus',{exact:true}).selectOption('Marketing & growth');
    await first.getByRole('button',{name:'Save workspace'}).click();
    await navigate('home');
    await first.locator('.fy-upcoming').waitFor();
    const second=await offlineContext();
    await second.addInitScript(()=>localStorage.setItem('synthetic-owner','a'));
    const reload=await second.newPage(); await reload.goto(url);
    await reload.locator('.fy-upcoming').waitFor();
    await (await openArchive(reload)).getByText('Assistant Brand Manager',{exact:false}).first().waitFor();
    const b=await offlineContext();
    await b.addInitScript(()=>localStorage.setItem('synthetic-owner','b'));
    const other=await b.newPage(); await other.goto(url);
    await other.getByText('Your workspace is empty').waitFor();
    assert.equal(rows.has('b'),false);
    assert.equal(await other.getByLabel('Skills (comma separated)').inputValue(),'');
    await other.getByLabel('Your name').fill('Blair Synthetic');
    await attachResume(other,'Blair Synthetic');
    const option=other.getByRole('checkbox',{name:/Add university or college suggestion/}).first();
    await option.waitFor();
    assert.equal(await option.isChecked(),false);
    assert.equal(rows.has('b'),false);
    await option.check();
    await other.getByRole('button',{name:'Add selected to draft'}).click();
    assert.equal(await other.locator('[name=university]').inputValue(),'University of California, Irvine');
    assert.equal(rows.has('b'),false);
    await other.getByLabel('Career goal').fill('Finance');
    await other.getByLabel('Career focus').selectOption({label:'Finance & business'});
    await other.getByLabel('Skills (comma separated)').fill('Finance, Excel, Forecasting');
    await other.getByRole('button',{name:'Save workspace'}).click();
    await other.locator('.fy-upcoming').waitFor();
    const otherArchive=await openArchive(other);
    await openArchive(first);
    assert.notEqual(await otherArchive.locator('h3').first().innerText(),
      await archive.locator('h3').first().innerText());
    assert.match(await archive.innerText(),/Assistant Brand Manager/);
    assert.equal(rows.get('b').university,'University of California, Irvine');
    assert.ok(!JSON.stringify(rows.get('b')).includes('student@example.test'));
    assert.notEqual(rows.get('a').skills,rows.get('b').skills);
    assert.match(await archive.innerText(),/Snapshot/);
    assert.equal(await first.evaluate('document.documentElement.scrollWidth <= innerWidth'),true);
    await first.locator('.customer-menu summary').click();
    await first.getByRole('button',{name:'Sign out'}).click();
    await first.getByRole('link',{name:'Back to HydraStack'}).waitFor();
    assert.equal(await first.locator('#back-dashboard').isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log('PASS',width+'x'+height,'signed-in return links, explicit sign-out, custom profile, on-demand search and refresh, posting verification, A/B account isolation, layout');
    await a.close(); await second.close(); await b.close();
    rows.clear();
  }
} finally {await browser?.close(); await new Promise(ok=>server.close(ok));}