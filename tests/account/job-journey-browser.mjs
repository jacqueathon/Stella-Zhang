// Run with node tests/account/job-journey-browser.mjs after building dist.
// Chromium only receives intercepted, in-memory responses. No live accounts or APIs.
import {openView} from './workspace-nav.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {extname,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
const playwright=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE_URL||createRequire(import.meta.url).resolve('playwright')).href);
const root=resolve(import.meta.dirname,'../../dist');
const origin='http://localhost:5555';
const accountURL=origin+'/account/?view=jobs';
const sharedURL=origin+'/#job/greenhouse/doordashusa/8510190';
const title='GTM Engineer, B2B Marketing Technology (Associate Manager, Growth Marketing)';
const url='https://job-boards.greenhouse.io/doordashusa/jobs/8510190';
const posting={id:8510190,absolute_url:url,title,location:{name:'Los Angeles, CA'}};
const row={id:'catalogue-id-8510190',url,title,employer:'DoorDash',location:posting.location.name,observed:new Date().toISOString()};
const context='Connect customer data with the warehouse.';
const skills=['Python','SQL','JavaScript','Salesforce','Snowflake'];
const description='Build integrations for growth marketing. 5+ years of relevant experience, including 2+ years in production automation.';

const stamp=new Date(Date.now()-60000).toISOString();
const article={date:stamp.slice(0,10),title:'Weekly earnings in the sample labour market',
  url:'https://www.bls.gov/opub/ted/'+stamp.slice(0,4)+'/fixture.htm'};
const employerBrief={employer:'DoorDash',hiring_at:stamp,openings:3,departments:{marketing:3},edition:{
  employer:'DoorDash',as_of:stamp,lead:'A sample company update.',reading:'One example.',work:'Marketing.',
  question:'How did the project change your work?',hypotheses:[],chart:null,
  facts:[{date:stamp.slice(0,10),title:'Example',fact:'A project was announced.',url:'https://example.org/project'}]
}};

function sdk(){
  window.supabase={createClient(){
    const user={id:'synthetic-owner',email:'student@example.test'};
    const session={user,access_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600};
    return {
      auth:{onAuthStateChange(cb){queueMicrotask(()=>cb('INITIAL_SESSION',session))}},
      from(table){return {select(){return this},eq(){return this},order(){return this},limit(){return this},
        async abortSignal(){return {data:table==='priority_directory'?[{
          id:'net-012345678901234567890123',name:'Sample Peer',company:'DoorDash',title:'Recent graduate in Marketing',
          topic:'Marketing',school:'UC Irvine',kind:'speaker',checked_on:'2026-12-28',
          source_url:'https://ics.uci.edu/event/sample/',linkedin_url:'https://www.linkedin.com/in/sample-peer'
        }]:[]}},async maybeSingle(){return {status:200,error:null,data:{
          display_name:'Test student',career_goal:'Growth marketing',career_focus:'Marketing & growth',
          skills:'Python, SQL',university:'UC Irvine',target_roles:'GTM Engineer, Growth Marketing',opportunity_type:'New graduate',
          preferred_location:'Los Angeles County',experience:'SQL marketing campaigns',revision:'1'}}}}},
      rpc(name,params){return {abortSignal(){return window.mockRead(name,params)}}}
    };
  }};
}
async function respond(route){
  const u=new URL(route.request().url());
  if(u.origin==='https://boards-api.greenhouse.io'){
    const json=u.pathname.endsWith('/doordashusa/jobs/8510190')?{...posting,content:description}:
      {jobs:u.pathname.endsWith('/doordashusa/jobs')?[posting]:[]};
    return route.fulfill({json,headers:{'access-control-allow-origin':'*'}});
  }
  if(u.origin==='http://localhost:5555'&&u.pathname.startsWith('/rest/v1/rpc/')){
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey, content-type'};
    if(route.request().method()==='OPTIONS')return route.fulfill({headers,status:204});
    if(u.pathname==='/rest/v1/rpc/hissy_job'){
      const request=route.request();
      assert.equal(request.method(),'POST');
      assert.equal(u.search,'');
      assert.deepEqual(request.postDataJSON(),{p_url:url});
      assert.equal(request.headers().apikey,'sb_publishable_fixture');
      assert.equal(request.headers().authorization,undefined);
      assert.equal(request.headers().referer,undefined);
      assert.equal((await request.allHeaders()).cookie,undefined);
      return route.fulfill({headers,json:{url,title,employer:row.employer,location:row.location,
        discovered:stamp,observed:row.observed,description}});
    }
    const {p_employer:employer}=route.request().postDataJSON();
    if(u.pathname.endsWith('/hissy_company_reports'))return route.fulfill({headers,json:employer===null?
      [{employer:'DoorDash',report:true,outlook:false}]:[{employer,report:employerBrief}]});
    if(u.pathname.endsWith('/hissy_radar_totals'))return route.fulfill({headers,json:{employer,days:[],quarters:[],h1b:[]}});
  }
  if(u.origin!==origin)return route.abort();
  if(u.pathname==='/api/labour-news'){
    assert.equal(u.search,'');
    assert.equal(route.request().headers().referer,undefined);
    return route.fulfill({json:{item:article}});
  }
  if(u.pathname==='/account/config.mjs')return route.fulfill({contentType:'text/javascript',body:"export const projectUrl='http://localhost:5555';export const publicKey='sb_publishable_fixture';"});
  if(u.pathname==='/account/supabase.js')return route.fulfill({contentType:'text/javascript',body:'('+sdk.toString()+')()'});
  const file=resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));
  if(!file.startsWith(root+sep))return route.abort();
  const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
  const body=await readFile(file).catch(()=>null);
  return body?route.fulfill({body,contentType:mime[extname(file)]||'application/octet-stream'}):route.fulfill({status:404,body:''});
}
async function checkActions(actions){
  const share=actions.locator('[data-share-job]');
  const apply=actions.locator('a[target="_blank"]');
  await share.waitFor();
  assert.match(await share.innerText(),/Share/i);
  assert.equal(await apply.getAttribute('href'),url);
  const [a,b]=await Promise.all([apply.boundingBox(),share.boundingBox()]);
  assert.ok(a&&b&&b.height>=44,'Share should be a full-size button');
  assert.ok(Math.abs(a.y+a.height/2-b.y-b.height/2)<4 &&
    (a.x+a.width<=b.x || b.x+b.width<=a.x),'Share must sit beside Apply without overlapping');
  return share;
}
async function checkRecipient(link,theme,viewport){
  const guest=await browser.newContext({serviceWorkers:'block',viewport});
  try{
    await guest.route('**/*',respond);
    await guest.addInitScript(value=>localStorage.setItem('hydrastack.appearance.v1',value),theme);
    const recipient=await guest.newPage();
    recipient.setDefaultTimeout(6000);
    const requests=[];
    recipient.on('request',request=>requests.push(new URL(request.url()).pathname));
    await recipient.goto(link);
    const job=recipient.locator('hs-guest .role-page');
    await job.getByRole('heading',{name:title,exact:true}).waitFor();
    assert.equal(recipient.url(),sharedURL);
    assert.equal(await job.locator('.role-head strong').first().innerText(),row.employer);
    assert.doesNotMatch(await job.innerText(),/Sample Peer|Test student|student@example\.test|synthetic-owner|Stretch opportunity/);
    const share=await checkActions(job.locator('.role-actions'));
    await recipient.evaluate(()=>{
      Object.defineProperty(navigator,'share',{value:async data=>{window.shared=data.url}});
    });
    await share.click();
    assert.equal(await recipient.evaluate(()=>window.shared),sharedURL);
    assert.ok(requests.includes('/rest/v1/rpc/hissy_job'));
    assert.ok(!requests.includes('/account/supabase.js'),'The public job must not require an account');
    assert.ok(await recipient.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(theme==='hissy'&&viewport.width===390)await checkOtherSources(recipient,job);
  }finally{await guest.close()}
}
async function checkOtherSources(page,job){
  const remote='https://jobs.lever.co/sample/remote-1';
  let lookups=0;
  await page.route('**/rest/v1/rpc/hissy_job',route=>{
    const {p_url}=route.request().postDataJSON();
    assert.ok([remote,remote+'0'].includes(p_url));
    return route.fulfill({json:null});
  });
  await page.route('**/api/job-posting?*',route=>{
    const request=route.request();
    assert.equal(request.headers().referer,undefined);
    const link=new URL(request.url()).searchParams.get('url');
    lookups++;
    return link===remote?route.fulfill({json:{url:link,title:'Remote analyst',employer:'Example',description:'Remote details'}}):
      route.fulfill({status:404,json:null});
  });
  await page.goto(origin+'/#job/lever/sample/remote-1');
  await job.getByText('Remote details').waitFor();
  assert.equal(await job.locator('a.primary').getAttribute('href'),remote);
  await page.reload();
  await job.getByText('Remote details').waitFor();
  await page.goto(origin+'/#job/lever/sample/remote-10');
  await page.getByText(/couldn’t confirm this listing/).waitFor();
  assert.equal(await job.count(),0);
  await page.goto(origin+'/#job/archive/ttm-finance-process-automation');
  await job.getByText(/Archived listing/).waitFor();
  await job.getByRole('heading',{name:'Analyst, Finance Process Automation'}).waitFor();
  assert.equal(lookups,3);
  await page.goto(origin+'/#job/greenhouse/bad/invalid');
  await page.getByText(/This listing is no longer available/).waitFor();
  assert.equal(await job.count(),0);
  assert.equal(lookups,3);
}
const browser=await (playwright.chromium||playwright.default.chromium).launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH,headless:true});
let baseline;
try{
  for(const viewport of [{width:1360,height:900},{width:390,height:844}])for(const theme of ['hissy','standard']){
    const hissy=theme==='hissy';
    const tenant=await browser.newContext({serviceWorkers:'block',viewport});
    await tenant.route('**/*',respond);
    await tenant.addInitScript(value=>{
      localStorage.setItem('hydrastack.appearance.v1',value);
      Object.defineProperty(navigator,'share',{value:undefined});
      Object.defineProperty(navigator,'clipboard',{value:{async writeText(link){window.copiedJob=link}}});
    },theme);
    const calls=[],errors=[];
    await tenant.exposeFunction('mockRead',(name,p)=>{
      calls.push({name,p});
      switch(name){
        case 'explore_jobs':return {data:{rows:[row],employers:['DoorDash'],total:1,updated:row.observed}};
        case 'explore_job_detail':return {data:{description,review_fields:[],analysis:{skills}}};
        case 'z12_job':return {data:{context,question:'Which integration needs the most attention?'}};
        case 'hydra_intel_brief_v30':return {data:p?.p_employer?[employerBrief]:[{employer:'DoorDash'}]};
        case 'atlas_h1b_summary':return {data:[]};
        default:return {data:null};
      }
    });
    const page=await tenant.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror',error=>errors.push(error.message));
    const tab=value=>page.locator('.job-tabs [data-tab="'+value+'"]').click();
    const nav=view=>openView(page,view);
    const drawer=page.locator('#main dialog.jb[open]');
    const brief=page.locator(hissy?'.h-reader':'#main dialog.jb[open] details[data-role-state=ready]');
    async function inspect(source){
      const root=source==='live'?'#live-careers':'#job-feed';
      const titleButton=hissy||source==='feed'||source==='saved';
      await page.locator(root+(titleButton?' .atlas-title':' details:is([data-posting],[data-match-url])>summary')).first().click();
      await page.locator('#main details[data-role-state=ready]').waitFor({state:'attached'});
      await brief.getByText(context,{exact:false}).first().waitFor();
      assert.equal(await drawer.count(),hissy?0:1);
      assert.equal(await page.locator('#job-feed .z-beta').count(),0);
      assert.deepEqual(calls.filter(call=>call.name.startsWith('z11_')),[]);
      assert.ok(await page.locator('.sj-chat').isVisible());
      const overview=calls.filter(call=>call.name==='z12_job').at(-1);
      assert.deepEqual(overview?.p,{p_action:'overview',p_url:url,p_listing_id:row.id});
      assert.equal(calls.findLast(call=>call.name==='explore_job_detail')?.p.listing_id,row.id);
      const fit=await brief.locator('.role-fit').innerText();
      assert.match(fit,/Stretch opportunity/i);
      assert.match(fit,/5\+ years of relevant experience, including 2\+ years/);
      assert.match(fit,/SQL/);
      assert.match(fit,/Python/);
      const tags=await brief.locator(hissy?'[data-h-skills]':'.job-insight').first().innerText();
      for(const skill of skills)assert.ok(tags.includes(skill),tags);
      const contacts=brief.locator('.role-contact');
      assert.match(await contacts.innerText(),/Who could I speak to/);
      assert.match(await contacts.innerText(),/Sample Peer/);
      assert.match(await contacts.innerText(),/School in common/);
      assert.equal(await contacts.locator('a').first().getAttribute('href'),'https://www.linkedin.com/in/sample-peer');
      assert.equal(page.url(),sharedURL);
      const share=await checkActions(page.locator(hissy?'.h-reader .h-actions':'dialog.jb[open] .jb-buttons'));
      await page.evaluate(()=>{window.copiedJob=null});
      await share.click();
      await page.waitForFunction(()=>!!window.copiedJob);
      const copied=await page.evaluate(()=>window.copiedJob);
      assert.equal(copied,sharedURL,source+' should share just the public job identity');
      if(source==='feed')await checkRecipient(copied,theme,viewport);
      if(!hissy){
        assert.equal(await drawer.locator('[data-jb=sources]').getAttribute('aria-pressed'),'true');
        assert.equal(await brief.locator('.role-fit').isVisible(),true);
        assert.equal(await contacts.isVisible(),true);
        assert.equal(await drawer.locator('.jb-buttons a').getAttribute('href'),url);
        const reads=()=>calls.filter(call=>['z12_job','explore_job_detail'].includes(call.name)).length;
        const count=reads();
        await drawer.locator('[data-jb=overview]').click();
        assert.equal(await drawer.locator('.jb-summary').innerText(),'Build integrations for growth marketing.');
        const synopsis=await drawer.locator('.jb-skills').innerText();
        for(const skill of skills)assert.ok(synopsis.includes(skill),synopsis);
        await drawer.locator('[data-jb=sources]').click();
        await brief.getByText(context,{exact:false}).first().waitFor();
        assert.equal(reads(),count,'Switching sections must reuse the verified listing');
        assert.ok(await drawer.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Drawer overflows at '+viewport.width);
      }
      baseline??=fit;
      assert.equal(fit,baseline);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),source+' overflows the viewport');
      console.log(theme,viewport.width,source,'passed');
    }
    async function close(escape=false){
      if(await drawer.isVisible()){
        if(escape)await page.keyboard.press('Escape');
        else await drawer.locator('[data-jb=close]').click();
        await drawer.waitFor({state:'detached'});
        if(escape)assert.ok(await page.locator('#job-feed .atlas-title:focus').count());
      }
      const back=page.locator('.h-reader [data-hs=back]').first();
      if(await back.isVisible())await back.click();
      assert.equal(page.url(),accountURL);
    }
    try{
      await page.goto(accountURL);
      await tab('live');
      await page.locator('[data-action=refresh-careers]').click();
      await inspect('live');
      await brief.locator('[data-action=career-task]').click();
      const form=page.locator('#leadTaskForm');
      assert.ok(await form.locator('[name=saveWithTask]').isChecked());
      await form.locator('input[name=title]').fill('Prepare an integration example');
      await form.locator('button[type=submit]').click();
      await form.waitFor({state:'hidden'});
      if(!hissy)await close();
      await nav('jobs');
      await close();
      for(const source of ['feed','saved']){
        await tab(source);
        await inspect(source);
        await close(source==='feed');
      }
      await nav('radar');
      await page.locator('[data-action=radar-company][data-company=DoorDash]').first().click();
      await page.locator('#sj-company-actions [data-action=question-task]').click();
      assert.match(await form.locator('input[name=title]').inputValue(),/How did the project change/);
      await page.locator('#modal [data-action=close]').first().click();
      await page.locator('#sj-company-actions [data-action=radar-jobs][data-company=DoorDash]').click();
      await inspect('company');
      assert.equal(calls.findLast(call=>call.name==='explore_jobs')?.p.company,'DoorDash');
      await brief.locator('.role-contact [data-action=question-task]').first().click();
      assert.match(await form.locator('input[name=title]').inputValue(),/Ask .*DoorDash/);
      await form.locator('button[type=submit]').click();
      await form.waitFor({state:'hidden'});
      if(!hissy)await close();
      await nav('jobs');
      await close();
      await tab('feed');
      await inspect('return');
      await brief.locator('[data-action=role-alternatives]').click();
      // The previous list is still attached while the new search is opening.
      await brief.waitFor({state:'detached'});
      await page.waitForFunction(()=>document.querySelector('#job-feed [name=keywords]')?.value==='marketing');
      await page.locator('#job-feed details[data-posting]').first().waitFor({state:'attached'});
      const search=calls.findLast(call=>call.name==='explore_jobs')?.p;
      assert.equal(search.keywords,'marketing');
      assert.equal(search.company,'');
      await nav('tasks');
      await page.locator('#main[data-section=tasks]').waitFor();
      assert.ok(await page.locator('.sj-chat').isVisible());
      assert.match(await page.locator('#todo').innerText(),/Ask Sample Peer/);
      assert.equal(await page.locator('[data-action=open-saved]').first().getAttribute('data-id'),'posting:'+url);
      const analyses=calls.filter(call=>call.name==='z12_job');
      assert.ok(analyses.length>=4);
      assert.ok(analyses.every(call=>call.p.p_action==='overview'));
      await nav('home');
      const labour=page.locator('.mr-lines a.mr-source[href="'+article.url+'"]');
      await labour.waitFor({state:'attached'});
      assert.equal(await labour.getAttribute('rel'),'noopener noreferrer');
      assert.match(await page.locator('.mr-lines > li:first-child strong').textContent(),/DoorDash/);
      assert.equal(await page.locator('.mr-studio').count(),hissy?1:0);
      if(!hissy)await page.locator('.mr-more').click();
      else await page.locator('[data-news=all]').click();
      assert.equal(await labour.isVisible(),true);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      console.log(theme,viewport.width,'alternative search and linked task passed');
    }catch(error){
      console.error((await page.locator('body').innerText()).slice(0,1900),errors,calls.slice(-6));
      throw error;
    }finally{await tenant.close()}
  }
}finally{await browser.close()}
