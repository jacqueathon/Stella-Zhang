// Use an isolated account and a fixed date so the homepage never depends on the host clock.
import assert from 'node:assert/strict';
import {launchBrowser, serveDashboard} from './dashboard-fixture.mjs';
import {openView} from './workspace-nav.mjs';

const origin = 'https://calendar.test';
const setup = `
  localStorage.setItem('hydra-stack-demo-v1:account-calendar',JSON.stringify({
    profile:{id:'account-calendar'}, leads:{}, tasks:[],
    customEvents:[{id:'my-event-panel',title:'Student panel',date:'2027-01-05',venue:'The library'},
      {id:'my-event-past',title:'Previous panel',date:'2026-12-31'}]
  }));
  await mountCustomer('calendar',{display_name:'Alex Rivera',career_goal:'Analyst',
    career_focus:'Finance & business',skills:'SQL, Excel'},false,async()=>({data:{rows:[],total:0}}));
`;
const browser = await launchBrowser();
try {
  for (const theme of ['standard','hissy']) for (const width of [1366,390,320]) {
    const context = await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
    await context.addInitScript(value=>localStorage.setItem('hydrastack.appearance.v1',value),theme);
    await serveDashboard(context,origin,setup);
    const page = await context.newPage();
    page.setDefaultTimeout(5500);
    const errors = [];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    await page.clock.setFixedTime(new Date('2027-01-01T12:00:00Z'));
    await page.goto(origin+'/account/index.html');
    const panel = page.getByRole('region',{name:'Upcoming events'});
    await panel.waitFor();
    const skip = page.locator('[data-action=style-skip]');
    if (await skip.isVisible()) await skip.click();
    const rows = panel.locator('[data-action=event-dossier]');
    assert.equal(await rows.count(),3);
    assert.equal(await page.locator('.home-jobs').count(),0);
    assert.match(await rows.first().innerText(),/Student panel/);
    assert.doesNotMatch(await panel.innerText(),/Previous panel|Archived matches/);
    assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth+1),true);
    if(process.env.JOURNEY_SHOTS) await panel.screenshot({path:process.env.JOURNEY_SHOTS+'/'+theme+width+'-events.png'});
    const more = page.locator('.fy-more');
    for (const selector of ['.fy-styles','.fy-events','.fy-people']) {
      await more.locator(selector).click();
    }
    const headings = more.locator('.style-card h3, .dossier-teaser h3');
    assert.equal(await headings.count(),2);
    await page.evaluate(async()=>{ await document.fonts.ready; });
    if (theme === 'hissy') {
      const fonts = await more.locator('h3, .facts, .eyebrow, .btn, summary, .fy-row span').evaluateAll(
        nodes=>nodes.map(node=>getComputedStyle(node).fontFamily));
      for (const family of fonts) assert.match(family,/^HSNunito/);
      assert.ok(await page.evaluate(()=>[400,700].every(weight=>document.fonts.check(weight+' 16px HSNunito'))));
    } else {
      for (const family of await headings.evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).fontFamily))) {
        assert.doesNotMatch(family,/HSNunito/);
      }
    }
    assert.ok(await more.evaluate(el=>el.scrollWidth<=el.clientWidth));
    await rows.first().click();
    await page.locator('#dossierTitle').filter({hasText:'Student panel'}).waitFor();
    await openView(page,'home');
    await panel.getByRole('button',{name:'View all events'}).click();
    await page.locator('#eventResults').waitFor();
    await openView(page,'jobs');
    await page.locator('.job-tabs [data-tab=jobs]').click();
    await page.locator('#jobSearch').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS',theme,width);
    await context.close();
  }
} finally { await browser.close(); }
