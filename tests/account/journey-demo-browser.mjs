// Run against isolated static assets only. Every external request is blocked.
import {openView} from './workspace-nav.mjs';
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
  let storyReads=0,released=false;
  await context.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.href==='https://workspace.test/rest/v1/rpc/hissy_story'){
      const payload=r.request().postDataJSON();
      assert.deepEqual(Object.keys(payload).sort(),['p_digest','p_url']);
      assert.match(payload.p_digest,/^[a-f0-9]{64}$/);
      assert.equal(payload.p_url,'https://jobs.lever.co/example/start');
      storyReads++;
      return r.fulfill({json:!released?{state:'pending'}:
        {state:'ready',version:13,context:'Published vacancy context',strategy:'Bring an example of a pricing test.',question:'How do you check conversion rates?'}});
    }
    if(u.href==='https://workspace.test/rest/v1/rpc/hissy_radar_totals'){
      const {p_employer:employer}=r.request().postDataJSON();
      assert.deepEqual(r.request().postDataJSON(),{p_employer:employer});
      assert.equal(r.request().headers().authorization,undefined);
      const ago=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
      return r.fulfill({json:{employer,days:[[ago(8),25],[ago(1),37]],calculated:ago(1),
        quarters:[[2025,4,10],[2026,1,18],[2026,2,24],[2026,3,39]],
        h1b:[{fy:2025,employer,approvals:12,new_employment:4}]}});
    }
    if(u.href==='https://workspace.test/rest/v1/rpc/hissy_company_reports'){
      assert.equal(r.request().method(),'POST');
      const {p_employer:employer}=r.request().postDataJSON();
      if(employer===null)return r.fulfill({json:[
        {employer:'SpaceX',report:true,outlook:true},{employer:'Figma',report:true,outlook:false,featured:true},
        {employer:'Disney',report:false,outlook:true},{employer:'Anduril Industries',report:true,outlook:false}
      ]});
      if(employer==='Test employer')return r.fulfill({json:[]});
      assert.ok(['SpaceX','Figma','Disney','Anduril Industries'].includes(employer));
      const hiring_at=new Date(Date.now()-60000).toISOString();
      const forecast={as_of:hiring_at,year:2027,probabilities:[0.25,0.5,0.8,0.6]};
      const report={employer,hiring_at,openings:2,departments:{engineering:2},
        edition:{employer,as_of:hiring_at,lead:employer+' update',reading:'Hiring mix',work:'Work',
          question:'What does the team need?',hypotheses:[],chart:null,
          facts:[{date:hiring_at.slice(0,10),title:'Release',fact:'New project',url:'https://example.org/report'}]}};
      return r.fulfill({json:[{employer,report:employer==='Disney'?null:report,forecast:['SpaceX','Disney'].includes(employer)?forecast:null}]});
    }
    if(u.href==='https://workspace.test/rest/v1/rpc/hissy_job'){
      assert.equal(r.request().method(),'POST');
      const {p_url:url}=r.request().postDataJSON();
      if(url.endsWith('/expired'))return r.fulfill({json:null});
      assert.equal(url,'https://jobs.lever.co/example/start');
      return r.fulfill({json:{url,title:'Analyst',employer:'Test employer',location:'Irvine',
        discovered:'2026-12-30',observed:'2026-12-31',description:'About the role\nAnalyse campaigns.\nResponsibilities\nMeasure acquisition costs.\nQualifications:\n• SQL experience\n• 2 years of marketing experience.\nSalary: $70,000 to $90,000 per year\nBenefits:\nAnnual leave.'}});
    }
    if(u.href==='https://workspace.test/rest/v1/rpc/hissy_openings'&&r.request().method()==='POST'){
      const {company,keywords,page_number}=r.request().postDataJSON();
      const one=company||keywords;
      const job={title:'Analyst',employer:'Test employer',location:'Irvine',url:'https://jobs.lever.co/example/start',discovered:'2026-12-30'};
      return r.fulfill({json:{total:one?1:21,updated:'2026-12-30',employers:[['Test employer',one?1:21]],
        days:[['2026-12-30',1]],rows:Array(one||page_number>1?1:20).fill(job)}});
    }
    if(u.origin!=='https://workspace.test'||r.request().method()!=='GET')return r.abort();
    if(u.pathname==='/account/config.mjs')return r.fulfill({contentType:'text/javascript',
      body:"export const projectUrl='https://workspace.test';export const publicKey='sb_publishable_fixture';"});
    if(u.pathname==='/account/supabase.js')return r.fulfill({contentType:'text/javascript',
      body:"window.supabase={createClient:()=>({auth:{onAuthStateChange(cb){queueMicrotask(()=>cb('INITIAL_SESSION',null))}}})}"});
    const path=resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
    if(!path.startsWith(root))return r.abort();
    const contentType={'.mjs':'application/javascript','.js':'application/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'}[extname(path)];
    try{await r.fulfill({body:await readFile(path),contentType})}
    catch{await r.fulfill({status:404,body:''})}
  });
  await context.addInitScript(t=>localStorage.setItem('hydrastack.appearance.v1',t),theme);
  await context.addInitScript(()=>{
    window.guidePops=0;
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.buffer?.duration>.23&&this.buffer.duration<.25)window.guidePops++;
      return start.apply(this,args);
    };
  });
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
  async function checkBanner(banner){
    const line=banner.locator('form + .h-career-line');
    assert.equal(await line.innerText(),'Alternative data isn’t just for Wall Street.\nPut it to work for your career.');
    const image=banner.getByRole('img',{name:'Hissy Here. Let me help you land that job.',exact:true});
    await image.waitFor();
    await image.evaluate(img=>img.decode());
    const [box,search,message,art]=await Promise.all([banner,banner.locator('form'),line,image].map(el=>el.boundingBox()));
    assert.ok(message.y>=search.y+search.height);
    assert.ok(message.x+message.width<=art.x+1 || message.y+message.height<=art.y+1);
    assert.ok(art.y>=box.y-1 && art.y+art.height<=box.y+box.height+1);
  }
  const click=selector=>p.locator(selector).first().click();
  const openGuide=async()=>{
    await p.waitForSelector('.sj-launcher:visible, .sj-chat:visible');
    if(await p.locator('.sj-launcher').isVisible())await click('.sj-launcher');
    await p.waitForSelector('.sj-chat:visible');
  };
  const nav=where=>openView(p,where);
  await p.goto('https://workspace.test/');
  async function checkGuideLayout(){
    const tiles=await p.locator('.sj-choices:visible button').evaluateAll(buttons=>
      buttons.map(b=>[b.offsetLeft,b.offsetTop]));
    const columns=p.viewportSize().width>=1250?2:4;
    assert.equal(tiles.length,4);
    assert.equal(new Set(tiles.map(([x])=>x)).size,columns);
    assert.equal(new Set(tiles.map(([,y])=>y)).size,4/columns);
  }
  const checkBrand=async hissy=>{
    const mast=p.locator('hs-guest .mast');
    await mast.waitFor();
    await checkGuideLayout();
    const choices=p.locator('.sj-choices:visible');
    assert.equal(await choices.locator('img:visible').count(),hissy?4:0);
    assert.equal(await choices.locator('svg:visible').count(),hissy?0:4);
    assert.equal(await mast.locator('.brand img').getAttribute('src'),hissy?'/hissy/logo.svg':'/logo.svg');
    assert.equal(await mast.evaluate(el=>getComputedStyle(el).backgroundColor),hissy?'rgb(255, 255, 255)':'rgb(52, 57, 67)');
  };
  await checkBrand(theme==='hissy');
  if(theme==='hissy'){
    const guest=p.locator('hs-guest');
    await guest.waitFor({state:'visible'});
    await check('guest-home');
    assert.match(await guest.locator('main').innerText(),/who’s hiring, why they’re hiring and how to get hired/);
    await checkBanner(guest.locator('.welcome'));
    assert.equal(await guest.getByRole('link',{name:'Sign in'}).getAttribute('href'),'/account/');
    await guest.locator('.mr-home .mr-lines').waitFor();
    await guest.locator('#latest a').first().waitFor();
    await guest.getByRole('heading',{name:'Career tools'}).waitFor();
    await check('guest-dashboard');
    await click('hs-guest [data-menu=jobs]');
    assert.deepEqual((await guest.locator('#hs-jobs-links a').allTextContents()).map(t=>t.trim()),['Explore Jobs','Company Insights','Hiring Radar']);
    await click('hs-guest nav a[href="#insights"]');
    await guest.getByText('Hiring across the company',{exact:true}).waitFor();
    const directory=guest.locator('hydra-intel-directory');
    const companies=directory.locator('select');
    assert.equal(await companies.inputValue(),'SpaceX');
    assert.equal(await companies.locator('option:not([value=""])').count(),4);
    await directory.getByText('SpaceX update').waitFor();
    assert.equal(await directory.locator('.odds-grid b').count(),4);
    await check('guest-company');
    assert.equal(await companies.locator('optgroup').count(),4);
    assert.match(await companies.locator('optgroup').first().getAttribute('label'),/Quarterly forecast/);
    assert.doesNotMatch(await companies.textContent(),/Register|Account required/);
    await companies.selectOption('Anduril Industries');
    await directory.getByText('Anduril Industries update').waitFor();
    assert.equal(await directory.locator('.odds').count(),0);
    assert.equal(await directory.getByRole('link',{name:'Create account'}).count(),0);
    await check('guest-brief');
    await companies.selectOption('Disney');
    await directory.getByText(/Disney · Hiring wave probability/).waitFor();
    assert.equal(await directory.locator('.lead').count(),0);
    await companies.selectOption('Figma');
    await directory.getByText('Figma update').waitFor();
    assert.equal(await directory.locator('.odds').count(),0);
    await companies.selectOption('SpaceX');
    await directory.getByText('SpaceX update').waitFor();
    await guest.getByRole('button',{name:'Explore jobs'}).click();
    await guest.locator('.jobs article').first().waitFor();
    assert.equal(await guest.locator('.jobs article').count(),20);
    assert.doesNotMatch(await guest.locator('main').innerText(),/Alex Rivera|Sample data|Archived matches/);
    await click('hs-guest [data-page="1"]');
    await guest.getByText('Page 2 of 2').waitFor();
    await click('hs-guest .jobs h3 a');
    await guest.getByRole('heading',{name:'Analyst',exact:true}).waitFor();
    assert.match(p.url(),/#jobs\/job\//);
    await p.goBack();
    await guest.getByText('Page 2 of 2').waitFor();
    await click('hs-guest nav a[href="#home"]');
    await guest.locator('#hero input').fill('Analyst');
    await click('hs-guest #hero button');
    await guest.getByText('1 job · 1 employer').waitFor();
    await click('hs-guest [type=reset]');
    await click('hs-guest [data-menu=jobs]');
    await check('guest-jobs-menu');
    await click('hs-guest nav a[href="#radar"]');
    const radar=guest.locator('hs-market.mr-radar');
    await radar.locator('.mr-odds').waitFor();
    assert.equal(await radar.locator('select').count(),1);
    assert.equal(await radar.locator('.mr-bars').count(),4);
    assert.equal(await radar.locator('.mr-odds strong').count(),4);
    await check('guest-radar');
    await radar.locator('[data-private=follow]').click();
    await guest.locator('dialog[open] button').click();
    await radar.locator('select').selectOption('Figma');
    await radar.getByText('Figma · Hiring activity').waitFor();
    assert.equal(await radar.locator('.mr-odds').count(),0);
    await radar.locator('[data-action=radar-company]').click();
    await directory.getByText('Figma update').waitFor();
    await click('hs-guest [data-menu=jobs]');
    await click('hs-guest nav a[href="#radar"]');
    await radar.getByText('Figma · Hiring activity').waitFor();
    await click('hs-guest [data-regional]');
    await guest.locator('.rank').first().waitFor();
    await guest.locator('#range').selectOption('14');
    assert.equal(await guest.locator('.days div').count(),14);
    await check('guest-openings');
    await click('hs-guest .rank');
    await guest.getByText('1 job · 1 employer').waitFor();
    const viewJob=guest.getByRole('link',{name:/View job · Analyst/});
    assert.equal(await viewJob.getAttribute('target'),null);
    await p.clock.install();
    await viewJob.click();
    await guest.getByRole('heading',{name:'Analyst',exact:true}).waitFor();
    assert.match(p.url(),/^https:\/\/workspace\.test\/#radar\/job\//);
    assert.equal(context.pages().length,1);
    await guest.getByAltText('Hold on, I’m doing my homework.').waitFor();
    const pending=guest.locator('.hs-construction');
    await pending.getByRole('heading',{name:'<Z2.0 Analysis Ongoing>',exact:true}).waitFor();
    assert.doesNotMatch(await pending.innerText(),/Analyse campaigns|Measure acquisition costs|Role overview/);
    assert.ok(await pending.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await guest.locator('.hs-facts').getByText(/70,000/).waitFor();
    await guest.locator('.hs-duties').getByText('Measure acquisition costs.').waitFor();
    for (const selector of ['.hs-facts','.hs-duties']) {
      const art=await guest.locator(selector).evaluate(el=>getComputedStyle(el,'::before').backgroundImage);
      assert.equal(art.includes('/hissy/role-'),theme==='hissy');
    }
    await check('guest-pending');
    await guest.locator('summary').filter({hasText:'Experience and qualifications'}).click();
    await guest.locator('details[open]').getByText('SQL experience',{exact:true}).waitFor();
    await guest.locator('summary').filter({hasText:'Read full job description'}).click();
    await guest.getByText('Annual leave.',{exact:true}).waitFor();
    const apply=guest.getByRole('link',{name:/Apply on employer site/});
    assert.equal(await apply.getAttribute('href'),'https://jobs.lever.co/example/start');
    assert.equal(await apply.getAttribute('target'),'_blank');
    const beforeRelease=storyReads;
    released=true;
    await p.clock.fastForward(61000);
    await guest.getByText('Published vacancy context').waitFor();
    assert.equal(await pending.count(),0);
    await guest.getByText('Bring an example of a pricing test.').waitFor();
    await guest.getByText('How do you check conversion rates?').waitFor();
    assert.equal(await guest.locator('details[open]').count(),2);
    await p.clock.fastForward(62000);
    assert.equal(storyReads,beforeRelease+1);
    await check('guest-role');
    await p.reload();
    await guest.getByRole('heading',{name:'Analyst',exact:true}).waitFor();
    await guest.getByRole('link',{name:/Back to Hiring Radar/}).click();
    await guest.getByText('1 job · 1 employer').waitFor();
    assert.equal(await guest.locator('#range').inputValue(),'14');
    assert.equal(await guest.locator('select[name=company]').inputValue(),'Test employer');
    await click('hs-guest nav a[href="#home"]');
    await guest.locator('#hero').waitFor();
    await guest.locator('.mr-source[data-topic="jobs"]').first().waitFor({state:'attached'});
    assert.match(await guest.locator('.mr-source[data-topic="jobs"]').first().getAttribute('href'),/^#home\/job\//);
    await click('hs-guest #latest a');
    await guest.getByRole('heading',{name:'Analyst',exact:true}).waitFor();
    await guest.getByRole('link',{name:'‹ Back to Home'}).click();
    await guest.locator('#hero').waitFor();
    await p.goto('https://workspace.test/#radar/job/'+encodeURIComponent('https://jobs.lever.co/example/expired'));
    await guest.getByText(/This listing is no longer available/).waitFor();
    assert.equal(await guest.locator('.role-page').count(),0);
    await click('hs-guest nav a[href="#home"]');
    await guest.locator('#hero').waitFor();
    await click('hs-guest nav a[href="#events"]');
    await guest.getByRole('heading',{name:'Events',exact:true}).waitFor();
    await guest.locator('.guest-events article').first().waitFor();
    await check('guest-events');
    await click('hs-guest [data-menu=tasks]');
    await check('guest-tasks-menu');
    await p.keyboard.press('Escape');
    assert.equal(await guest.locator('[data-menu=tasks]').getAttribute('aria-expanded'),'false');
    await click('hs-guest [data-menu=tasks]');
    await click('hs-guest nav [data-private=progress]');
    await guest.getByRole('dialog',{name:'Progress'}).waitFor();
    await p.keyboard.press('Escape');
    await click('hs-guest nav a[href="#home"]');
    await click('hs-guest [data-private="profile"]');
    await guest.getByRole('dialog',{name:'My profile'}).waitFor();
    await p.keyboard.press('Escape');
    await click('hs-guest hs-theme .toggle');
    await click('hs-guest hs-theme [data-id=standard]');
    await p.waitForSelector('#how-it-works');
    await checkBrand(false);
    await click('hs-guest hs-theme .toggle');
    await click('hs-guest hs-theme [data-id=hissy]');
    await guest.locator('.welcome').waitFor();
    await checkBrand(true);
    await p.reload();
    await guest.waitFor({state:'visible'});
  }else{
    await p.waitForSelector('#how-it-works');
    assert.doesNotMatch(await p.locator('body').innerText(),/\bAlex\b/i);
    const guest=p.locator('hs-guest');
    const top=guest.locator('nav.top');
    await top.waitFor();
    assert.equal(await p.locator('header.wrap').isVisible(),false);
    assert.equal(await p.locator('main:visible').count(),1);
    assert.equal(await guest.locator('hs-theme .toggle').getAttribute('aria-label'),'Choose theme, Standard Theme');
    assert.deepEqual(await top.locator(':scope > a,:scope > button,:scope > .hs-group > button').allTextContents(),['Home','Jobs','Network','Events','Tasks']);
    await check('public-home');
    await top.locator('[data-menu=jobs]').click();
    await check('public-menu');
    await top.locator('[href="#jobs"]').click();
    await guest.locator('.jobs h3 a').first().waitFor();
    await top.locator('[data-menu=jobs]').click();
    await top.locator('[href="#insights"]').click();
    await guest.locator('hydra-intel-directory select').waitFor();
    await guest.locator('hydra-intel-directory .odds-grid').waitFor();
    await check('public-insights');
    await top.locator('[data-menu=jobs]').click();
    await top.locator('[href="#radar"]').click();
    await guest.locator('.mr-odds').waitFor();
    await top.locator('[href="#events"]').click();
    await guest.getByRole('heading',{name:'Events',exact:true}).waitFor();
    await top.locator('[data-private=network]').click();
    await guest.getByRole('dialog',{name:'Network'}).waitFor();
    await p.keyboard.press('Escape');
    await top.locator('[data-menu=tasks]').click();
    await top.locator('[data-private=progress]').click();
    await guest.getByRole('dialog',{name:'Progress'}).waitFor();
    await p.keyboard.press('Escape');
    await top.locator('[href="#home"]').click();
    await p.waitForSelector('#how-it-works');
    assert.equal(await p.locator('main:visible').count(),1);
    await p.reload();
    await top.waitFor();
    await p.waitForSelector('#how-it-works');
  }
  await check('landing');
  // Guest navigation, reload and sound preferences work without an account.
  const pops=()=>p.evaluate(()=>window.guidePops);
  const guide=p.locator('hs-start');
  await guide.locator('.sj-chat').waitFor();
  await click('.sj-groups [data-group="1"]');
  await checkGuideLayout();
  await click('.sj-choices [data-intent=graduate]');
  await p.waitForURL('**/#jobs');
  await p.locator('hs-guest #guide-tip').waitFor();
  if(width===1280){
    for(const desktop of [1250,1600,2048]){
      await p.setViewportSize({width:desktop,height:900});
      const guideBox=await guide.boundingBox();
      const results=await p.locator('hs-guest main').boundingBox();
      assert.equal(desktop-guideBox.x-guideBox.width,16);
      assert.ok(results.x+results.width+19<=guideBox.x);
      if(desktop===2048)assert.equal(results.x*2+results.width,desktop);
    }
    await p.setViewportSize({width,height:840});
  }
  assert.equal(await p.locator('hs-guest [name=keywords]').inputValue(),'graduate');
  assert.ok(await guide.locator('[data-intent=graduate][aria-current]').isVisible());
  assert.equal(await pops(),0,'no replay across reloads or routes');
  await click('.sj-minimise');
  await p.reload();
  await guide.locator('.sj-launcher').waitFor();
  await click('.sj-launcher');
  await p.waitForFunction(()=>window.guidePops===1);
  await click('.sj-sound');
  await click('.sj-minimise');
  await click('.sj-launcher');
  assert.equal(await pops(),1);
  assert.equal(await guide.locator('.sj-sound').getAttribute('aria-pressed'),'false');
  await click('.sj-sound');
  await p.waitForFunction(()=>window.guidePops===2);
  await click('hs-guest nav a[href="#home"]');
  await p.waitForURL('**/#home');
  assert.equal(await pops(),2);
  await guide.locator('.sj-chat').waitFor();
  await click(theme==='hissy'?'hs-guest a[href="/account/?view=signup"]':'.cover a[href="/account/?view=signup"]');
  await p.waitForSelector('#credentials input[name=email]');
  assert.equal(await p.locator('#credentials input[name=password]').getAttribute('autocomplete'),'new-password');
  assert.equal(await p.locator('#account-panel a[href*="/demo/"]').count(),0);
  assert.doesNotMatch(await p.locator('#account-panel').innerText(),/sample job walkthrough|Alex Rivera/i);
  await check('signup');
  await p.goto('https://workspace.test/');
  if(theme==='hissy'){
    await click('hs-guest a[href="/demo/"]');
  }else{
  await click('[href="#how-it-works"]');
  await p.waitForURL('**/#how-it-works');
  await click('.faq-list summary');
  await click('.faq-list a[href="/demo/"]');
  }
  await p.waitForSelector('.route-index');
  assert.equal(await p.locator('[data-action="choose"]').count(),2);
  await p.goto('https://workspace.test/demo/?guide=alex');
  await p.waitForSelector('.route-index');
  assert.doesNotMatch(await p.locator('body').innerText(),/\bAlex\b/i);
  assert.deepEqual(await p.locator('[data-action="choose"]').evaluateAll(buttons=>buttons.map(b=>b.dataset.id)),['maya','jordan']);
  await check('picker');
  const automatic=theme==='hissy'&&width===1280;
  if(automatic)await p.emulateMedia({reducedMotion:'no-preference'});
  await click('[data-action="choose"][data-id="maya"]');
  await p.mouse.move(1,1);
  await p.waitForSelector('.mr-home .mr-lines > li:visible');
  await p.evaluate(()=>document.fonts.ready);
  await check('home');
  if(theme==='hissy')await checkBanner(p.locator('.h-welcome'));
  const edges=await p.locator('.h-launch:visible,hs-market.mr-home,.fy').evaluateAll(nodes=>
    nodes.map(n=>{const b=n.getBoundingClientRect();return [Math.round(b.left),Math.round(b.right)]}));
  assert.equal(edges.length,theme==='hissy'?3:2);
  for(const pair of edges)assert.deepEqual(pair,edges[0]);
  const rows=p.locator('.mr-lines > li'),visible=p.locator('.mr-lines > li:visible');
  const total=await rows.count(),number=p.locator('.mr-counter');
  const playing=()=>p.locator('.mr-home').evaluate(el=>el.classList.contains('mr-playing'));
  const headlines=()=>p.locator('.mr-lines strong').allTextContents();
  const original=await headlines();
  const topics=()=>rows.evaluateAll(items=>items.map(row=>{
    const tag=row.querySelector(':scope > .mr-topic');
    const source=row.querySelector('a.mr-source')?.dataset.topic;
    return [tag?.textContent,tag?.querySelector('svg[aria-hidden=true] path')?.getAttribute('d'),source];
  }));
  const labels=await topics();
  assert.equal(labels[0][0],'Openings');
  for(const [label,icon,source] of labels){
    assert.ok(label&&icon);
    if(source)assert.equal(label,source==='survey'?'Sentiment':'Labour market');
  }
  const checkLabels=async()=>{
    assert.equal(await p.locator('.mr-home .mr-topic').count(),total);
    assert.deepEqual(await topics(),labels);
    assert.equal(await p.locator('.mr-topic:visible').count(),await visible.count());
  };
  await checkLabels();
  const switchTo=async id=>{
    await p.locator('hs-theme:visible .toggle').first().click();
    await p.locator('hs-theme:visible [data-id='+id+']:visible').first().click();
  };
  const standard=async()=>{
    assert.equal(await p.locator('.mr-home .mr-player,.mr-home .mr-studio,.mr-home [data-news]').count(),0);
    await checkLabels();
    assert.equal(await visible.count(),3);
    assert.equal(await playing(),false);
    assert.deepEqual(await headlines(),original);
    assert.equal(await p.locator('.mr-home').evaluate(el=>el.getAnimations({subtree:true}).length),0);
  };
  assert.ok(total>=8);
  const first=await rows.first().innerText();
  if(theme==='standard'){
    await standard();
    await switchTo('hissy');
    await p.waitForSelector('.mr-anchor');
    assert.deepEqual(await headlines(),original);
    await checkLabels();
    await switchTo('standard');
    await standard();
  }else{
    assert.equal(await p.locator('.mr-anchor').count(),1);
    assert.equal(await visible.count(),width<=760?1:3);
    assert.equal(await rows.evaluateAll(items=>items.every(row=>row.inert===(row.getAttribute('aria-hidden')==='true'))),true);
    if(automatic)await p.waitForSelector('.mr-playing');
    assert.equal(await playing(),automatic);
    if(automatic){
      await p.waitForFunction(()=>document.querySelector('.mr-counter')?.textContent.startsWith('2 /'),null,{timeout:11500});
      assert.notEqual(await rows.first().innerText(),first);
      assert.deepEqual((await topics())[0],labels[1]);
      assert.equal(await p.locator('.sj-chat').isVisible(),true);
      await p.locator('.mr-lines').hover();
      assert.equal(await playing(),false);
      await p.mouse.move(1,1);
      await p.waitForSelector('.mr-playing');
      await click('[data-news=rotate]');
      assert.equal(await playing(),false);
      await click('[data-news=previous]');
    }
    assert.equal(await number.textContent(),'1 / '+total);
    await click('[data-news=previous]');
    assert.equal(await number.textContent(),total+' / '+total);
    assert.deepEqual((await topics())[0],labels.at(-1));
    assert.ok((await p.locator('.mr-announce').textContent()).includes(labels.at(-1)[0]));
    await click('[data-news=next]');
    assert.equal(await rows.first().innerText(),first);
    await switchTo('standard');
    await standard();
    await switchTo('hissy');
    await p.waitForSelector('.mr-anchor');
  }
  const all=theme==='hissy'?'[data-news=all]':'.mr-more';
  await click(all);
  assert.equal(await visible.count(),total);
  await checkLabels();
  assert.equal(await playing(),false);
  await check('all');
  await click(all);
  assert.equal(await visible.count(),theme==='hissy'&&width<=760?1:3);
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  assert.equal(await p.locator('[data-intent]').count(),8);
  await openGuide();
  await click('[data-intent="practice"]');
  await click('#leadTaskForm button[type=submit]');
  await p.waitForSelector('[data-section="tasks"]');
  assert.match(await p.locator('#main').innerText(),/Build a project using Python/);
  await check('tasks');
  {
    assert.equal(await p.locator('.motion-deck').isVisible(),false);
    await click('.h-nav [data-menu=jobs]');
    const links=p.locator('.h-nav #hs-jobs-links button');
    assert.deepEqual((await links.allTextContents()).map(t=>t.trim()),['Explore Jobs','Company Insights','Hiring Radar']);
    await check('jobs-menu');
    await click('.h-nav [data-action=atlas]');
    await p.waitForSelector('#regional-research');
    assert.equal(await p.locator('.h-nav [data-action=atlas]').getAttribute('aria-current'),'page');
  }
  await nav('radar');
  await p.waitForSelector('.mr-radar select');
  assert.equal(await p.locator('.mr-radar select').count(),1);
  await check('radar');
  await click('.mr-radar [data-action="save"]');
  await p.waitForSelector('.mr-radar [data-action="save"][aria-pressed=true]');
  await click('.mr-radar [data-action="save"][aria-pressed=true]');
  await p.waitForSelector('#leadRemovalDescription');
  await click('#modal [data-action=close]');
  assert.equal(await p.locator('.mr-radar [aria-pressed=true]').count(),1);
  await nav('home');
  await openGuide();
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.sj-chat').isVisible(),true);
  await click('.sj-minimise');
  await nav('events');
  await p.waitForSelector('.sj-launcher:visible');
  await nav('home');
  await p.waitForSelector('.sj-launcher:visible');
  await openGuide();
  await check('start');
  await click('[data-intent="practice"]');
  await p.waitForSelector('#leadTaskForm');
  await click('#modal [data-action=close]');
  await openGuide();
  await click('.sj-groups [data-group="1"]');
  await click('[data-intent="graduate"]');
  await p.waitForSelector('.sj-goal');
  assert.equal(await p.locator('.sj-chat [data-intent=graduate][aria-current]').isVisible(),true);
  await click('[data-action=plan-week]');
  assert.match(await p.locator('#leadTaskForm input[name=title]').inputValue(),/Shortlist two roles/);
  await click('#modal [data-action=close]');
  await click('[data-action=dismiss-goal]');
  assert.equal(await p.locator('.sj-goal').count(),0);
  await nav('jobs');
  await p.waitForSelector('[data-action="job"]');
  await check('jobs');
  {
    await nav('events');
    await p.getByRole('heading',{name:'Events',level:1,exact:true}).waitFor();
    await p.waitForSelector('#eventResults');
    await check('events');
    await nav('progress');
    await p.waitForSelector('[data-section="progress"]');
    await check('progress');
    await nav('tasks');
    await p.waitForSelector('[data-section="tasks"]');
  }
  await nav('network');
  await p.waitForSelector('.network-tabs');
  await check('network');
  // Run the signed-in rendering path with local fixtures and no live credentials.
  await p.evaluate(async()=>{
    const {configureMarket,market}=await import('/market-radar.mjs');
    configureMarket({});
    const profile={name:'Student'};
    const opts={customer:profile,state:{profile,leads:{'company:SpaceX':{type:'company'}}},
      directory:[{company:'SpaceX',name:'Private contact'}]};
    document.querySelector('#main').innerHTML=market(opts,'radar');
  });
  const panel=p.locator('#main .mr-radar');
  await panel.locator('.mr-odds').waitFor();
  assert.equal(await panel.locator('select').count(),1);
  assert.equal(await panel.locator('.mr-bars').count(),4);
  assert.equal(await panel.locator('[data-action=save]').getAttribute('aria-pressed'),'true');
  await panel.getByText('1 contact in your directory').waitFor();
  await check('member-radar');
  await panel.locator('select').selectOption('Disney');
  await panel.getByText('Disney · Hiring forecast for 2027').waitFor();
  await panel.getByText('0 contacts in your directory').waitFor();
  assert.equal(await panel.locator('.mr-team').count(),0);
  assert.equal(await panel.locator('[data-action=radar-jobs]').getAttribute('data-company'),'Disney');
  await context.close();
  console.log(theme,width,'demo passed');
 }
}finally{await browser.close()}
