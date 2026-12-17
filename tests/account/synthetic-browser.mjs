// Run with PLAYWRIGHT_MODULE_URL and PLAYWRIGHT_BROWSERS_PATH, or an installed Playwright package.
// Mock account service; exercises the real static entry, workspace form and dashboard in Chromium.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE_URL ? pathToFileURL(process.env.PLAYWRIGHT_MODULE_URL).href : 'playwright');
const root = resolve(import.meta.dirname, '../../dist');
const rows = new Map();
const mockSdk = `window.supabase = {createClient() {
  const owner = localStorage.getItem('synthetic-owner') || 'a';
  const identity = {id: owner, email: owner+'@example.test'};
  const session = {user: identity, access_token: 'test-'+owner, expires_at: Math.floor(Date.now()/1000)+3600};
  function request(method, values) {
    return {eq(){return this},select(){return this},async maybeSingle(){
      const response = await fetch('/__rows?owner='+encodeURIComponent(owner),
        {method,headers:{'content-type':'application/json'},body:method==='GET'?undefined:JSON.stringify(values)});
      return {data:await response.json(),status:response.status,error:null};
    }};
  }
  return {auth:{onAuthStateChange(cb){queueMicrotask(()=>cb('INITIAL_SESSION',session))}},
    from(){return {select(){return request('GET')},insert(v){return request('POST',v)},update(v){return request('PATCH',v)}}}};
}};`;
const server = createServer(async (req,res) => {
  if(req.url.startsWith('/__rows')) {
    const id = new URL(req.url,'http://localhost').searchParams.get('owner');
    if(req.method === 'GET') return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(rows.get(id)||null));
    let body=''; for await (const part of req) body += part;
    const previous = rows.get(id);
    const revision = String(Number(previous?.revision||0)+1);
    rows.set(id,{...JSON.parse(body),revision});
    return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({revision}));
  }
  if(req.url === '/account/config.mjs') return res.writeHead(200,{'content-type':'text/javascript'}).end("export const projectUrl='http://localhost:PLACEHOLDER'; export const publicKey='sb_publishable_fixture';".replace('PLACEHOLDER',String(server.address().port)));
  if(req.url === '/account/supabase.js') return res.writeHead(200,{'content-type':'text/javascript'}).end(mockSdk);
  const filename = resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));
  if(!filename.startsWith(root+sep)) return res.writeHead(403).end();
  try {
    const content=await readFile(filename);
    res.writeHead(200,{'content-type':({'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml'})[extname(filename)]||'application/octet-stream'}).end(content);
  } catch {res.writeHead(404).end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url=`http://127.0.0.1:${server.address().port}/account/`;
let browser;
try {
  browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL});
  for(const [width,height] of [[1440,900],[390,844]]) {
    const a=await browser.newContext({viewport:{width,height}});
    const requests=[];
    const posting={id:17,title:'Marketing Associate',location:{name:'Irvine, CA'},
      absolute_url:'https://job-boards.greenhouse.io/figma/jobs/17'};
    await a.route('https://boards-api.greenhouse.io/**',route=>{
      const path=new URL(route.request().url()).pathname;
      requests.push(path);
      const json=path.endsWith('/figma/jobs/17') ? {...posting,content:'Plan marketing campaigns.'}
        : {jobs:path.endsWith('/figma/jobs')?[posting]:[]};
      return route.fulfill({json,headers:{'access-control-allow-origin':'*'}});
    });
    await a.addInitScript(()=>localStorage.setItem('synthetic-owner','a'));
    const first=await a.newPage(); await first.goto(url);
    await first.getByText('Your workspace is empty').waitFor();
    await first.getByLabel('Your name').fill('Alex Synthetic');
    await first.getByLabel('Career goal').fill('Marketing');
    await first.getByLabel('Career focus').selectOption({label:'Marketing & growth'});
    await first.getByLabel('Skills (comma separated)').fill('Marketing, Campaigns');
    await first.getByLabel('Preferred location').selectOption({label:'Orange County'});
    await first.getByLabel('Graduation month (optional)').fill('2027-08');
    await first.getByRole('button',{name:'Save workspace'}).click();
    await first.locator('.home-jobs').getByText('Assistant Brand Manager', {exact:false}).waitFor();
    assert.match(await first.locator('.home-jobs').innerText(),/overlaps with your profile/);
    assert.equal(requests.length,0);
    await first.getByRole('button',{name:'Find matching jobs'}).click();
    const results=first.locator('#live-careers');
    await results.getByText('Marketing Associate',{exact:true}).waitFor();
    assert.equal(requests.length,11);
    assert.equal(requests.at(-1),'/v1/boards/figma/jobs/17');
    assert.equal(await results.getByRole('link').getAttribute('href'),posting.absolute_url);
    assert.match(await results.innerText(),/Skills mentioned: marketing, campaigns/i);
    const second=await browser.newContext({viewport:{width,height}});
    await second.addInitScript(()=>localStorage.setItem('synthetic-owner','a'));
    const reload=await second.newPage(); await reload.goto(url);
    await reload.locator('.home-jobs').getByText('Assistant Brand Manager',{exact:false}).waitFor();
    const b=await browser.newContext({viewport:{width,height}});
    await b.addInitScript(()=>localStorage.setItem('synthetic-owner','b'));
    const other=await b.newPage(); await other.goto(url);
    await other.getByText('Your workspace is empty').waitFor();
    assert.equal(rows.has('b'),false);
    assert.equal(await other.getByLabel('Skills (comma separated)').inputValue(),'');
    await other.getByLabel('Your name').fill('Blair Synthetic');
    await other.getByLabel('Career goal').fill('Finance');
    await other.getByLabel('Career focus').selectOption({label:'Finance & business'});
    await other.getByLabel('Skills (comma separated)').fill('Finance, Excel, Forecasting');
    await other.getByRole('button',{name:'Save workspace'}).click();
    await other.locator('.home-jobs .card').first().waitFor();
    assert.notEqual(await other.locator('.home-jobs h3').first().innerText(),
      await first.locator('.home-jobs h3').first().innerText());
    assert.match(await first.locator('.home-jobs').innerText(),/Assistant Brand Manager/);
    assert.notEqual(rows.get('a').skills,rows.get('b').skills);
    assert.match(await first.locator('.home-jobs').innerText(),/Snapshot/);
    assert.equal(await first.evaluate('document.documentElement.scrollWidth <= innerWidth'),true);
    console.log('PASS',width+'x'+height,'on-demand search, posting verification, A/B personalized ranking, A cross-context reload, B isolation, source date, layout');
    await a.close(); await second.close(); await b.close();
    rows.clear();
  }
} finally {await browser?.close(); await new Promise(ok=>server.close(ok));}
