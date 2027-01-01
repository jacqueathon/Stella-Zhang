// Run against isolated static assets only. Every external request is blocked.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {resolve,extname,sep} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE_URL?pathToFileURL(process.env.PLAYWRIGHT_MODULE_URL).href:'playwright');
const root=fileURLToPath(new URL('../../dist/',import.meta.url));
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH,headless:true});
try {
 for(const width of [1280,390,320]){
  const page=await browser.newPage({viewport:{width,height:860},serviceWorkers:'block'});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
  const reads=[];
  let released=false;
  await page.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.origin!=='https://workspace.test')return r.abort();
    if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html>
      <html data-hs-theme="hissy"><meta charset="utf-8">
      <link rel="stylesheet" href="/theme.css"><link rel="stylesheet" href="/style.css">
      <link rel="stylesheet" href="/job-journey.css"><link rel="stylesheet" href="/hissy/theme.css">
      <body><main id="main" data-section="jobs"><div id="job-feed"><ul></ul></div></main></body></html>`});
    if(u.pathname==='/account/config.mjs')return r.fulfill({contentType:'text/javascript',
      body:"export const projectUrl='https://workspace.test';export const publicKey='sb_publishable_fixture';"});
    if(u.pathname==='/rest/v1/rpc/hissy_story'){
      reads.push(r.request().postDataJSON());
      return r.fulfill({json:released?{state:'ready',version:13,context:'Story for the analyst.',strategy:'Compare two campaigns.',question:'Who decides the budget?'}:{state:'pending'}});
    }
    if(r.request().method()!=='GET')return r.abort();
    const path=resolve(root,'.'+u.pathname);
    if(!path.startsWith(root))return r.abort();
    try{await r.fulfill({body:await readFile(path),contentType:{'.mjs':'application/javascript','.css':'text/css','.svg':'image/svg+xml'}[extname(path)]})}
    catch{await r.fulfill({status:404,body:''})}
  });
  await page.clock.install();
  await page.goto('https://workspace.test/');
  await page.evaluate(async()=>{
    const {workspace}=await import('/hissy/workspace.mjs');
    const {listing}=await import('/job-feed.mjs');
    const {installDetails}=await import('/job-detail.mjs');
    const {configureRoleJourney}=await import('/job-journey.mjs');
    const profile={name:'Test student',skills:['SQL']};
    configureRoleJourney({profile,resume:()=>'Private test résumé'});
    workspace({icon:()=>'',getState:()=>({profile}),openModal:()=>{}});
    const root=document.querySelector('#job-feed');
    root.querySelector('ul').innerHTML=listing({id:'role',employer:'Test employer',title:'Analyst',location:'Irvine',url:'https://jobs.lever.co/example/start',observed:new Date().toISOString()});
    installDetails(root,async args=>{
      if(args.z12?.p_action==='overview')return {accepting:false};
      if(args.listing_id!=='role')throw Error('Unexpected request');
      return {data:{description:'About the role\nAnalyse campaigns.\nResponsibilities\nMeasure acquisition costs.\nReview campaign budgets.\nReport findings.\nDiscuss results with the team.\nQualifications\n3 years of marketing experience.\nSQL required.\nSalary: $70,000 to $90,000 per year',facts:{skills:['SQL']}},profileSkills:['SQL']};
    });
  });
  await page.locator('details[data-posting]>summary').click();
  const reader=page.locator('.h-reader');
  await reader.getByAltText('Hold on, I’m doing my homework.').waitFor();
  const pending=reader.locator('.hs-construction');
  await pending.getByRole('heading',{name:'<Z2.0 Analysis Ongoing>',exact:true}).waitFor();
  assert.doesNotMatch(await pending.innerText(),/Analyse campaigns|Measure acquisition costs|Role overview/);
  assert.ok(await pending.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await reader.locator('.hs-facts').getByText(/70,000/).waitFor();
  await reader.locator('.hs-duties').getByText(/acquisition/).waitFor();
  await reader.locator('.role-fit').getByText('Stretch opportunity').waitFor();
  const colours = new Set();
  for (const [selector,asset] of [['.hs-facts','certificate'],['.hs-duties','toolbox'],['.role-fit','summit']]) {
    const card = reader.locator(selector);
    const style = await card.evaluate(async el=>{
      const art=getComputedStyle(el,'::before');
      const img=new Image();
      img.src=art.backgroundImage.slice(5,-2);
      await img.decode();
      return {url:img.src, width:parseFloat(art.width), overflow:el.scrollWidth>el.clientWidth,
        colour:getComputedStyle(el).backgroundColor};
    });
    assert.ok(style.url.endsWith('/hissy/role-'+asset+'.svg'));
    assert.ok(style.width>=60 && !style.overflow);
    colours.add(style.colour);
  }
  for (const selector of ['.hs-reading','.h-fit','.h-plan','.h-forecast','.h-skills','.h-next','.h-comic']) {
    colours.add(await reader.locator(selector).evaluate(el=>getComputedStyle(el).backgroundColor));
  }
  assert.equal(colours.size,10);
  const duties=reader.locator('.hs-duties');
  await duties.getByText('Show all responsibilities').click();
  assert.ok(await duties.getByText('Discuss results with the team.').isVisible());
  assert.equal(await reader.locator('.h-story').isVisible(),false);
  if(process.env.JOURNEY_SHOTS)await page.screenshot({path:process.env.JOURNEY_SHOTS+'/member'+width+'pending.png'});
  await reader.locator('[data-hs=prompt]').click();
  released=true;
  await page.clock.fastForward(62000);
  await reader.getByText('Story for the analyst.').waitFor();
  assert.equal(await pending.count(),0);
  assert.ok(await duties.getByText('Discuss results with the team.').isVisible());
  await reader.getByText('Compare two campaigns.').waitFor();
  await reader.getByText('Who decides the budget?').waitFor();
  assert.equal(await reader.locator('[data-hs=prompt]').getAttribute('aria-pressed'),'true');
  assert.match(await reader.locator('[data-h-skills]').innerText(),/SQL/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  assert.deepEqual(Object.keys(reads[0]).sort(),['p_digest','p_url']);
  assert.equal(reads[0].p_url,'https://jobs.lever.co/example/start');
  await page.clock.fastForward(125000);
  assert.equal(reads.length,2);
  await reader.locator('[data-hs=back]').first().click();
  await reader.waitFor({state:'detached'});
  released=false;
  await page.locator('details[data-posting]>summary').click();
  await reader.getByAltText('Hold on, I’m doing my homework.').waitFor();
  await reader.locator('[data-hs=back]').first().click();
  await page.clock.fastForward(125000);
  assert.equal(reads.length,3);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('Member fixture passed',width);
 }
}finally{await browser.close()}
