// Exercise the real account dashboard with a local, signed-in reader fixture.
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
    if(employer==='Unavailable')return null;
    const at=new Date(Date.now()-60000).toISOString();
    const empty=employer==='Example';
    return [{employer,hiring_at:at,openings:empty?0:4,departments:empty?{}:{sales:3,unknown:1},
      edition:{employer,as_of:at,lead:'Company update',reading:'Hiring analysis',work:'Research',question:'What comes next?',
        facts:[{date:'2025-01-01',title:'Quarterly report',fact:'Project update',url:'https://example.test/report'}],
        hypotheses:[],chart:null}}];
  };
  await mountCustomer(location.search==='?other'?'insights-other':'insights-test',{display_name:'Alex',career_goal:'Analyst',skills:'Excel'},
    false,...Array(10).fill(undefined),read);
`;
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL});
try{
  for(const width of [1440,390,320]){
    const context=await browser.newContext({viewport:{width,height:844},hasTouch:width<600,
      reducedMotion:width===390?'reduce':'no-preference'});
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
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
    await page.goto(origin+'/account/index.html');
    await page.locator('[data-action=style-skip]').click();
    await page.locator('.deck-stop[data-view=jobs]').click();
    assert.deepEqual(directoryFiles,[]);
    await page.locator('.z-jobs [data-tab=companies]').click();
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
    await host.locator('.company-name strong').waitFor();
    assert.equal(await host.locator('.company-name strong').textContent(),'Studio B');
    assert.deepEqual(await page.evaluate(()=>calls),[null,'Studio B']);
    assert.equal(await host.locator('.tags i').first().evaluate(el=>el.style.getPropertyValue('--share')),'75%');
    await button('Company news').click();
    assert.equal(await host.getByRole('link').getAttribute('href'),'https://example.test/report');
    await button('Interview prep').click();
    await host.getByText('What comes next?').waitFor();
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
    await input.fill('acME');
    await input.press('ArrowDown');
    await page.keyboard.press('Enter');
    await title('Acme & Co.').waitFor();
    await page.evaluate(()=>window.release());
    await host.locator('.directory > summary').click();
    await host.locator('.directory > summary').click();
    await title('Acme & Co.').waitFor();
    await theme('hissy');
    await host.locator('select').waitFor();
    assert.equal(await host.locator('select').inputValue(),'Acme & Co.');
    assert.equal(await host.locator('.search,.sections').count(),0);
    await theme('standard');
    await title('Acme & Co.').waitFor();
    assert.deepEqual(await page.evaluate(()=>calls),[null,'Studio B','Pending','Acme & Co.']);
    await choice('Example');
    await host.getByText('No listings tracked for this snapshot.').waitFor();
    await choice('Unavailable');
    await button('Try again').waitFor();
    assert.equal(await host.locator('.result details').count(),0);
    await choice('Studio B');
    await title('Studio B').waitFor();
    await choice('Example');
    await button('Save Example to My employers').click();
    await button('Remove Example from My employers').waitFor();
    const reopen=async suffix=>{
      await page.goto(origin+'/account/index.html'+suffix);
      await page.locator('[data-action=style-skip]:visible,.deck-stop[data-view=jobs]:visible').first().waitFor();
      const skip=page.locator('[data-action=style-skip]');
      if(await skip.isVisible())await skip.click();
      await page.locator('.deck-stop[data-view=jobs]').click();
      await page.locator('.z-jobs [data-tab=companies]').click();
      await host.locator('.company-name strong').waitFor();
    };
    await reopen('?other');
    await title('Studio B').waitFor();
    assert.equal(await host.locator('.names h3').count(),0);
    await reopen('');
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
    console.log('PASS',width,'browse, search, sections, selection, stale replies, themes, empty and unavailable briefs, bookmark persistence and account isolation');
  }
}finally{await browser.close();}
