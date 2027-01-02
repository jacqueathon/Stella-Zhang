// Run with node tests/account/network-journey-browser.mjs after building dist.
// All account data is synthetic. Every request is fulfilled locally or blocked.
// Both source and built dashboards include the same static recruiter snapshot.
// A route override for /data.mjs would only affect the unbundled dashboard.
import {people as snapshot} from '../../dist/data.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {extname,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const playwright=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE_URL||createRequire(import.meta.url).resolve('playwright')).href);
const root=resolve(import.meta.dirname,'../../dist');
const origin='http://localhost:5555';
const day=offset=>new Date(Date.now()-offset*86400000).toISOString().slice(0,10);
const directory=Array.from({length:16},(_,i)=>({
  id:'net-'+(i+1).toString(16).padStart(24,'0'),name:'Sample '+String(i+1).padStart(2,'0'),
  title:i===15?'Treasury Specialist':i%2?'Marketing Manager':'Marketing Analyst',
  company:i===15?'SpaceX':i===14?'Rockwell Automation':'Company '+(i+1),topic:'Test programme',school:'',kind:'speaker',checked_on:day(0),
  source_url:'https://ics.uci.edu/event/sample-'+i+'/',
  linkedin_url:i%4===0||i===1?'https://www.linkedin.com/in/sample-'+i:null
}));
const archive={name:'Archived Speaker',title:'Sales Associate',company:'Past Company',topic:'Past programme',
  event_date:day(5),checked_on:day(0),source_url:'https://ics.uci.edu/event/archive/',linkedin_url:null};
const reviewed={id:'net-'+'b'.repeat(24),name:'Example Portfolio',title:'Product Designer',company:'Sample Studio',
  topic:'Public portfolio',kind:'portfolio',event_date:null,checked_on:day(0),
  source_url:'https://github.com/example',linkedin_url:'https://www.linkedin.com/in/example'};
const role={id:'net-'+'c'.repeat(24),name:'Talia Brightfield',title:'Marketing Analytics Manager',
  company:'Example Orchid Labs',city:'Irvine',linkedin_url:'https://www.linkedin.com/in/fixture-orchid',
  source_url:'https://example.org/team',checked_on:day(0),expires_at:new Date(Date.now()+86400000).toISOString(),
  executive:false,uci_graduate:false,scope_urls:[]};
// An existing directory card owns this profile. A conflicting label must not replace it.
const duplicate={...role,id:'net-'+'d'.repeat(24),name:'Conflicting Alias',linkedin_url:directory[0].linkedin_url};

function sdk(){
  const user={id:'synthetic-owner',email:'sample@example.test'};
  const session={user,access_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600};
  window.supabase={createClient:()=>({
    auth:{onAuthStateChange(cb){queueMicrotask(()=>cb('INITIAL_SESSION',session))}},
    from(table){return {
      select(){return this},eq(){return this},order(){return this},limit(){return this},
      maybeSingle(){return this},
      async abortSignal(){
        window.readTables.push(table);
        if(window.fixtures[table]===null)return {data:null,error:{code:'PGRST205'},status:404};
        return {data:window.fixtures[table]??[],error:null,status:200};
      },
      then(resolve,reject){return this.abortSignal().then(resolve,reject)}
    }},
    rpc(){return {async abortSignal(){return {data:null}}}}
  })};
}
async function respond(route){
  const url=new URL(route.request().url());
  if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
  const script=body=>route.fulfill({contentType:'text/javascript',body});
  if(url.pathname==='/account/config.mjs')return script("export const projectUrl='http://localhost:5555';export const publicKey='sb_publishable_fixture';");
  if(url.pathname==='/account/supabase.js')return script('('+sdk.toString()+')()');
  const file=resolve(root,'.'+url.pathname.replace(/\/$/,'/index.html'));
  if(!file.startsWith(root+sep))return route.abort();
  const mime={'.png':'image/png','.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
  const body=await readFile(file).catch(()=>null);
  return body?route.fulfill({body,contentType:mime[extname(file)]||'application/octet-stream'}):route.fulfill({status:404,body:''});
}

async function run(browser,viewport,theme,hasReviewed=true,hasRoles=true){
  const hissy=theme==='hissy', context=await browser.newContext({serviceWorkers:'block',offline:true,viewport,reducedMotion:'reduce'});
  const errors=[];
  try{
    await context.route('**/*',respond);
    await context.addInitScript(({theme,fixtures})=>{
      localStorage.setItem('hydrastack.appearance.v1',theme);
      window.fixtures=fixtures;
      window.readTables=[];
    },{theme,fixtures:{
      customer_workspaces:{display_name:'Test User',career_goal:'Marketing',career_focus:'Marketing & growth',
        target_roles:'Marketing Analyst',preferred_location:'Irvine',skills:'SQL',revision:'1'},
      priority_directory:directory,networking_discovery_events:[archive],networking_reviewed_profiles:hasReviewed?[reviewed]:null,
      networking_role_contacts:hasRoles?[role,duplicate]:null
    }});
    const page=await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror',error=>errors.push(error.message));
    const cards=page.locator('#contactResults .contact-card:visible');
    const more=page.locator('#moreContacts');
    const search=page.locator('[data-search=people]:visible');
    const shortcut=filter=>page.locator('[data-action=discover-shortcut][data-filter="'+filter+'"]');
    const layout=view=>page.locator('[data-action=contact-view][data-view="'+view+'"]').click();
    const tab=tab=>page.locator('.network-tabs [data-tab="'+tab+'"]').click();
    const discover=page.locator('#discoverPeople');
    const results=discover.locator('.nd-card');
    const checkWidth=async step=>{
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,step+' overflows');
    };
    await page.goto(origin+'/account/');
    await page.locator('[data-action=nav][data-view=network]:visible').first().click();
    await cards.nth(5).waitFor();
    const total=snapshot.length+directory.length+Number(hasReviewed)+Number(hasRoles);
    const profile=hasReviewed?reviewed:directory[0];
    assert.equal(await cards.count(),hissy?6:total);
    assert.equal(await page.locator('[data-action=discover-shortcut]').count(),hissy?2:0);
    assert.equal(await more.count(),hissy?1:0);
    await checkWidth('Priority');
    if(hissy){
      assert.equal(await page.locator('#contactResultStatus').innerText(),'Showing 6 of '+total+' contacts');
      assert.equal(await cards.filter({hasText:'Treasury'}).count(),0);
      await more.click();
      assert.equal(await cards.count(),12);
      assert.equal(await cards.filter({hasText:'Treasury'}).count(),0);
      await checkWidth('More contacts');
    }
    await search.fill('Rockwell Automation');
    const logo=cards.locator('.contact-identity .company-mark-image');
    await logo.scrollIntoViewIfNeeded();
    await logo.evaluate(image=>image.decode());
    assert.equal(await logo.getAttribute('src'),'/discovery-logos/rockwell-automation.png');
    await search.fill('Treasury');
    await cards.filter({hasText:'Sample 16'}).waitFor();
    const mark=cards.locator('.contact-identity .company-mark');
    assert.equal(await mark.getAttribute('data-logo-domain'),'spacex.com');
    // The offline fixture blocks external favicons. The fallback remains available.
    assert.equal(await mark.locator('.company-initials').textContent(),'S');
    assert.equal(await cards.count(),1);
    assert.equal(await more.isVisible(),false);
    await cards.locator('[data-action=person]').click();
    const note=await page.locator('#followupDraft').inputValue();
    assert.match(note,/Treasury Specialist/);
    assert.doesNotMatch(note,/talent acquisition|recruiting|graduation/i);
    await page.keyboard.press('Escape');
    await search.fill(profile.name);
    await cards.locator('a[href="'+profile.linkedin_url+'"]').waitFor();
    assert.equal(await cards.count(),1);
    await search.fill('Orchid Irvine Marketing');
    assert.equal(await cards.count(),Number(hasRoles));
    if(hasRoles){
      await cards.locator('a[href="'+role.linkedin_url+'"]').waitFor();
      assert.equal(await cards.locator('.contact-name').innerText(),role.name);
      assert.match(await cards.innerText(),/Profile overlap · marketing/i);
      assert.equal(await cards.locator('[data-action=person]').getAttribute('data-id'),role.id);
      await checkWidth('Matched role');
    }
    await search.fill(duplicate.name);
    assert.equal(await cards.count(),0);
    await search.fill(directory[0].name);
    await cards.locator('a[href="'+directory[0].linkedin_url+'"]').waitFor();
    assert.equal(await cards.locator('[data-action=person]').getAttribute('data-id'),directory[0].id);
    await search.fill('');
    assert.equal(await cards.count(),hissy?6:total);
    if(hissy){
      for(let shown=6;shown<total;shown+=6)await more.click();
      assert.equal(await cards.count(),total);
      assert.equal(await more.isVisible(),false);
      assert.equal(new Set(await cards.locator('.contact-name').allInnerTexts()).size,total);
    }
    await layout('map');
    await page.locator('#contactMap').waitFor();
    assert.equal(await cards.count(),0);
    assert.equal(await more.isVisible(),false);
    await checkWidth('Mind map');
    // This context requests reduced motion in both themes.
    assert.equal(await page.locator('.netmap-depth').count(),0);
    const zoom=page.locator('.netmap-zoom');
    assert.equal(await zoom.isVisible(),hissy);
    assert.equal(await page.locator('[data-view=city]').count(),0);
    if(hissy){
      const readout=zoom.locator('[data-zoom=reset]');
      const initial=await readout.innerText();
      const canvas=page.locator('.netmap-canvas');
      const profile=canvas.locator('.netmap-you-name');
      const nameInMap=()=>profile.evaluate(el=>{
        const name=el.getBoundingClientRect(),map=el.closest('.netmap-canvas').getBoundingClientRect();
        return {x:name.x-map.x,y:name.y-map.y,width:name.width,height:name.height};
      });
      const startName=await nameInMap();
      const checkCentre=async()=>{
        const name=await nameInMap();
        for(const field of ['x','y','width','height'])assert.ok(Math.abs(name[field]-startName[field])<1,field);
        const bounds=await canvas.boundingBox();
        const badge=await canvas.locator('.netmap-you-badge').boundingBox();
        assert.ok(Math.abs(badge.x+badge.width/2-bounds.x-bounds.width/2)<1);
        assert.ok(Math.abs(badge.y+badge.height/2-bounds.y-bounds.height/2)<1);
      };
      await checkCentre();
      await canvas.scrollIntoViewIfNeeded();
      const pan=async(x,y)=>{
        await page.mouse.move(x,y);
        await page.mouse.down();
        await page.mouse.move(x+44,y+15,{steps:5});
        await page.mouse.up();
        await checkCentre();
      };
      const stage=canvas.locator('.netmap-stage');
      const original=await stage.boundingBox();
      const label=await profile.boundingBox();
      await pan(label.x+4,label.y+4);
      assert.equal((await stage.boundingBox()).x,original.x);
      const box=await canvas.boundingBox();
      await pan(box.x+12,box.y+60);
      assert.ok(Math.abs((await stage.boundingBox()).x-original.x-44)<1);
      await canvas.dispatchEvent('wheel',{deltaY:-160,clientX:35,clientY:90});
      assert.ok(parseInt(await readout.innerText())>parseInt(initial));
      await checkCentre();
      await canvas.dispatchEvent('wheel',{deltaY:160,clientX:290,clientY:300});
      await checkCentre();
      await zoom.locator('[data-zoom=in]').click();
      await checkCentre();
      assert.ok(parseInt(await readout.innerText())>parseInt(initial));
      await zoom.locator('[data-zoom=out]').click();
      assert.equal(await readout.innerText(),initial);
      await readout.click();
      await checkCentre();
      assert.ok(Math.abs((await stage.boundingBox()).x-original.x)<1);
    }
    const industry=page.locator('.netmap-branch.is-collapsed').first();
    await industry.click();
    await page.locator('.netmap-person').first().click();
    await page.locator('.netmap-card').first().waitFor();
    await layout('cards');
    await cards.first().waitFor();
    assert.equal(await cards.count(),total);
    assert.equal(await page.evaluate(()=>window.readTables.includes('networking_discovery_events')),false);

    if(hissy)await shortcut('direct').click();
    else await tab('discover');
    await discover.locator('.nd-note').filter({hasText:'Past programmes show'}).waitFor();
    assert.equal(await discover.locator('[name=direct]').isChecked(),hissy);
    if(hissy){
      assert.equal(await results.count(),directory.filter(p=>p.linkedin_url).length+Number(hasReviewed)+Number(hasRoles));
      assert.equal(await results.locator('a[href="'+role.linkedin_url+'"]').count(),Number(hasRoles));
      assert.equal(await results.locator('a[href^="https://www.linkedin.com/in/"]').count(),await results.count());
      await checkWidth('Direct profiles');
      await tab('people');
      await shortcut('peer').click();
      await results.first().waitFor();
      assert.equal(await discover.locator('[name=direct]').isChecked(),false);
      assert.equal(await discover.locator('[name=level]').inputValue(),'Practitioners');
      // Eight marketing analysts, one treasury specialist, the archived associate
      // and (when available) the reviewed designer.
      const peerCount=10+Number(hasReviewed);
      assert.equal(await results.count(),peerCount);
      assert.equal(await results.locator('.nd-tags').filter({hasText:'Practitioners'}).count(),peerCount);
      await checkWidth('Practitioners');
    }
    const query=discover.locator('[name=query]');
    await query.fill(profile.name);
    await results.locator('a[href="'+profile.linkedin_url+'"]').waitFor();
    assert.equal(await results.count(),1);
    await query.fill(archive.name);
    await results.filter({hasText:'Role at event'}).waitFor();
    assert.equal(await results.count(),1);
    assert.equal(await page.evaluate(()=>window.readTables.filter(t=>t==='networking_discovery_events').length),1);
    assert.equal(await page.evaluate(()=>window.readTables.filter(t=>t==='networking_reviewed_profiles').length),1);
    assert.equal(await page.evaluate(()=>window.readTables.filter(t=>t==='networking_role_contacts').length),1);
    await checkWidth('Discover');
    assert.deepEqual(errors,[]);
  }catch(error){
    throw new Error(theme+' '+viewport.width+'px '+error.message+' '+errors.join(', '),{cause:error});
  }finally{await context.close()}
}

const browser=await (playwright.chromium||playwright.default.chromium).launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH,headless:true});
try{
  for(const viewport of [{width:1360,height:900},{width:390,height:844}]){
    for(const theme of ['hissy','standard'])await run(browser,viewport,theme);
  }
  await run(browser,{width:390,height:844},'hissy',false);
  await run(browser,{width:390,height:844},'hissy',true,false);
}finally{await browser.close()}
