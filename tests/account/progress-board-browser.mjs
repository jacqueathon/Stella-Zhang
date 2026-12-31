// Run from the repository root with the same Playwright variables as synthetic-browser.mjs.
import assert from 'node:assert/strict';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE_URL?pathToFileURL(process.env.PLAYWRIGHT_MODULE_URL).href:'playwright');
const origin='https://progress.test';
const root=resolve(import.meta.dirname,'../../dist');
const entry=`
import {mountCustomer} from '/app.mjs';
document.querySelector('#account-panel').hidden=true;
document.querySelector('#dashboard').hidden=false;
document.querySelector('link[href="/account/account.css"]').disabled=true;
for(const sheet of document.querySelectorAll('[data-dashboard-style]'))sheet.media='all';
const jobs=[
  ['Pacific Life','Business Analyst','Saved','Interested','Compare the requirements with my portfolio.'],
  ['Rivian','Operations Analyst','In progress','Interviewing','Prepare two examples of cost savings.'],
  ['Northstar Studio','Marketing Analyst','Waiting','Applied','Follow up with Maya on Friday.'],
  ['Capital Group','Finance Intern','Completed','Offer',''],
  ['Summit Health','Data Analyst','Saved','Interested',''],
  ['Beacon Labs','Product Analyst','In progress','Applied','Send my dashboard sample.'],
  ['Fender','Marketing Analyst','Waiting','Applied',''],
  ['Harbor Works','Research Analyst','Completed','Withdrawn','']
];
const rows=jobs.map(([employer,title],i)=>({employer,title,url:'https://jobs.lever.co/sample/'+i,location:'Irvine, CA'}));
const saved=Object.fromEntries(rows.map(({employer,title,url},i)=>['posting:'+url,{
  type:'job',stage:jobs[i][2],application:jobs[i][3],notes:jobs[i][4],savedAt:new Date(2026,11,22-i,12).toISOString(),
  posting:{url,title,company:employer}
}]));
rows.push({employer:'Lighthouse',title:'Marketing Analyst',url:'https://jobs.lever.co/sample/8',location:'Irvine, CA'});
const id='account-progress-check', key='hydra-stack-demo-v1:'+id;
if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({profile:{id},leads:saved}));
await mountCustomer('progress-check',{display_name:'Alex Rivera',career_goal:'Business analyst',
  career_focus:'Data & analytics',skills:'SQL, Excel, Tableau'},false,async()=>({data:{rows,employers:[],total:rows.length}}));
`;
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL});
try{
  for(const [width,height] of [[1440,960],[390,844],[320,640],[1024,860]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:width<600,reducedMotion:width===390?'reduce':'no-preference'});
    const page=await context.newPage(), errors=[];
    page.setDefaultTimeout(4500);
    page.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname==='/account/account.mjs')return route.fulfill({body:entry,contentType:'text/javascript'});
      const path=resolve(root,'.'+url.pathname);
      if(!path.startsWith(root+sep))return route.abort();
      try{await route.fulfill({path,...(path.endsWith('.mjs')?{contentType:'text/javascript'}:{})});}
      catch{await route.abort();}
    });
    const capture=async name=>{
      if(!process.env.PROGRESS_CAPTURES)return;
      await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{})));});
      await page.screenshot({path:resolve(process.env.PROGRESS_CAPTURES,name+width+'.png'),animations:'disabled'});
    };
    const nav=view=>page.locator('.deck-stop[data-view="'+view+'"]').click();
    const card=n=>page.locator('[data-saved-id$="/'+n+'"]');
    const focused=locator=>locator.evaluate(el=>document.activeElement===el);
    const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 &&
      [...document.querySelectorAll('#myProgress .pg-item,#myProgress .pg-controls')].every(el=>el.scrollWidth<=el.clientWidth+1)));
    await page.goto(origin+'/account/index.html');
    await page.locator('[data-action=style-skip]').click();
    await nav('progress');
    await card(0).waitFor();
    if(process.env.PROGRESS_CAPTURES)await page.locator('#toast.show').waitFor({state:'hidden'});
    const fill=locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);
    const tile=n=>card(n).locator('.pg-initials');
    const badge=n=>card(n).locator('[data-application]');
    assert.equal(await tile(0).textContent(),'PL');
    assert.equal(await tile(1).textContent(),'R');
    assert.equal(await fill(tile(0)),await fill(tile(4)));
    assert.equal(new Set(await Promise.all([0,1,2,3].map(n=>fill(tile(n))))).size,4);
    assert.equal(new Set(await Promise.all([0,1,2,3].map(n=>fill(badge(n))))).size,4);
    assert.equal(await fill(badge(2)),await fill(badge(5)));
    await capture('progress-');
    await fit();
    assert.equal(await page.locator('[data-sync-panel]').count(),1);
    if(width>=920){
      await page.locator('[data-layout=list]').click();
      await capture('list-');
      await fit();
      await page.locator('[data-layout=board]').click();
    }
    const filter=key=>page.locator('[data-progress-filter='+key+']');
    const filters=page.locator('[data-action=progress-filters]');
    assert.ok(!await filter('stage').isVisible());
    await filters.click();
    await filter('status').selectOption('Applied');
    assert.equal(await page.locator('.pg-item').count(),3);
    await filter('stage').selectOption('Waiting');
    await fit();
    await capture('filters-');
    await filters.click();
    assert.ok(!await filter('stage').isVisible());
    assert.equal(await filters.getAttribute('aria-expanded'),'false');
    assert.equal(await page.locator('.pg-item').count(),2);
    const kept=await page.locator('.pg-item').filter({hasText:'Fender'}).elementHandle();
    await page.locator('#progressSearch').fill('Fender');
    assert.ok(await kept.evaluate(node=>node.isConnected),'search should keep matching cards');
    assert.equal(await page.locator('.pg-item').count(),1);
    await page.locator('#clearProgress').click();
    await page.locator('#progressSearch').fill('no such company');
    await page.getByText('No matching items').waitFor();
    await page.locator('#clearProgress').click();
    await nav('jobs');
    await page.locator('.job-tabs [data-tab=feed]').click();
    const posting=page.locator('[data-action=save-posting][data-id$="/6"]');
    await posting.waitFor();
    await page.locator('#job-feed [name=keywords]').fill('analyst');
    await page.locator('#job-feed [name=keywords]').press('Enter');
    await posting.waitFor();
    await posting.click();
    await card(6).locator('.pg-editor').waitFor();
    await capture('saved-job-');
    await fit();
    assert.ok(await focused(card(6).locator('h3')));
    assert.ok(await card(6).evaluate(el=>el.previousElementSibling.dataset.progressStage==='Waiting'));
    assert.equal(await card(6).locator('[data-stage]').inputValue(),'Waiting');
    const bounds=await card(6).locator('h3').boundingBox();
    assert.ok(bounds.y>=0 && bounds.y+bounds.height<height-75,JSON.stringify(bounds));
    assert.ok(!await page.evaluate(()=>/jobs\.lever|analyst/i.test(JSON.stringify(history.state))));
    await page.goBack();
    await posting.waitFor();
    assert.ok(await focused(posting));
    assert.equal(await page.locator('#job-feed [name=keywords]').inputValue(),'analyst');
    assert.ok(await posting.evaluate(el=>el.getBoundingClientRect().bottom<innerHeight-64));
    await page.goForward();
    await card(6).locator('.pg-editor').waitFor();
    await card(6).locator('[data-stage]').selectOption('Completed');
    await page.locator('[data-progress-stage=Completed] ~ [data-saved-id$="/6"]').waitFor();
    assert.ok(await focused(card(6).locator('[data-stage]')));
    assert.equal(await fill(tile(6)),await fill(tile(3)));
    assert.equal(await fill(badge(6)),await fill(badge(2)));
    await card(0).locator('[data-application]').selectOption('Applied');
    await card(0).locator('.pg-move').waitFor();
    assert.ok(await focused(card(0).locator('[data-application]')));
    assert.equal(await fill(badge(0)),await fill(badge(2)));
    assert.equal(await fill(tile(0)),await fill(tile(4)));
    await card(0).locator('.pg-move').click();
    await page.locator('[data-progress-stage=Waiting] + [data-saved-id$="/0"]').waitFor();
    await page.reload();
    await nav('progress');
    await page.locator('[data-progress-stage=Completed] ~ [data-saved-id$="/6"]').waitFor();
    assert.equal(await card(0).locator('[data-application]').inputValue(),'Applied');
    await nav('jobs');
    await page.locator('.job-tabs [data-tab=feed]').click();
    const fresh=page.locator('[data-action=save-posting][data-id$="/8"]');
    await fresh.click();
    await fresh.filter({hasText:'View saved job'}).waitFor();
    await fresh.click();
    await card(8).locator('.pg-editor').waitFor();
    assert.ok(await focused(card(8).locator('h3')));
    assert.equal(await card(8).locator('[data-stage]').inputValue(),'Saved');
    await card(8).locator('[data-action=lead-notes]').click();
    await page.locator('#leadNotes').fill('Ask about the start date.');
    await page.getByRole('button',{name:'Save note'}).click();
    await card(8).getByText('Ask about the start date.').waitFor();
    await card(8).getByRole('button',{name:'Edit note'}).waitFor();
    await card(8).locator('[data-action=remove-lead]').click();
    await page.locator('[data-action=confirm-remove-lead]').click();
    await card(8).waitFor({state:'detached'});
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'filters, save, application, stage, direct job focus, Back, Forward, reload, removal');
    await context.close();
  }
}finally{await browser.close();}
