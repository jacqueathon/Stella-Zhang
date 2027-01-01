// Exercise the account editor, receipt, workspace save and directory together.
// Every HTTP request is local to the fixture and every profile is fictional.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {launchBrowser} from './dashboard-fixture.mjs';
import {openView} from './workspace-nav.mjs';
const root=resolve(import.meta.dirname,'../../dist');
const origin='http://localhost:5555';
const directory=[['Ari Example','Data Analyst','Experian'],['Jo Example','Director of Marketing','Northshore'],['Kit Example','Software Engineer','Safe Systems']].map(([name,title,company],i)=>({
  name,title,company,id:'net-'+String(i+1).padStart(24,'0'),
  kind:'speaker',topic:'Sample event',school:'',checked_on:new Date().toISOString().slice(0,10),
  source_url:'https://ics.uci.edu/event/sample-'+i+'/'
}));
const cv=['Test User','private-copy-8295@example.test','Work Experience','Marketing Communications Executive | Shoreline Services | Jan 2022 - Dec 2023',
  '• Built reports using SQL and Python.', 'Skills: SQL, Python', 'Education','Irvine Valley College'].join('\n');
function sdk(){
  const owner='owner-a';
  const session={user:{id:owner,email:'a@example.test'},access_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600};
  window.supabase={createClient:()=>({
    auth:{onAuthStateChange(cb){queueMicrotask(()=>cb('INITIAL_SESSION',session));}},
    rpc(name,payload){return {abortSignal(){return window.query({table:'rpc',name,payload});}};},
    functions:{invoke(name,opts){return window.query({table:'invoke',name,opts});}},
    from(table){
      const q={table,owner};
      return {
        select(cols,opts){q.cols=cols;q.opts=opts;return this;},
        eq(){return this;},order(){return this;},limit(){return this;},maybeSingle(){return this;},single(){return this;},filter(){return this;},
        insert(vals){q.insert=vals;return this;},update(vals){q.update=vals;return this;},
        abortSignal(){return window.query(q);},then(ok,fail){return window.query(q).then(ok,fail);}
      };
    }
  })};
}
async function serve(route){
  const url=new URL(route.request().url());
  if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
  const script=body=>route.fulfill({contentType:'text/javascript',body});
  if(url.pathname==='/account/config.mjs')return script("export const projectUrl=location.origin,publicKey='sb_publishable_fixture';");
  if(url.pathname==='/account/supabase.js')return script('('+sdk.toString()+')()');
  const file=resolve(root,'.'+url.pathname.replace(/\/$/,'/index.html'));
  if(!file.startsWith(root+sep))return route.abort();
  const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
  const body=await readFile(file).catch(()=>null);
  return body?route.fulfill({body,contentType:mime[extname(file)]||'application/octet-stream'}):route.fulfill({status:404,body:''});
}

async function run(browser,theme,width){
  const context=await browser.newContext({serviceWorkers:'block',offline:true,viewport:{width,height:900},reducedMotion:'reduce'});
  const errors=[],queries=[],writes=[],receipts=[];
  try{
    await context.route('**/*',serve);
    await context.addInitScript(theme=>{
      localStorage.setItem('hydrastack.appearance.v1',theme);
      window.reads=0;
      const read=File.prototype.text;
      File.prototype.text=function(){window.reads++;return read.call(this)};
    },theme);
    const page=await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror',err=>errors.push(err.message));
    await page.exposeFunction('query',q=>{
      queries.push(q);
      const ok=data=>({data,status:200,error:null});
      if(q.table==='customer_matching_consents'){receipts.push(q.insert);return ok(null);}
      if(q.table==='customer_workspaces'){
        if(q.update){writes.push(q.update);return ok({revision:2});}
        return ok(writes.length?{...writes.at(-1),revision:2}:{display_name:'Alex Rivera',career_goal:'Explore careers',career_focus:'Career exploration',skills:'Listening',revision:1});
      }
      if(q.table==='customer_resume_vault')return {...ok(null),count:0};
      if(q.table==='priority_directory')return ok(directory);
      if(q.table.startsWith('networking_'))return ok([]);
      return ok(null);
    });
    await page.goto(origin+'/account/?view=workspace');
    await page.locator('#resume-start').click();
    await page.locator('#school-file').setInputFiles({name:'example.txt',mimeType:'text/plain',buffer:Buffer.from(cv)});
    const permit=page.locator('#resume-permission');
    await permit.waitFor();
    assert.equal(await page.evaluate(()=>window.reads),0);
    assert.equal(receipts.length,0);
    await permit.check();
    await page.locator('#resume-continue').click();
    const choices=page.locator('#school-options');
    const role=choices.getByRole('checkbox',{name:/Add past role suggestion/});
    await role.waitFor();
    assert.equal(receipts.length,1);
    assert.equal(await page.evaluate(()=>window.reads),1);
    assert.equal(await choices.locator(':checked').count(),0);
    if(theme==='hissy')await page.locator('#discard-resume').click();
    await role.check();
    await choices.getByRole('checkbox',{name:'Add skill SQL',exact:true}).check();
    await choices.getByRole('button',{name:'Add selected to draft'}).click();
    assert.equal(writes.length,0);
    assert.equal(await page.locator('[name=experience]').inputValue(),'Marketing Communications Executive');
    await page.getByRole('button',{name:'Save workspace'}).click();
    await page.locator('.h-nav [data-tab=people]').first().waitFor({state:'attached'});
    assert.equal(writes.length,1);
    assert.equal(writes[0].experience,'Marketing Communications Executive');
    assert.equal(writes[0].skills,'Listening, SQL');
    const skip=page.locator('[data-action=style-skip]');
    if(await skip.isVisible())await skip.click();
    await openView(page,'network');
    await page.locator('#contactResults .contact-card:visible').first().waitFor();
    const topics=page.locator('[data-network-topics] [data-action=network-topic]');
    await topics.filter({hasText:/Marketing/i}).click();
    const cards=page.locator('#contactResults .contact-card:visible');
    assert.deepEqual(await cards.locator('.contact-name').allInnerTexts(),['Jo Example']);
    await topics.filter({hasText:/SQL/i}).click();
    assert.deepEqual(await cards.locator('.contact-name').allInnerTexts(),['Ari Example']);
    await cards.locator('[data-action=person]').click();
    assert.match(await page.locator('[data-contact-cue]').innerText(),/SQL/i);
    assert.doesNotMatch(JSON.stringify(queries),/private-copy-8295|example\.txt|Shoreline Services|Python|Irvine Valley College|member_network_plan|atlas-people-v2/i);
    assert.deepEqual(errors,[]);
    console.log('PASS',theme,width,'matching consent → one file read → explicit review → save → dashboard → Network');
  }finally{await context.close();}
}

const browser=await launchBrowser();
try{
  for(const width of [390,1360])for(const theme of ['standard','hissy'])await run(browser,theme,width);
}finally{await browser.close();}
