// Run with the same Playwright environment as synthetic-browser.mjs.
// Serve the real dashboard from disk and substitute only the account entry point.
import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {paths} from '../../dist/career-paths.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE_URL?pathToFileURL(process.env.PLAYWRIGHT_MODULE_URL).href:'playwright');
const root=resolve(import.meta.dirname,'../../dist');
const entry=`
  import {mountCustomer} from '/app.mjs';
  document.querySelector('#account-panel').hidden=true;
  document.querySelector('#dashboard').hidden=false;
  for(const sheet of document.querySelectorAll('[data-dashboard-style]'))sheet.media='all';
  await mountCustomer('planner-test',{
    display_name:'Sample Student',career_goal:'Business analyst',
    career_focus:'Data & analytics',skills:'SQL, Excel, Tableau, Process mapping'
  },false,async()=>({rows:[],total:0}));
`;
const origin='https://planner.test';
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL,executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH});
try{
  for(const [width,height] of [[1440,900],[390,844],[320,640]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:width<600,reducedMotion:width===390?'reduce':'no-preference'});
    const page=await context.newPage(),errors=[];
    page.setDefaultTimeout(6000);
    page.on('pageerror',err=>errors.push(err.message));
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname==='/account/account.mjs')return route.fulfill({body:entry,contentType:'text/javascript'});
      if(width===320&&url.pathname==='/career-model.json')return route.abort();
      const path=resolve(root,'.'+url.pathname);
      if(!path.startsWith(root+sep))return route.abort();
      try{await route.fulfill({path,...(path.endsWith('.mjs')?{contentType:'text/javascript'}:{})})}
      catch{await route.abort()}
    });
    const dialog=page.locator('#modal');
    const button=name=>dialog.getByRole('button',{name,exact:true});
    const open=()=>page.locator('[data-tool=plan]').click();
    const nav=view=>page.locator('.deck-stop[data-view="'+view+'"]').click();
    const close=async()=>{await button('Close dialog').click();await dialog.waitFor({state:'hidden'})};
    const numbering=async n=>{
      assert.deepEqual(await dialog.locator('.hs-index').allTextContents(),['1','2','3'].slice(0,n));
      assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    };
    await page.goto(origin+'/account/index.html');
    await page.locator('.deck-stop[data-view=progress]').waitFor();
    if(await page.locator('[data-action=style-skip]').isVisible())await page.locator('[data-action=style-skip]').click();
    await nav('progress');
    await open();
    await button('Find a role').waitFor();
    assert.equal(await dialog.getByText('No open tasks.').count(),0);
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).overflowY),'hidden');
    if(width===1440){
      const top=await page.evaluate(()=>scrollY);
      await page.mouse.move(120,320);
      await page.mouse.wheel(0,400);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(()=>scrollY),top);
    }
    await button('Find a role').click();
    const roles=dialog.locator('.hs-match');
    assert.deepEqual((await roles.allInnerTexts()).sort(),paths.map(x=>x.title).sort());
    for(const path of paths){
      await button(path.title).click();
      const labels=await dialog.locator('.hs-source').allInnerTexts();
      assert.equal(labels[0],path.title+' practice');
      await numbering(['Recruiting coordinator','Teaching assistant'].includes(path.title)?2:3);
      await button('Find a role').click();
    }
    const search=dialog.getByRole('searchbox');
    await search.fill('missingrole');
    await dialog.getByText(/No matches/).waitFor();
    await search.fill('teaching');
    await button('Teaching assistant').click();
    await numbering(2);
    assert.equal(await dialog.locator('.hs-source').first().innerText(),'Teaching assistant practice');
    await button('Previous roles').click();
    await numbering(3);
    await button('Next roles').click();
    await numbering(2);
    await button('Find a role').click();
    await search.fill('ledger');
    await button('Accountant').click();
    await numbering(3);
    const help=dialog.locator('[data-note=help]');
    await help.locator('summary').click();
    assert.equal(await help.locator('p').innerText(),'Suggesting tasks based on your career goals, skills and saved opportunities. Build relevant experience and edit what you like.');
    assert.equal(await help.evaluate(el=>el.querySelector('p').clientWidth===el.clientWidth),true);
    const review=button('Review Find the missing money');
    await review.click();
    const title=dialog.getByLabel('Task title');
    assert.ok(await title.evaluate(el=>document.activeElement===el));
    assert.ok(await dialog.evaluate(el=>el.querySelector('form').getBoundingClientRect().top>=
      el.querySelector('.modal-header').getBoundingClientRect().bottom-1));
    await page.keyboard.press('Escape');
    await review.waitFor();
    assert.ok(await review.evaluate(el=>document.activeElement===el));
    await review.click();
    await title.fill('Reconcile the sample ledger');
    await dialog.locator('[name=due]').fill('2020-01-01');
    await dialog.locator('[name=priority]').selectOption('High');
    await button('Save task').click();
    await dialog.getByText('Overdue',{exact:true}).waitFor();
    await dialog.locator('.hs-brief summary').click();
    await dialog.getByText(/Compare a sample ledger/).waitFor();
    await button('Find a role').click();
    assert.equal(await roles.count(),28);
    await page.keyboard.press('Escape');
    await button('Add my own').waitFor();
    for(let i=1;i<=3;i++){
      await button('Add my own').click();
      await title.fill('Practice task '+i);
      await button('Save task').click();
      await dialog.getByText('Practice task '+i,{exact:true}).waitFor();
    }
    await button('Show fewer').click();
    assert.equal(await dialog.locator('.hs-task').count(),3);
    await button('Show all 4').click();
    await button('Edit Practice task 1').click();
    await title.fill('Edited title');
    await button('Save task').click();
    const check=dialog.getByRole('checkbox',{name:'Mark Edited title complete'});
    await check.click();
    await button('Undo').click();
    await check.waitFor();
    await close();
    assert.equal(await page.locator('.deck-stop[aria-current=page]').getAttribute('data-view'),'progress');
    await page.locator('[data-action=export]').click();
    assert.deepEqual(await dialog.locator('[data-format]').evaluateAll(nodes=>nodes.map(n=>n.dataset.format)),['pdf','xlsx','json']);
    const [download]=await Promise.all([page.waitForEvent('download'),dialog.locator('[data-format=json]').click()]);
    const backup=JSON.parse(await readFile(await download.path(),'utf8'));
    assert.equal(backup.state.tasks.length,4);
    assert.equal(backup.state.tasks[0].practiceRole,'Accountant');
    await dialog.waitFor({state:'hidden'});
    await page.reload();
    await open();
    await dialog.getByText('Reconcile the sample ledger',{exact:true}).waitFor();
    await close();
    await nav('tasks');
    await page.locator('#taskForm [name=title]').fill('Unsaved draft');
    await open();
    await button('Edit Reconcile the sample ledger').click();
    await title.fill('Updated from planner');
    await button('Save task').click();
    await dialog.getByText('Updated from planner',{exact:true}).waitFor();
    await close();
    await page.locator('#main').getByText('Updated from planner',{exact:true}).waitFor();
    assert.equal(await page.locator('#taskForm [name=title]').inputValue(),'Unsaved draft');
    const field=page.locator('[data-search=tasks]');
    const form=await page.locator('#taskForm').elementHandle();
    await field.fill('practice');
    assert.equal(await page.locator('.td-row').count(),2);
    await field.fill('');
    await page.locator('.td-row').nth(3).waitFor();
    assert.ok(await form.evaluate(node=>node.isConnected),'search should keep the draft form');
    const remaining=await page.locator('.td-row').last().elementHandle();
    const first=page.locator('[data-task-toggle]').first();
    await first.click();
    await page.locator('.td-row').nth(3).waitFor({state:'detached'});
    assert.ok(await remaining.evaluate(node=>node.isConnected),'one completion should keep unrelated rows');
    assert.equal(await page.locator('.td-row').count(),3);
    assert.equal(await page.locator('.task-filters [data-filter=completed] span').textContent(),'1');
    assert.equal(await page.locator('#taskForm [name=title]').inputValue(),'Unsaved draft');
    assert.ok(await page.locator('.task-filters .active').evaluate(node=>node===document.activeElement));
    await nav('jobs');
    await page.locator('.job-tabs [data-tab=feed]').click();
    const tabs=page.locator('.z-jobs .job-tabs');
    assert.ok(await tabs.evaluate(el=>parseFloat(getComputedStyle(el).gap)>=10));
    await page.getByText('More filters',{exact:true}).click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(errors,[]);
    console.log('PASS',width+'x'+height,'planner, roles, edits, reload, JSON export, Jobs spacing and filters');
    await context.close();
  }
}finally{await browser.close()}
