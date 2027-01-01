// Run against source or a disposable account build with the usual Playwright settings.
// All profiles, stored documents, directory entries and lookups are synthetic.
import assert from 'node:assert/strict';
import {launchBrowser, serveDashboard} from './dashboard-fixture.mjs';
import {openView} from './workspace-nav.mjs';

const origin='https://network.test';
const privateMarker='private-copy-8295';
const setup=`
  const entry=document.querySelector('[data-dashboard-entry]')?.dataset.dashboardEntry||'/app.mjs';
  const {loadDirectory}=await import(entry);
  const contacts=[
    ['Ari Example','Data Analyst','Experian'],
    ['Jo Example','Director of Marketing','Northshore'],
    ['Kit Example','Software Engineer','Safe Systems']
  ].map(([name,title,company],i)=>({
    name,title,company,id:'net-'+String(i+1).padStart(24,'0'),
    kind:'speaker',topic:'Sample event',school:'',checked_on:new Date().toISOString().slice(0,10),
    source_url:'https://ics.uci.edu/event/sample-'+i+'/'
  }));
  const url='https://jobs.lever.co/sample/42';
  const leads={['posting:'+url]:{type:'job',stage:'Saved',application:'Interested',
    savedAt:'2026-12-20T12:00:00Z',posting:{title:'Data Analyst',company:'Experian',url}}};
  const id='account-first';
  localStorage.setItem('hydra-stack-demo-v1:'+id,JSON.stringify({
    profile:{id},leads,resumeText:'Software Engineer\\n${privateMarker}@example.test'
  }));
  window.peopleCalls=[];
  window.loadProfile=async first=>{
    await mountCustomer(first?'first':'second',{
      display_name:first?'Alex Rivera':'Lee Jones',career_goal:'Explore careers',
      career_focus:'Career exploration',skills:first?'SQL':'',
      experience:first?'Marketing Communications Executive\\nJoined survey tables using SQL':''
    },false,async()=>({data:{rows:[],total:0}}),async body=>{
      window.peopleCalls.push(body);
      return {status:'ready',remaining:5};
    });
    await loadDirectory(()=>contacts,()=>[],()=>[]);
  };
  await window.loadProfile(true);
`;

async function check(browser,width,theme){
  const context=await browser.newContext({viewport:{width,height:width<600?844:900},serviceWorkers:'block',reducedMotion:'reduce'});
  const errors=[],leaks=[];
  try {
    await context.addInitScript(theme=>localStorage.setItem('hydrastack.appearance.v1',theme),theme);
    await serveDashboard(context,origin,setup);
    const page=await context.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',req=>{
      if((req.url()+' '+req.postData()).includes(privateMarker))leaks.push(req.method());
    });
    const openContacts=async()=>{
      await page.locator('.h-nav [data-tab=people]').first().waitFor({state:'attached'});
      const skip=page.locator('[data-action=style-skip]');
      if(await skip.isVisible())await skip.click();
      await openView(page,'network');
      await page.locator('#contactResults .contact-card:visible').first().waitFor();
    };
    const cards=page.locator('#contactResults .contact-card:visible');
    const topics=page.locator('[data-network-topics] [data-action=network-topic]');
    const sql=topics.filter({hasText:/SQL/i});
    const marketing=topics.filter({hasText:/Marketing/i});
    const dialog=page.locator('#modal[open]');
    const openAri=()=>cards.filter({hasText:'Ari Example'}).locator('[data-action=person]').click();
    const note=dialog.locator('#connectionDraft');
    const checkPrivacy=async()=>{
      const surfaces=await page.evaluate(()=>[document.body.innerText,
        ...Array.from(document.querySelectorAll('textarea,input,a[href]'),el=>el.href||el.value)].join('\n'));
      assert.ok(!surfaces.includes(privateMarker));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(await dialog.isVisible())assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    };

    await page.goto(origin+'/account/index.html');
    await openContacts();
    await marketing.waitFor();
    assert.equal(await topics.filter({hasText:/Software/i}).count(),0,'Unreviewed résumé text must stay out of topics');
    await checkPrivacy();
    await marketing.click();
    assert.equal(await marketing.getAttribute('aria-pressed'),'true');
    assert.deepEqual(await cards.locator('.contact-name').allInnerTexts(),['Jo Example']);
    await sql.click();
    assert.equal(await sql.getAttribute('aria-pressed'),'true');
    assert.deepEqual(await cards.locator('.contact-name').allInnerTexts(),['Ari Example']);
    await openAri();
    const cue=dialog.locator('[data-contact-cue]');
    assert.match(await cue.innerText(),/SQL/);
    const question=await cue.locator('p').innerText();
    assert.match(question,/SQL.*\?/);
    assert.match(await note.inputValue(),/SQL/);
    assert.ok((await note.inputValue()).length<=200);
    assert.ok((await dialog.locator('#followupDraft').inputValue()).includes(question));
    await checkPrivacy();
    await dialog.getByRole('button',{name:'Prepare talking points'}).click();
    await dialog.locator('.coach-content ol').waitFor();
    assert.equal(await dialog.locator('.coach-content li').first().innerText(),question);
    await page.keyboard.press('Escape');
    await openAri();
    await dialog.getByRole('button',{name:'Plan a conversation'}).click();
    assert.equal(await dialog.locator('#meetingForm [name=topic]').inputValue(),question);
    await page.keyboard.press('Escape');
    await openAri();
    const edit='My own introduction to Ari';
    await note.fill(edit);
    await page.keyboard.press('Escape');
    await openAri();
    assert.equal(await note.inputValue(),edit);
    await cue.getByRole('button',{name:'Plan a follow-up'}).click();
    const task=dialog.locator('#leadTaskForm');
    const title=await task.locator('[name=title]').inputValue();
    assert.ok(title.includes('Ari Example at Experian') && title.includes(question));
    await page.keyboard.press('Escape');
    await task.waitFor({state:'hidden'});
    assert.deepEqual(await page.evaluate(()=>window.peopleCalls),[]);

    const details=page.locator('.hs-contact-details > summary');
    if(await details.isVisible())await details.click();
    await page.locator('summary').filter({hasText:/Find people for/}).click();
    await page.locator('[data-action=job-network][data-employer=Experian]').click();
    const coffee=dialog.locator('.coffee');
    assert.match(await coffee.locator('[data-cue-reason]').innerText(),/SQL/);
    await coffee.locator('[data-use-topic]').click();
    const topic=await coffee.locator('[data-topic]').inputValue();
    assert.match(topic,/SQL/i);
    await coffee.locator('[data-generate]').click();
    const draft=await coffee.locator('[data-output]').inputValue();
    assert.ok(draft.includes(topic));
    await checkPrivacy();
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.evaluate(()=>window.peopleCalls),[{action:'quota'}]);

    await page.locator('.network-tabs [data-tab=discover]').click();
    const discovery=page.locator('#discoverPeople');
    const results=discovery.locator('.nd-card');
    await results.filter({hasText:'Software Engineer'}).waitFor();
    await discovery.locator('input[name=related]').check();
    assert.equal(await results.filter({hasText:'Software Engineer'}).count(),0);
    assert.equal(await results.filter({hasText:'Director of Marketing'}).count(),1);
    const sample=results.filter({hasText:'Ari Example'}).locator('.nd-cue');
    await sample.locator('summary').click();
    assert.ok((await sample.innerText()).includes(question));
    await checkPrivacy();
    await page.locator('.network-tabs [data-tab=people]').click();
    await sql.click();
    assert.equal(await sql.getAttribute('aria-pressed'),'true');

    // Reuse the same page and contact ID. No profile signals, filters or edits may follow the user.
    await page.evaluate(()=>window.loadProfile(false));
    await openContacts();
    assert.equal(await topics.filter({hasText:/Marketing|SQL/i}).count(),0);
    await page.locator('[data-search=people]:visible').fill('Ari Example');
    await openAri();
    assert.equal(await cue.count(),0);
    assert.doesNotMatch(await note.inputValue(),/SQL|My own introduction/);
    await checkPrivacy();
    assert.deepEqual(await page.evaluate(()=>window.peopleCalls),[{action:'quota'}]);
    assert.deepEqual(leaks,[]);
    assert.deepEqual(errors,[]);
    console.log('Verified profile topics, drafts, quota and account isolation',theme,width);
  }catch(error){
    throw new Error([theme,width,error.message,...errors].join(' '),{cause:error});
  }finally{await context.close();}
}

const browser=await launchBrowser();
try{
  for(const width of [1360,390])for(const theme of ['standard','hissy'])await check(browser,width,theme);
}finally{await browser.close();}
