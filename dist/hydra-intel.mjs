import {artwork} from './hydra-intel-art.mjs';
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

const external='target="_blank" rel="noopener noreferrer"';
const safe=url=>text(url)&&/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"'\\]+$/i.test(url);
const icon=(company,kind)=>`<span class="art ${kind}" aria-hidden="true">${artwork(company,kind)}</span>`;

const disclosureHint=`<span class="disclosure-hint" aria-hidden="true">
  <span class="expand">Expand for more</span><span class="collapse">Show less</span>
</span>`;

function citation(f,asOf){
  if(!text(f?.fact)||!text(f.title)||!safe(f.url)||!text(f.date))return '';
  const time=Date.parse(f.date);
  if(!Number.isFinite(time)||time>asOf||new Date(time).toISOString().slice(0,10)!==f.date)return '';
  return `<li><a href="${esc(f.url)}" ${external}>${esc(f.title)}<span aria-hidden="true"> ↗</span></a>
    <time datetime="${esc(f.date)}">${day.format(time)}</time><p>${esc(f.fact)}</p></li>`;
}

function revenue(chart,employer){
  const {unit,yoy,bars,extra}=chart;
  if(!text(unit)||!text(yoy)||!Array.isArray(bars)||bars.length!==6||
     bars.some(b=>!text(b?.quarter)||!text(b.label)||!Number.isFinite(b.value)||b.value<=0||!safe(b.url))||
     new Set(bars.map(b=>b.quarter)).size!==6||(extra!=null&&!safe(extra)))return '';
  const peak=Math.max(...bars.map(b=>b.value));
  return `<figure>
    <figcaption>${icon(employer,'revenue')}<strong>Quarterly revenue · ${esc(unit)}</strong>
      <span><b>${esc(yoy)}</b> Q3 2026 vs Q3 2025</span></figcaption>
    <div class="bars">${bars.map(b=>`<a href="${esc(b.url)}" ${external}>
      <strong>${esc(b.label)}</strong><i style="height:${(b.value/peak*72).toFixed(2)}px"></i>
      <span>${esc(b.quarter)}</span></a>`).join('')}</div>
    <p class="hint">Choose a figure to open its source.${extra?` * Q4 2025 uses full-year revenue less
      <a href="${esc(extra)}" ${external}>the first nine months</a>.`:''}</p>
  </figure>`;
}

export function briefMarkup(row,employer,now=Date.now()){
  if(!pilot.has(employer)||row?.employer!==employer||!text(row.hiring_at))return '';
  const at=Date.parse(row.hiring_at);
  if(!Number.isFinite(at)||at>now||now-at>=maxAge)return '';
  const {openings,departments,edition:e}=row;
  if(!number(openings)||!departments||typeof departments!=='object'||Array.isArray(departments))return '';
  const groups=Object.entries(departments);
  if(groups.some(([key,n])=>!text(key)||!number(n))||groups.reduce((sum,[,n])=>sum+n,0)!==openings)return '';
  if(e?.employer!==employer||![e.as_of,e.lead,e.reading,e.question,e.work].every(text))return '';
  const asOf=Date.parse(e.as_of);
  if(!Number.isFinite(asOf)||asOf>now)return '';
  const {facts,hypotheses,chart}=e;
  if(!Array.isArray(facts)||facts.length<2||facts.length>3||
     !Array.isArray(hypotheses)||hypotheses.length!==2||
     hypotheses.some(h=>!text(h?.title)||!text(h.body)))return '';
  const items=facts.map(f=>citation(f,asOf));
  if(items.some(s=>!s)||new Set(facts.map(f=>f.fact)).size!==items.length)return '';
  const plot=chart&&revenue(chart,employer);
  if(chart!==null&&!plot)return '';

  const tags=groups.filter(([key,n])=>n&&key!=='unknown').sort((a,b)=>b[1]-a[1]).slice(0,3);
  const rest=openings-(departments.unknown||0)-tags.reduce((sum,[,n])=>sum+n,0);
  if(rest)tags.push(['Other functions',rest]);
  if(departments.unknown)tags.push(['unclassified',departments.unknown]);
  const total=count.format(openings)+' '+(openings===1?'listing':'listings');
  return `<details><summary>
    ${icon(employer,'industry')}<span><strong>Hydra Intel</strong> · ${esc(employer)}
      <span class="hint">${total} tracked · ${day.format(at)} UTC</span></span>
    ${disclosureHint}
  </summary>
  <div class="body">
    <p class="lead">${esc(e.lead)}</p>
    <section>
      <div class="banner"><div><span class="persona">Wall Street Hissy</span>
        <h4>${plot?'Financial and commercial developments':'Company developments'}</h4></div>
        ${icon(employer,'analyst')}</div>
      <ul>${items.join('')}</ul>${plot||''}
    </section>
    <section>
      <h4>${icon(employer,'hiring')}Hiring across the company</h4>
      <div class="tags">${tags.map(([k,n])=>`<span>${esc(k)} <b>${count.format(n)}</b></span>`).join('')}</div>
      <p class="hint">HydraStack groups adverts by job title. An advert can cover more than one hire, and some titles do not identify a team.</p>
      <p><strong>Analysis as of ${day.format(asOf)} UTC</strong><br>${esc(e.reading)}</p>
    </section>
    <section class="hypotheses">
      <div class="banner"><div><span class="persona">Private Eye Hissy</span>
        <h4><span class="standard">Two possible explanations</span><span class="themed">Hiring hypotheses</span></h4></div>
        ${icon(employer,'noir')}</div>
      <p class="hint">These are hypotheses about the employer. The reason for a particular vacancy may differ.</p>
      <ol>${hypotheses.map(h=>`<li><strong>${esc(h.title)}</strong><p>${esc(h.body)}</p></li>`).join('')}</ol>
    </section>
    <section><h4>${icon(employer,'work')}What the work could involve</h4><p>${esc(e.work)}</p></section>
    <section class="ask"><h4>${icon(employer,'ask')}A question for the team</h4><p>${esc(e.question)}</p></section>
  </div></details>`;
}

// The job card and its nested disclosure have independent styles and handlers.
const css=`<style>
  :host{display:block;min-width:0;margin:10px 0 18px;overflow-wrap:anywhere;
    font-family:var(--hs-face,inherit);color:#172744;text-align:left;container-type:inline-size}
  :host([hidden]),.art,.persona,.themed{display:none}
  :host([illustrated]) .standard{display:none}
  :host([illustrated]) :is(.art,.persona,.themed){display:block}
  .art{flex:none;width:40px;pointer-events:none}
  .art svg{display:block;width:100%;height:auto;overflow:visible}
  details{--pad:clamp(12px,4cqi,24px);border:1px solid var(--edge,#c8d8ef);border-radius:15px;background:#fff;
    box-shadow:var(--hs-shadow,none);font-size:15px;font-weight:400;line-height:1.5;letter-spacing:0}
  summary{display:flex;align-items:center;gap:10px;background:#eef5ff;cursor:pointer;padding:13px var(--pad);
    list-style:none;border-radius:14px;font-size:16px}
  .industry{width:clamp(34px,11cqi,64px)}
  summary::-webkit-details-marker{display:none}
  summary:focus-visible,a:focus-visible{outline:3px solid #2457c6;outline-offset:2px}
  summary:focus-visible{outline-offset:-3px}
  summary:hover{background:#e0edff}
  summary strong{font-weight:800;color:#234baf}
  .disclosure-hint{display:flex;align-items:center;gap:10px;flex:none;margin-left:auto;
    font-size:14px;font-weight:700;color:#234baf;white-space:nowrap}
  .disclosure-hint:after{content:'';border:solid currentColor;border-width:0 2px 2px 0;width:8px;height:8px;
    transform:rotate(45deg);margin:-4px 4px 0 0}
  .collapse,[open] .expand{display:none}
  [open] .collapse{display:inline}
  [open] summary{border-radius:14px 14px 0 0}
  [open] .disclosure-hint:after{transform:rotate(225deg);margin-top:4px}
  @container (max-width:440px){
    summary{flex-wrap:wrap;row-gap:5px}
    summary>span:has(.hint){flex:1 0 calc(100% - 64px)}
  }
  .hint,time{display:block;font-size:13px;color:#465c79}
  summary .hint{text-wrap:balance}
  .body{padding:0 var(--pad) var(--pad)}
  section{margin-top:20px}
  section+section{padding-top:18px;border-top:1px solid #e2e8f2}
  h4,figcaption{display:flex;align-items:center;gap:10px;font:inherit;font-size:17px;font-weight:800;line-height:1.25;margin:0}
  p{margin:9px 0 0}
  .lead{padding:0 var(--pad) 16px;margin:0 calc(-1 * var(--pad));background:#eef5ff}
  :host([illustrated]) :is(summary,.lead){background:#f1efff}
  :host([illustrated]) summary:hover{background:#e9e5ff}
  :host([illustrated]) .banner{display:flex;align-items:center;justify-content:space-between;
    gap:12px;padding:8px var(--pad);background:#eef4ff;border-radius:16px}
  .banner h4{font-size:clamp(17px,4.6cqi,24px);text-wrap:balance;letter-spacing:-.02em}
  .persona{color:#264fb5;letter-spacing:.08em;font-size:12px;font-weight:800;text-transform:uppercase;margin-bottom:5px}
  :host([illustrated]) .hypotheses .banner{background:#fff2db}
  .hypotheses .persona{color:#895022}
  .analyst,.noir{width:clamp(70px,24cqi,135px)}
  ul{padding:0 0 0 17px;margin:0}
  ul li{margin-top:14px}
  ul li::marker{color:#7797df}
  a{font-size:14px;font-weight:700;text-underline-offset:3px;color:#2149a2}
  time{display:inline-block;white-space:nowrap;margin-left:5px}
  li p{margin-top:4px}
  figure{margin:16px 0 0;padding:12px;border-radius:14px;background:#f5f8ff}
  figcaption{font-size:14px;flex-wrap:wrap;gap:7px}
  .revenue{width:28px}
  figcaption span{font-size:12px;font-weight:500;color:#465c79}
  figcaption b{color:#2149a2;margin-right:4px}
  .bars{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;margin:18px 0 12px}
  .bars a{display:flex;flex-direction:column;justify-content:end;align-items:center;font-size:clamp(11px,3cqi,14px);white-space:nowrap}
  .bars i{background:#84a8f6;width:66%;max-width:48px;border-radius:6px 6px 0 0;margin:4px 0}
  .bars a:last-child i,.bars a:hover i{background:#3b67ce}
  .bars span{font-size:.94em;font-weight:500}
  .tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
  .tags span{font-size:13px;border:1px solid #dbe4f3;border-radius:10px;padding:4px 9px}
  .tags span:first-letter{text-transform:uppercase}
  .tags b{margin-left:3px;font-variant-numeric:tabular-nums}
  ol{padding:0;list-style:none;display:grid;gap:12px;margin:12px 0 0;counter-reset:angle}
  ol li{counter-increment:angle;padding:14px;background:#f4f6ff;border-radius:14px}
  ol li+li{background:#fff7e8}
  ol strong:before{content:counter(angle);display:inline-block;background:white;border-radius:50%;width:22px;
    margin-right:7px;text-align:center;color:#234baf}
  .ask{background:#edf8f3;color:#184f45;padding:15px;border:0;border-radius:14px}
  .ask h4{font-size:16px}
  @container (min-width:540px){ol{grid-template-columns:1fr 1fr}}
  @container (max-width:320px){
    .bars{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 4px}
    :host([illustrated]) .banner{flex-direction:column-reverse;gap:3px;text-align:center;padding-bottom:14px}
    .analyst,.noir{width:88px}
    .art.industry{width:28px}
    .tags span{padding:3px 7px}
    time{display:block;margin:2px 0 0}
  }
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
      this.syncTheme=()=>this.toggleAttribute('illustrated',this.ownerDocument.documentElement.dataset.hsTheme==='hissy');
      this.theme=new MutationObserver(this.syncTheme);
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
      this.theme.disconnect();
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
      this.syncTheme();
      this.theme.observe(this.ownerDocument.documentElement,{attributes:true,attributeFilter:['data-hs-theme']});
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
          <span><strong>Hydra Intel</strong> · ${esc(employer)}<span class="hint">Check for an updated brief</span></span>
          ${disclosureHint}</summary></details>`;
        this.shadowRoot.querySelector('details').addEventListener('toggle',()=>this.reset(true),{once:true});
      },Math.min(cutoff,ctx.expires)-Date.now()+1);
    }
  });
}
