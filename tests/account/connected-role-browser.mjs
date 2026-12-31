// Run from the repo root with the Playwright settings used for progress-board-browser.mjs.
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
 ['Pacific Life','Credit Risk Analyst','In progress','Interviewing','Bring a clear example of how I used SQL to flag a change in credit risk.'],
 ['Rivian','Operations Analyst','Saved','Interested',''],
 ['Capital Group','Investment Analyst','Waiting','Applied',''],
 ['Fender','Marketing Analyst','Completed','Withdrawn',''],
 ['Pacific Life','Portfolio Analyst','Saved','Interested',''],
 ['Northstar Health','Data Analyst','In progress','Applied',''],
 ['Summit Health','Research Analyst','Waiting','Applied','']
];
const rows=jobs.map(([employer,title],i)=>({employer,title,url:'https://jobs.lever.co/sample/'+i,location:'Irvine, CA'}));
const saved=Object.fromEntries(rows.map(({employer,title,url},i)=>['posting:'+url,{
  type:'job',stage:jobs[i][2],application:jobs[i][3],notes:jobs[i][4],savedAt:new Date(2026,11,22-i,12).toISOString(),
  posting:{url,title,company:employer}
}]));
const tasks=['Practice the credit risk case','Send a thank-you note to Maya','Review the annual report','Compare two portfolio strategies'].map((title,i)=>({
  title,id:'task-'+i,sourceLeadId:'posting:'+rows[i===3?4:0].url,createdAt:'2026-12-22T12:00:00Z',
  due:['2027-01-05','2027-01-07','',''][i],priority:'Medium',completed:i===2
}));
if(location.search==='?large'){
  for(let i=7;i<100;i++){
    const url='https://jobs.lever.co/sample/'+i;
    saved['posting:'+url]={type:'job',stage:'Saved',application:'Interested',notes:'',
      savedAt:new Date(Date.UTC(2026,10,30-i)).toISOString(),posting:{company:'Example',title:'Sample job '+i,url}};
  }
}
const id='account-connected-check',key='hydra-stack-demo-v1:'+id;
if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({profile:{id},leads:saved,tasks}));
window.lookups=0;window.detailsRead=0;
rows.push({employer:'Pacific Life',title:'Revenue Analyst',id:70,
  url:'https://jobs.lever.co/sample/7',location:'Irvine, CA',observed:'2026-12-23T12:00:00Z'});
await mountCustomer('connected-check',{display_name:'Alex Rivera',career_goal:'Financial analyst',
  career_focus:'Finance & business',skills:'SQL, Excel, Tableau'},false,
  async params=>{
    if(params.listing_id){
      window.detailsRead++;
      return {data:{description:'Use SQL to analyze revenue by region.'},profileSkills:['SQL']};
    }
    return {data:{rows,employers:[],total:rows.length}};
  },async()=>{window.lookups++;throw Error('Unexpected search');});
`;
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL});
try{
  for(const [width,height] of [[1440,960],[390,844],[320,640]]){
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
      if(!process.env.ROLE_CAPTURES)return;
      await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{})));});
      await page.screenshot({path:resolve(process.env.ROLE_CAPTURES,name+width+'.png'),animations:'disabled'});
    };
    const nav=view=>page.locator('.deck-stop[data-view="'+view+'"]').click();
    const card=n=>page.locator('[data-saved-id$="/'+n+'"]');
    const dialog=page.locator('#modal[open]');
    const role=card(0).locator('[data-action=connected-role]');
    const checkWidth=async()=>assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().width<=innerWidth));
    const action=name=>dialog.locator('[data-pane="'+name+'"]').click();
    await page.goto(origin+'/account/index.html'+(width===320?'?large':''));
    await page.locator('.deck-stop[data-view=progress]').waitFor();
    if(await page.locator('[data-action=style-skip]').isVisible())await page.locator('[data-action=style-skip]').click();
    await nav('progress');
    await card(0).waitFor();
    assert.equal(await role.count(),1,'Each saved job needs an entry into the exact saved role');
    await page.locator('#toast.show').waitFor({state:'hidden'});
    await capture('board-');
    if(process.env.ROLE_CAPTURES)await card(0).screenshot({path:resolve(process.env.ROLE_CAPTURES,'card-'+width+'.png')});
    assert.equal(await role.innerText(),'Open role');
    assert.match(await card(0).innerText(),/Practice the credit risk case/);
    await role.focus();
    await page.keyboard.press('Enter');
    await dialog.waitFor();
    assert.equal(await dialog.locator('h2').innerText(),'Credit Risk Analyst');
    assert.equal(await dialog.locator('a').first().getAttribute('href'),'https://jobs.lever.co/sample/0');
    assert.match(await dialog.innerText(),/Practice the credit risk case/);
    assert.doesNotMatch(await dialog.innerText(),/Compare two portfolio strategies/);
    await checkWidth();
    await page.keyboard.press('Escape');
    await role.click();
    await capture('role-');
    assert.match(await dialog.locator('.cr-primary').innerText(),/Practice interview/);
    const check=dialog.locator('input[data-task-toggle="task-0"]');
    assert.equal(await check.count(),1,'Follow-ups must be actionable here');
    const opener=await role.elementHandle();
    const untouched=await card(1).elementHandle();
    await check.check();
    await dialog.getByText('2 completed',{exact:true}).waitFor();
    assert.match(await card(0).innerText(),/Send a thank-you note to Maya/);
    assert.ok(await opener.evaluate(el=>el.isConnected),'The original role opener should retain its place');
    assert.ok(await untouched.evaluate(el=>el.isConnected),'Completing a follow-up should preserve other cards');
    assert.equal(await dialog.locator('progress').getAttribute('value'),'2');
    await dialog.locator('summary').click();
    await check.uncheck();
    await dialog.getByText('1 completed',{exact:true}).waitFor();
    await dialog.locator('[data-action=lead-to-task]').click();
    assert.equal(await dialog.locator('#leadTaskForm').getAttribute('data-source-lead-id'),'posting:https://jobs.lever.co/sample/0');
    await dialog.locator('button[data-action=close]').last().click();
    await role.click();
    await action('company');
    assert.match(await dialog.innerText(),/Portfolio Analyst/);
    assert.doesNotMatch(await dialog.innerText(),/Operations Analyst/);
    await action('overview');
    await action('people');
    assert.match(await dialog.innerText(),/Pacific Life/);
    assert.equal(await dialog.locator('[data-lookup]').count(),0);
    assert.equal(await page.evaluate(()=>window.lookups),0);
    await action('overview');
    await action('practice');
    await dialog.locator('.coach-results h3').first().waitFor();
    assert.match(await dialog.innerText(),/Credit Risk Analyst/);
    await checkWidth();
    assert.ok(await dialog.locator('.cr-question').evaluate(el=>el.getBoundingClientRect().top<innerHeight));
    assert.equal(await dialog.locator('[name=posting]').isVisible(),false);
    const initialQuestion=await dialog.locator('.cr-question').innerText();
    assert.equal(await dialog.locator('textarea').count(),0,'Tailoring fields should wait for expansion');
    await capture('practice-');
    await dialog.locator('summary').click();
    assert.doesNotMatch(await dialog.innerText(),/Board checked/);
    await dialog.locator('[name=posting]').fill('Assess credit risk using SQL');
    await dialog.locator('[name=resume]').fill('A private example from an old project.');
    await dialog.locator('.coach-content form button').click();
    assert.match(await dialog.locator('.cr-question').innerText(),/SQL/i);
    await action('overview');
    await dialog.evaluate(el=>{
      window.practiceLoading=false;
      const observer=new MutationObserver(records=>{
        for(const record of records)for(const node of record.addedNodes){
          if(node.textContent.includes('Loading the matching model'))window.practiceLoading=true;
        }
      });
      observer.observe(el,{childList:true,subtree:true});
      window.practiceObserver=observer;
    });
    await action('practice');
    await dialog.locator('.cr-question').waitFor();
    assert.equal(await dialog.evaluate(()=>{window.practiceObserver.disconnect();return window.practiceLoading;}),false);
    assert.equal(await dialog.locator('.cr-question').innerText(),initialQuestion);
    assert.equal(await dialog.locator('textarea').count(),0);
    assert.ok(await dialog.locator('.cr-back').evaluate(node=>node===document.activeElement));
    await dialog.locator('summary').press('Enter');
    assert.equal(await dialog.locator('[name=posting]').inputValue(),'');
    assert.equal(await dialog.locator('[name=resume]').inputValue(),'');
    await dialog.locator('[data-action=coach-task]').click();
    const form=dialog.locator('#leadTaskForm');
    assert.equal(await form.getAttribute('data-source-lead-id'),'posting:https://jobs.lever.co/sample/0');
    await form.locator('input[name=title]').fill('Rehearse a SQL example');
    await form.locator('button[type=submit]').click();
    await page.getByText('Rehearse a SQL example',{exact:true}).first().waitFor();
    await page.reload();
    await page.locator('.deck-stop[data-view=progress]').waitFor();
    if(await page.locator('[data-action=style-skip]').isVisible())await page.locator('[data-action=style-skip]').click();
    await nav('progress');
    await role.click();
    assert.match(await dialog.innerText(),/Rehearse a SQL example/);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.ok(await role.evaluate(b=>b===document.activeElement));
    assert.equal(await card(0).locator('[data-application]').inputValue(),'Interviewing');
    const manage=card(0).locator('[data-action=progress-manage]');
    await manage.press('Enter');
    assert.equal(await card(0).locator('[data-stage]').inputValue(),'In progress');
    assert.ok(await manage.evaluate(el=>el===document.activeElement));
    await manage.press('Enter');
    assert.equal(await card(0).locator('[data-stage]').count(),0);
    if(width===320){
      const search=page.locator('#progressSearch');
      const total=page.locator('#progressCount');
      assert.equal(await total.textContent(),'100 items saved');
      const last=card(99);
      await search.fill('Sample job 99');
      assert.equal(await last.count(),1,'Search must find a job before scrolling to it');
      await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
      await search.fill('');
      const saved=page.locator('[data-board-stage="Saved"]');
      const more=saved.locator('.pg-more');
      const visible=saved.locator('[data-saved-id]');
      assert.equal(await visible.count(),6);
      await more.evaluate(el=>el.scrollIntoView({block:'end',behavior:'instant'}));
      await visible.nth(6).waitFor({state:'attached'});
      assert.equal(await visible.count(),12);
      await more.press('Enter');
      assert.equal(await visible.nth(12).locator('h3').evaluate(el=>el===document.activeElement),true);
      assert.equal(await page.locator('[data-saved-id]').count(),100);
      const status=last.locator('[data-application]');
      await status.selectOption('Applied');
      await last.locator('.pg-status[data-status=Applied]').waitFor();
      assert.ok(await status.evaluate(el=>el===document.activeElement));
      await last.locator('[data-action=progress-manage]').click();
      assert.equal(await last.locator('[data-stage]').inputValue(),'Saved');
      await last.locator('[data-action=connected-role]').click();
      assert.equal(await dialog.locator('h2').innerText(),'Sample job 99');
      await page.keyboard.press('Escape');
      await search.fill('Sample job 99');
      assert.equal(await page.locator('[data-saved-id]').count(),1);
      assert.ok(await last.locator('[data-stage]').isVisible());
      await search.fill('');
      assert.equal(await total.textContent(),'100 items saved');
      assert.ok(await last.locator('[data-stage]').isVisible(),'Expanded jobs stay available after filtering');
    }
    if(width===1440){
      // A second tab can change a different job while the role is still open.
      await role.click();
      const other=await context.newPage();
      other.setDefaultTimeout(5000);
      await other.goto(origin+'/account/index.html');
      await other.locator('.deck-stop[data-view=progress]').waitFor();
      if(await other.locator('[data-action=style-skip]').isVisible())await other.locator('[data-action=style-skip]').click();
      await other.locator('.deck-stop[data-view=progress]').click();
      const otherJob=other.locator('[data-saved-id$="/1"]');
      await otherJob.locator('[data-application]').selectOption('Applied');
      await otherJob.locator('.pg-status[data-status=Applied]').waitFor();
      await other.close();
      await check.check();
      await card(1).locator('.pg-status[data-status=Applied]').waitFor({state:'attached'});
      await page.keyboard.press('Escape');
      const setStatus=async status=>{
        await card(0).locator('[data-application]').selectOption({label:status});
        await role.click();
        await dialog.locator('[data-status="'+status+'"]').waitFor();
        await dialog.locator('.cr-primary').click();
      };
      await setStatus('Applied');
      assert.equal(await dialog.locator('#leadTaskForm').getAttribute('data-source-lead-id'),'posting:https://jobs.lever.co/sample/0');
      await dialog.locator('input[name=due]').waitFor();
      await page.keyboard.press('Escape');
      await setStatus('Offer');
      await dialog.locator('[data-action=coach-task]').click();
      assert.equal(await dialog.locator('#leadTaskForm').getAttribute('data-source-lead-id'),'posting:https://jobs.lever.co/sample/0');
      await page.keyboard.press('Escape');
      await setStatus('Rejected');
      await dialog.getByText('Portfolio Analyst',{exact:false}).click();
      assert.equal(await dialog.locator('h2').innerText(),'Portfolio Analyst');
      await page.keyboard.press('Escape');
      await setStatus('Interested');
      await dialog.locator('.coach-content form').waitFor();
      await page.keyboard.press('Escape');
      await setStatus('Interviewing');
      await action('overview');
      await dialog.locator('[data-action=lead-notes]').click();
      await dialog.locator('#leadNotes').fill('Review the forecast before Friday.');
      await dialog.locator('#notesForm button').click();
      await dialog.getByText('Review the forecast before Friday.').waitFor();
      await page.keyboard.press('Escape');
      await nav('jobs');
      await page.locator('.job-tabs [data-tab=feed]').click();
      const fresh=page.locator('#job-feed > ul > li').filter({hasText:'Revenue Analyst'});
      await fresh.locator('.atlas-title').click();
      await fresh.locator('details[data-loaded=true]').waitFor({state:'attached'});
      if(await page.locator('dialog.jb[open]').count())await page.keyboard.press('Escape');
      const save=fresh.locator('[data-action=save-posting]');
      await save.click();
      await save.filter({hasText:'View saved job'}).click();
      const open=card(7).locator('[data-action=connected-role]');
      await open.click();
      assert.equal(await dialog.locator('h2').innerText(),'Revenue Analyst');
      await action('practice');
      await dialog.locator('.coach-results h3').first().waitFor();
      await dialog.locator('summary').click();
      assert.match(await dialog.innerText(),/Collected listing/);
      assert.equal(await dialog.locator('textarea[name=posting]').count(),0);
      assert.equal(await page.evaluate(()=>window.detailsRead),1);
      await action('overview');
      await dialog.locator('[data-action=lead-to-task]').click();
      await form.locator('input[name=title]').fill('Check the revenue forecast');
      await form.locator('button[type=submit]').click();
      await page.locator('[data-action=open-saved][data-id$="/7"]').click();
      assert.equal(await card(7).locator('h3').evaluate(h=>h===document.activeElement),true);
      await open.click();
      assert.match(await dialog.innerText(),/Check the revenue forecast/);
      assert.doesNotMatch(await dialog.innerText(),/Rehearse a SQL example/);

      // Only the same profile and unchanged matching inputs may skip the model step.
      const visits=await page.evaluate(async()=>{
        const {openCoach}=await import('/coach-view.mjs');
        const box=document.body.appendChild(document.createElement('dialog'));
        box.open=true;
        const profile={skills:['SQL'],experience:''};
        const job={title:'Analyst',company:'Example',url:'https://example.org/a',excerpt:'SQL'};
        async function open(owner=profile,notes=''){
          let loading;
          await openCoach('role',{profile:owner,job,pane:'practice',notes},(_,body)=>{
            loading=body.includes('Loading the matching model');
            box.innerHTML=body;
          },box);
          return [loading,box.querySelector('.cr-question').textContent,box.querySelector('.cr-hint p')?.textContent];
        }
        const result=[await open(),await open(profile,'Updated <note>'),await open({...profile})];
        profile.skills=[];
        result.push(await open());
        profile.experience='Managed SQL reports';
        result.push(await open());
        job.excerpt='Excel';
        result.push(await open());
        box.remove();
        return result;
      });
      assert.deepEqual(visits.map(v=>v[0]),[true,false,true,true,true,true]);
      assert.equal(visits[0][1],visits[1][1]);
      assert.equal(visits[1][2],'Updated <note>');
      assert.match(visits.at(-1)[1],/Excel/i);
    }
    assert.deepEqual(errors,[]);
    await context.close();
    console.log('Verified linked role, local prep, persistence, return focus and layout at '+width);
  }
}finally{await browser.close();}
