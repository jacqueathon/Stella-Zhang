import {escapeHtml as esc} from './core.mjs';

// Limit requests to live pilot jobs. The database independently gates each release.
const pilot=new Set(['Action Property Management','Anduril Industries','DoorDash','Figma',
  'Hadrian','Reddit','Rocket Lab','Scale AI','SpaceX','True Anomaly']);
export function hydraIntel(employer){
  return pilot.has(employer)?`<hydra-intel hidden employer="${esc(employer)}"></hydra-intel>`:'';
}

const day=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const count=new Intl.NumberFormat('en-GB');
const text=v=>typeof v==='string'&&v.trim().length>0;
const number=v=>Number.isSafeInteger(v)&&v>=0&&v<10000000;
const maxAge=36*3600000;

function citation(f,now){
  if(!text(f?.fact)||!text(f.source_type)||!text(f.url)||!text(f.date))return '';
  const time=Date.parse(f.date);
  if(!Number.isFinite(time)||time>now||new Date(time).toISOString().slice(0,10)!==f.date)return '';
  if(!/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>\\]+$/i.test(f.url))return '';
  return `<li><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.source_type)}<svg aria-hidden="true" width="13" height="13" viewBox="0 0 16 16"><path d="M3 13 13 3M4 3h9v9" stroke="currentColor" stroke-width="1.7" fill="none"/></svg></a>
    <time datetime="${esc(f.date)}">${day.format(time)}</time><p>${esc(f.fact)}</p></li>`;
}

export function briefMarkup(row,employer,now=Date.now()){
  if(!pilot.has(employer)||row?.employer!==employer||!text(row.hiring_at))return '';
  const at=Date.parse(row.hiring_at);
  if(!Number.isFinite(at)||at>now||now-at>=maxAge)return '';
  const {openings,departments,facts,question,context,hypothesis,alternative}=row;
  if(!number(openings)||!departments||typeof departments!=='object'||Array.isArray(departments))return '';
  const groups=Object.entries(departments);
  if(groups.some(([key,n])=>!text(key)||!number(n))||groups.reduce((sum,[,n])=>sum+n,0)!==openings)return '';
  if(!text(question)||!text(context)||!Array.isArray(facts)||facts.length<1||facts.length>2)return '';
  const items=facts.map(f=>citation(f,now));
  if(items.some(s=>!s)||new Set(facts.map(f=>f.url)).size!==items.length)return '';
  const paired=text(hypothesis)&&text(alternative);
  if(!paired&&(hypothesis!=null||alternative!=null))return '';

  const tags=groups.filter(([key,n])=>n&&key!=='unknown').sort((a,b)=>b[1]-a[1]).slice(0,3);
  if(departments.unknown)tags.push(['unclassified',departments.unknown]);
  const total=count.format(openings)+' '+(openings===1?'listing':'listings');
  return `<details><summary>
    <span><strong>Hydra Intel</strong> · ${esc(employer)}</span>
    <span class="hint">${total} tracked · ${day.format(at)} UTC</span>
  </summary>
  <div class="body">
    <h4>Company updates</h4><ul>${items.join('')}</ul>
    <p class="context">${esc(context)}</p>
    <h4>Hiring across the company</h4>
    <p>HydraStack tracked ${total} on ${day.format(at)} UTC. We group listings by job title and show the three largest groups where available.</p>
    <div class="tags">${tags.map(([k,n])=>`<span>${esc(k)} <b>${count.format(n)}</b></span>`).join('')}</div>
    ${paired?`<h4>Two possible explanations</h4>
      <p>These possibilities concern hiring across teams. They may not apply to this vacancy.</p>
      <ol><li>${esc(hypothesis)}</li><li>${esc(alternative)}</li></ol>`:''}
    <div class="ask"><h4>A question for the team</h4><p>${esc(question)}</p></div>
  </div></details>`;
}

// Keep the disclosure independent of the outer job card's summary styles and handlers.
const css=`<style>
  :host{display:block;min-width:0;margin:10px 0 18px;overflow-wrap:anywhere;
    font-family:var(--hs-face,inherit);color:var(--ink,#172744);text-align:left}
  :host([hidden]){display:none}
  details{border:1px solid var(--edge,#c8d8ef);border-radius:15px;background:white;
    box-shadow:var(--hs-shadow,none);font-size:15px;font-weight:400;line-height:1.5;letter-spacing:0}
  summary{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;
    align-items:center;background:var(--soft,#eef5ff);cursor:pointer;padding:13px 16px;
    list-style:none;border-radius:14px;font-size:16px}
  summary::-webkit-details-marker{display:none}
  summary:focus-visible,a:focus-visible{outline:3px solid #2457c6;outline-offset:2px}
  summary:hover{background:#e0edff}
  summary strong{font-weight:800;color:#234baf}
  summary:after{content:'';border:solid #234baf;border-width:0 2px 2px 0;width:8px;height:8px;
    transform:rotate(45deg);margin:0 4px;grid-area:1/2/3/3}
  [open] summary{border-radius:14px 14px 0 0}
  [open] summary:after{transform:rotate(225deg)}
  .hint,time{font-size:13px;color:#465c79}
  .body{padding:16px}
  h4{font:inherit;font-size:16px;font-weight:800;margin:18px 0 6px}
  h4:first-child,p,ul{margin:0}
  ul{list-style:none;padding:0}
  a{font-size:14px;font-weight:700;text-underline-offset:3px;color:#2149a2;margin-right:10px}
  a svg{margin-left:4px;vertical-align:-1px}
  time{white-space:nowrap}
  li p, .ask p{margin-top:4px}
  li+li{margin-top:12px}
  .context{margin-top:12px;border-left:3px solid #b9cdf2;padding-left:12px;color:#405875}
  .tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}
  .tags span{font-size:13px;border:1px solid #dbe4f3;border-radius:10px;padding:4px 9px}
  .tags span:first-letter{text-transform:uppercase}
  .tags b{margin-left:3px;font-variant-numeric:tabular-nums}
  ol{padding-left:22px;margin:8px 0 0}
  ol li::marker{font-weight:700;color:#234baf}
  .ask{background:#f1f6ff;padding:13px;border-radius:12px;margin-top:17px}
  .ask h4{font-size:14px;color:#234baf}
</style>`;

let session;
export function configureHydraIntel(read){
  session?.controller.abort();
  session=typeof read==='function'?{read,controller:new AbortController()}:null;
  for(const el of globalThis.document?.querySelectorAll?.('hydra-intel')||[])el.reset();
}

// Coalesce both themes and both job views. Never persist a brief or send job or profile data.
async function lookup(ctx,employer){
  const now=Date.now();
  if(!ctx.pending||now>=ctx.expires){
    ctx.expires=now+120000;
    const signal=AbortSignal.any([ctx.controller.signal,AbortSignal.timeout(8000)]);
    ctx.pending=Promise.resolve().then(()=>ctx.read(signal)).then(rows=>{
      if(signal.aborted||!Array.isArray(rows))throw Error('Intel unavailable');
      return rows;
    }).catch(()=>{ctx.expires=Date.now()+10000;return [];});
  }
  const matches=(await ctx.pending).filter(row=>row?.employer===employer);
  return matches.length===1?matches[0]:null;
}

if(typeof customElements!=='undefined'&&!customElements.get('hydra-intel')){
  customElements.define('hydra-intel',class extends HTMLElement{
    constructor(){
      super();
      this.attachShadow({mode:'open'});
      this.toggle=()=>this.reset();
    }
    connectedCallback(){
      this.panel=this.closest('details');
      this.panel?.addEventListener('toggle',this.toggle);
      this.reset();
    }
    disconnectedCallback(){
      this.panel?.removeEventListener('toggle',this.toggle);
      this.clear();
    }
    clear(){
      clearTimeout(this.expiry);
      this.ticket=null;
      this.hidden=true;
      this.shadowRoot.replaceChildren();
    }
    async reset(expand=false){
      this.clear();
      const employer=this.getAttribute('employer');
      if(!session||!this.isConnected||(this.panel&&!this.panel.open)||!pilot.has(employer))return;
      const ticket=this.ticket={};
      const ctx=session;
      const row=await lookup(ctx,employer);
      if(ticket!==this.ticket||!this.isConnected||this.getAttribute('employer')!==employer)return;
      const html=briefMarkup(row,employer);
      if(!html)return;
      this.shadowRoot.innerHTML=css+html;
      this.hidden=false;
      if(expand){
        this.shadowRoot.querySelector('details').open=true;
        this.shadowRoot.querySelector('summary').focus({preventScroll:true});
      }
      // Retire mounted data with the cache. A reader can request a fresh edition
      // without re-opening the whole job. Never poll in the background.
      const cutoff=Date.parse(row.hiring_at)+maxAge;
      this.expiry=setTimeout(()=>{
        if(cutoff<=ctx.expires||cutoff<=Date.now())return this.clear();
        this.shadowRoot.innerHTML=css+`<details><summary>
          <span><strong>Hydra Intel</strong> · ${esc(employer)}</span>
          <span class="hint">Check for an updated brief</span></summary></details>`;
        this.shadowRoot.querySelector('details').addEventListener('toggle',()=>this.reset(true),{once:true});
      },Math.min(cutoff,ctx.expires)-Date.now()+1);
    }
  });
}
