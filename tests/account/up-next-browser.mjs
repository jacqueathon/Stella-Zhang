// Use the same offline Chrome setup as connected-role-browser.mjs.
import assert from 'node:assert/strict';
import {launchBrowser,serveDashboard} from './dashboard-fixture.mjs';
import {openView} from './workspace-nav.mjs';

const origin='https://progress.test';
const setup=`
  const key='hydra-stack-demo-v1:account-continuity';
  const url='https://jobs.lever.co/sample/42?unit=finance&location=CA';
  const id='posting:'+url;
  const leads={[id]:{type:'job',stage:'In progress',application:'Interviewing',
    savedAt:'2026-12-20T12:00:00Z',notes:'Prepare two examples for the interview',
    posting:{company:'TTM Technologies',title:'Financial Analyst',url}}};
  const task={id:'second',title:'Read the annual report',due:'',priority:'Medium',
    createdAt:'2026-12-20T12:00:00Z',completed:false};
  const tasks=[task,{...task,id:'done',title:'Review the job description',completed:true}];
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({profile:{id:'account-continuity'},leads,tasks}));
  await mountCustomer('continuity',{display_name:'Alex Rivera',career_goal:'Financial analyst',
    career_focus:'Finance & business',skills:'SQL, Excel, Tableau'},false,async()=>({data:{rows:[],total:0}}));
`;

const widget='.fy-feature .task-widget';
const title='Prepare two examples for the interview';
const browser=await launchBrowser();
try{
  for(const [width,height,hissy] of [[1366,960,false],[390,844,false],[1366,960,true],[390,844,true]]){
    const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
    if(hissy)await context.addInitScript(()=>localStorage.setItem('hydrastack.appearance.v1','hissy'));
    await serveDashboard(context,origin,setup);
    const errors=[];
    async function visit(){
      const page=await context.newPage();
      page.setDefaultTimeout(8000);
      page.on('pageerror',err=>errors.push(err.message));
      await page.goto(origin+'/account/index.html');
      await page.locator(widget).waitFor();
      const skip=page.locator('[data-action=style-skip]');
      if(await skip.isVisible())await skip.click();
      return page;
    }

    const page=await visit();
    const next=page.locator(widget);
    const filter=page.locator('.task-filters .active');
    const openList=()=>next.locator('[data-view=tasks]').click();
    await openList();
    await page.locator('[data-filter=completed]').click();
    await openView(page,'home');
    await page.locator('.fy [data-tool=plan]').click();
    const planner=page.locator('#task-planner');
    await planner.getByRole('button',{name:/^Review Financial Analyst —/}).click();
    await planner.locator('[name=title]').fill(title);
    await planner.locator('[name=due]').fill(await page.evaluate(()=>new Date().toLocaleDateString('sv-SE')));
    await planner.locator('[type=submit]').click();
    await next.getByText(title).waitFor({state:'attached'});
    await page.locator('#modal button[data-action=close]').first().click();
    const link=next.locator('[data-action=open-saved]');
    if(hissy){
      assert.equal(await link.count(),0);
      await openList();
      await filter.waitFor();
      assert.equal(await filter.getAttribute('data-filter'),'completed');
    }else{
      assert.equal(await link.getAttribute('data-id'),'posting:https://jobs.lever.co/sample/42?unit=finance&location=CA');
      const first=await next.locator('input').getAttribute('data-task-toggle');
      await openList();
      await filter.waitFor();
      assert.equal(await filter.getAttribute('data-filter'),'open');
      assert.equal(await page.locator('#todo .td-title:focus').getAttribute('data-id'),first);
      await page.locator('#todo .td-link').click();
      await page.locator('[data-saved-id] .cr-open').click();
      await page.locator('#modal .cr-follow').getByText(title,{exact:true}).waitFor();
      await page.keyboard.press('Escape');
      await openView(page,'home');
      const other=await visit();
      const otherInput=other.locator(widget+' input');
      const tools=await page.locator('.fy-shortcuts').elementHandle();
      await page.bringToFront();
      await next.locator('input').focus();
      await page.keyboard.press('Space');
      await next.locator('input[data-task-toggle=second]:focus').waitFor({state:'attached'});
      assert.ok(await tools.evaluate(el=>el.isConnected),'Keep the surrounding dashboard mounted');
      await other.bringToFront();
      await other.locator(widget+' input[data-task-toggle=second]').waitFor({state:'attached'});
      // Leave a manual draft open while the other tab completes the last task.
      await page.locator('.fy [data-tool=plan]').click();
      await planner.locator('[data-plan=add]').click();
      const draft=planner.locator('[name=title]');
      await draft.fill('Unsaved notes');
      await other.bringToFront();
      await otherInput.focus();
      await other.keyboard.press('Space');
      await other.locator('.fy-default button:focus').waitFor();
      await page.bringToFront();
      assert.equal(await draft.inputValue(),'Unsaved notes');
      await planner.locator('[data-plan=cancel]').click();
      await page.locator('#modal button[data-action=close]').first().click();
      // Only the saved job changes in the other tab. Refresh the fallback with no task edits.
      await page.locator('.fy-default [data-action=open-saved]').waitFor();
      await other.locator('.fy-default [data-action=open-saved]').click();
      await other.locator('[data-saved-id] [data-stage]').selectOption('Completed');
      await page.bringToFront();
      await page.locator('.fy-default [data-view=profile]').waitFor();
    }
    assert.deepEqual(errors,[]);
    await context.close();
    console.log('Verified Up next',width,hissy?'Hissy':'Standard');
  }
}finally{await browser.close();}
