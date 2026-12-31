// Exercise the real account dashboard with a local, signed-in reader fixture. Block all external requests.
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE_URL?pathToFileURL(process.env.PLAYWRIGHT_MODULE_URL).href:'playwright');
const root=resolve(import.meta.dirname,'../../dist');
const origin='https://insights.test';
const entry=`
  import {mountCustomer} from '/app.mjs';
  document.querySelector('#account-panel').hidden=true;
  document.querySelector('#dashboard').hidden=false;
  document.querySelector('link[href="/account/account.css"]').disabled=true;
  for(const sheet of document.querySelectorAll('[data-dashboard-style]'))sheet.media='all';
  window.calls=[];
  const read=async(signal,employer)=>{
    calls.push(employer);
    if(employer===null)return ['Studio B','Acme & Co.','Example','Pending','Unavailable'].map(employer=>({employer}));
    if(employer==='Pending')await new Promise(resolve=>window.release=resolve);
    if(employer==='Unavailable')return window.held?[]:null;
    const at=new Date(Date.now()-60000).toISOString();
    window.snapshotDay=at.slice(0,10);
    const empty=employer==='Example';
    return [{employer,hiring_at:at,openings:empty?0:4,departments:empty?{}:{sales:3,unknown:1},
      edition:{employer,as_of:'2025-03-12T00:12:34.000Z',lead:'Company update',reading:'Hiring analysis',work:'Research',question:'What comes next?',
        facts:[{date:'2025-01-01',title:'Quarterly report',fact:'Project update',url:'https://example.test/report'}],
        hypotheses:[],chart:null}}];
  };
  const feed=async()=>({data:{rows:[],employers:[],total:0}});
  await mountCustomer(location.search==='?other'?'insights-other':'insights-test',{display_name:'Jamie',career_goal:'Analyst',skills:'Excel'},
    false,feed,...Array(9).fill(undefined),read);
`;
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?
  {executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{channel:process.env.PLAYWRIGHT_CHANNEL})});
try{
  for(const width of [1440,390,320]){
    const context=await browser.newContext({serviceWorkers:'block',viewport:{width,height:844},hasTouch:width<600,
      reducedMotion:width===390?'reduce':'no-preference'});
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin&&url.pathname==='/rest/v1/rpc/hissy_company_reports'){
        assert.equal(route.request().headers().authorization,undefined);
        const {p_employer:employer}=route.request().postDataJSON();
        if(employer===null)return route.fulfill({json:[
          {employer:'Studio B',report:true,outlook:true,featured:true},
          {employer:'Acme & Co.',report:true,featured:true},
          {employer:'Forecast Ltd',report:false,outlook:true}
        ]});
        assert.ok(['Studio B','Forecast Ltd'].includes(employer));
        return route.fulfill({json:[{employer,forecast:{year:2027,as_of:new Date(Date.now()-1000).toISOString(),probabilities:[.12,.35,.47,.68]}}]});
      }
      if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
      if(url.pathname==='/role-history.json')return route.fulfill({json:{}});
      if(url.pathname==='/account/account.mjs')return route.fulfill({body:entry,contentType:'text/javascript'});
      const path=resolve(root,'.'+url.pathname);
      if(!path.startsWith(root+sep))return route.abort();
      try{await route.fulfill({path,...(path.endsWith('.mjs')?{contentType:'text/javascript'}:{})});}
      catch{await route.abort();}
    });
    const page=await context.newPage(),errors=[];
    const directoryFiles=[];
    page.on('request',request=>{
      const path=new URL(request.url()).pathname;
      if(/^\/(company-insights\.(css|mjs)|role-history\.json)$/.test(path))directoryFiles.push(path);
    });
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      if(location.search==='?illustrated')localStorage.setItem('hydrastack.appearance.v1','hissy');
    });
    const openDirectory=async suffix=>{
      await page.goto(origin+'/account/index.html'+suffix);
      await page.locator('.h-nav [data-menu=jobs]').click();
      await page.locator('.h-nav [data-action=atlas]').click();
    };
    const host=page.locator('hydra-intel-directory');
    const input=host.getByRole('searchbox');
    const button=name=>host.getByRole('button',{name,exact:true});
    const browse=button('Browse employers'),rest=host.locator('#browse-list');
    const toggleBrowse=()=>width<600?browse.tap():browse.press('Enter');
    const title=employer=>host.locator('.company-name').getByText(employer,{exact:true});
    const choice=async name=>{
      await input.fill(name);
      if(width<600)await button(name).tap();
      else await button(name).click();
    };
    const theme=async name=>{
      const menu=page.locator('hs-theme:visible').first();
      await menu.locator('button.toggle').click();
      await menu.locator('[data-id='+name+']').click();
    };
    const actions=page.locator('#sj-company-actions');
    const follow=actions.locator('[data-action=save][data-type=company]');
    const checkActions=async employer=>{
      for(const action of ['radar-jobs','radar-people','question-task']){
        const target=actions.locator('[data-action="'+action+'"]');
        await target.waitFor();
        assert.equal(await target.getAttribute('data-company'),employer);
      }
      assert.equal(await actions.locator('[data-action=question-task]').getAttribute('data-question'),'What comes next?');
    };
    const checkDates=async()=>{
      const meta=host.locator('.result summary .hint');
      await meta.waitFor();
      assert.match(await meta.textContent(),/Report date 12 Mar 2025 UTC/);
      assert.match(await meta.textContent(),/Listings checked /);
      const dates=meta.locator('time');
      assert.equal(await dates.count(),2);
      assert.equal(await dates.first().getAttribute('datetime'),'2025-03-12');
      assert.equal(await dates.last().getAttribute('datetime'),await page.evaluate(()=>window.snapshotDay));
      assert.ok(await dates.evaluateAll(elements=>elements.every(el=>{
        const box=el.getBoundingClientRect(),parent=el.closest('summary').getBoundingClientRect();
        return box.width>0&&box.height>0&&box.left>=parent.left&&box.right<=parent.right+1;
      })));
    };
    const checkHissy=async employer=>{
      await host.locator('select').waitFor();
      await host.locator('.result details').waitFor();
      assert.equal(await host.locator('select').inputValue(),employer);
      assert.equal(await host.locator('.search,.shortcuts,.names,.sections,.pin,.company-name,link[href="/company-insights.css"]').count(),0);
      assert.equal(await host.getAttribute('enhanced'),null);
      await host.locator('.result .persona').first().waitFor();
      await checkDates();
      await checkActions(employer);
      assert.equal(await follow.isVisible(),true);
    };
    const header=()=>page.locator('.atlas-mast').evaluate(el=>{
      const nav=el.querySelector('.h-nav');
      return [getComputedStyle(nav).position,
        ...[el,nav,el.querySelector('.brand'),el.querySelector('.avatar')].map(t=>Math.round(t.getBoundingClientRect().height))];
    });
    await openDirectory('?illustrated');
    await checkHissy('Studio B');
    const picker=host.locator('select');
    assert.equal(await picker.locator('optgroup').count(),4);
    assert.equal(await picker.locator('optgroup').first().getAttribute('label'),'Quarterly forecast + revenue chart (1)');
    assert.equal(await host.locator('.odds-grid b').count(),4);
    await host.locator('.whisper').waitFor();
    if(process.env.JOURNEY_SHOTS)await page.screenshot({path:process.env.JOURNEY_SHOTS+'/company'+width+'.png',fullPage:true});
    await picker.selectOption('Forecast Ltd');
    await host.getByText('Forecast only',{exact:true}).waitFor();
    assert.equal(await actions.locator('button').count(),0);
    await picker.selectOption('Studio B');
    await checkHissy('Studio B');
    assert.deepEqual(directoryFiles,[],'Hissy must not request the Standard search, styles or history');
    const hissyNav=await header();
    const mastColour=()=>page.locator('.atlas-mast').evaluate(el=>getComputedStyle(el).backgroundColor);
    assert.equal(await mastColour(),'rgb(255, 255, 255)');
    await theme('standard');
    await host.locator('.company-name strong').waitFor();
    if(process.env.JOURNEY_SHOTS)await page.screenshot({path:process.env.JOURNEY_SHOTS+'/standard-company'+width+'.png'});
    assert.equal(await mastColour(),'rgb(52, 57, 67)');
    assert.equal(await page.locator('.atlas-mast .brand').innerText(),'hydrastack');
    assert.deepEqual(await header(),hissyNav,'Both dashboards use the same masthead and mobile navigation layout');
    assert.equal(await page.locator('.motion-deck').isVisible(),false);
    assert.equal(await host.locator('.company-name strong').textContent(),'Studio B');
    assert.deepEqual(await page.evaluate(()=>calls),[null,'Studio B']);
    await checkActions('Studio B');
    await checkDates();
    await button('Save Studio B to My employers').waitFor();
    assert.equal(await follow.isVisible(),false,'Show one employer bookmark control');
    assert.equal(await host.locator('.tags i').first().evaluate(el=>el.style.getPropertyValue('--share')),'75%');
    await button('Company news').click();
    assert.equal(await host.getByRole('link').getAttribute('href'),'https://example.test/report');
    await button('Interview prep').click();
    await host.getByText('What comes next?').waitFor();
    await checkDates();
    assert.equal(await browse.getAttribute('aria-expanded'),'false');
    assert.equal(await rest.locator('button').count(),0);
    await toggleBrowse();
    assert.equal(await browse.getAttribute('aria-expanded'),'true');
    assert.equal(await rest.locator('button').count(),5);
    const firstRow=await rest.locator('button').first().elementHandle();
    await input.fill('stud');
    const changed=await input.evaluate(field=>{
      const observer=new MutationObserver(()=>{});
      observer.observe(field.getRootNode().querySelector('.search > .names'),{childList:true});
      field.value='studio';
      field.dispatchEvent(new Event('input'));
      const records=observer.takeRecords();
      observer.disconnect();
      return records.length;
    });
    assert.equal(changed,0,'Narrowing a search should leave the same matching row in place');
    assert.ok(await firstRow.evaluate(row=>row.isConnected));
    assert.equal(await browse.count(),0);
    await input.fill('unlisted');
    await host.getByText('No matching employers').waitFor();
    await input.press('Escape');
    assert.ok(await firstRow.evaluate(row=>row.isConnected));
    assert.ok(await rest.isVisible());
    await toggleBrowse();
    assert.ok(await rest.isHidden());
    await host.getByText('What comes next?').waitFor();
    assert.deepEqual(directoryFiles.sort(),['/company-insights.css','/company-insights.mjs','/role-history.json']);
    assert.deepEqual(await page.evaluate(()=>calls),[null,'Studio B']);
    await choice('Pending');
    await page.waitForFunction(()=>!!window.release);
    assert.equal(await actions.locator('button').count(),0,'Previous actions clear while loading');
    await input.fill('acME');
    await input.press('ArrowDown');
    await page.keyboard.press('Enter');
    await title('Acme & Co.').waitFor();
    await page.evaluate(()=>window.release());
    await host.locator('.directory > summary').click();
    await host.locator('.directory > summary').click();
    await title('Acme & Co.').waitFor();
    await theme('hissy');
    await checkHissy('Acme & Co.');
    await actions.locator('[data-action=question-task]').click();
    const task=page.locator('#leadTaskForm input[name=title]');
    await task.waitFor();
    assert.match(await task.inputValue(),/Acme & Co[.].*What comes next/);
    await page.locator('#modal [data-action=close]').first().click();
    await theme('standard');
    await title('Acme & Co.').waitFor();
    assert.deepEqual(await page.evaluate(()=>calls),[null,'Studio B','Pending','Acme & Co.']);
    await choice('Example');
    await host.getByText('No listings tracked for this snapshot.').waitFor();
    await choice('Unavailable');
    await button('Try again').waitFor();
    assert.equal(await host.locator('.result details').count(),0);
    assert.equal(await actions.locator('button').count(),0,'Unavailable briefs have no employer actions');
    await host.getByText('We couldn’t load this report. Please try again.').waitFor();
    await page.evaluate(()=>window.held=true);
    await button('Try again').click();
    const held=host.getByText('No verified report is available right now. Please check back later.');
    await held.waitFor();
    await theme('hissy');
    await held.waitFor();
    assert.equal(await host.locator('.result time').count(),0);
    assert.equal(await actions.locator('button').count(),0);
    await theme('standard');
    await held.waitFor();
    await choice('Studio B');
    await title('Studio B').waitFor();
    await checkDates();
    await choice('Example');
    await button('Save Example to My employers').click();
    await button('Remove Example from My employers').waitFor();
    await theme('hissy');
    await checkHissy('Example');
    assert.equal(await follow.getAttribute('aria-pressed'),'true','Hissy uses the same Progress record');
    directoryFiles.length=0;
    await openDirectory('?illustrated');
    await checkHissy('Studio B');
    assert.deepEqual(directoryFiles,[],'An existing bookmark must not personalise the Hissy picker');
    // A specific Progress link must take priority over the first directory row.
    await page.locator('.h-nav [data-menu=tasks]').click();
    await page.locator('.h-nav [data-view=progress]').click();
    const saved=page.locator('[data-saved-id="company:Example"]');
    await saved.locator('[data-action=progress-manage]').click();
    await saved.locator('[data-action=company]').click();
    await checkHissy('Example');
    assert.deepEqual(directoryFiles,[],'A Progress link should keep the Hissy picker');
    await theme('standard');
    await title('Example').waitFor();
    await openDirectory('?other');
    await title('Studio B').waitFor();
    assert.equal(await host.locator('.names h3').count(),0);
    await choice('Pending');
    await page.waitForFunction(()=>!!window.release);
    await theme('hissy');
    await host.locator('select').waitFor();
    await page.evaluate(()=>window.release());
    await checkHissy('Pending');
    await theme('standard');
    await title('Pending').waitFor();
    await openDirectory('');
    await title('Example').waitFor();
    assert.equal(await host.locator('.names h3').first().textContent(),'My employers');
    await toggleBrowse();
    assert.equal(await rest.locator('button').count(),4);
    assert.equal(await rest.locator('button[value="Example"]').count(),0);
    const unchanged=await rest.locator('button[value="Studio B"]').elementHandle();
    await button('Remove Example from My employers').click();
    await button('Save Example to My employers').waitFor();
    await button('Save Example to My employers').click();
    await button('Remove Example from My employers').waitFor();
    assert.ok(await unchanged.evaluate(row=>row.isConnected),'Keep the other rows on bookmark changes');
    await rest.locator('button').first().press('ArrowDown');
    await page.keyboard.press('Enter');
    await title('Acme & Co.').waitFor();
    await choice('Example');
    await input.press('Escape');
    await title('Example').waitFor();
    if(width<600)await host.locator('.shortcuts button[value="Example"]').tap();
    await button('Remove Example from My employers').click();
    await button('Save Example to My employers').waitFor();
    assert.equal(await host.locator('.names h3').count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    await context.close();
    console.log('PASS',width,'browse, search, sections, selection, stale replies, Hissy isolation, company actions, empty and unavailable briefs, bookmark persistence and account isolation');
  }
}finally{await browser.close();}
