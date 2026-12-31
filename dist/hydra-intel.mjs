import {readReport} from './radar-data.mjs';
import {addForecast,populate,withCoverage} from './company-coverage.mjs';
import {artwork} from './hydra-intel-art.mjs';
import {escapeHtml as esc} from './core.mjs';

// The server checks membership in the released directory. Never fuzzy-match identities.
const validName=name=>typeof name==='string'&&name.length>0&&name.length<=160&&
  name===name.trim()&&!/[<>\x00-\x1f\x7f-\x9f]/.test(name);
export function hydraIntel(employer){
  return validName(employer)?`<hydra-intel hidden employer="${esc(employer)}"></hydra-intel>`:'';
}

// Follow the directory's order. Reopening the panel keeps the user's choice if still listed.
export function employerDirectory(rows,previous){
  if(!Array.isArray(rows)||!rows.length)return null;
  const names=new Set(rows.map(row=>row?.employer));
  if(names.size!==rows.length||rows.some(row=>!validName(row?.employer)))return null;
  return {names,selected:names.has(previous)?previous:rows[0].employer};
}

const day=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const count=new Intl.NumberFormat('en-GB');
const text=v=>typeof v==='string'&&v.trim().length>0;
const number=v=>Number.isSafeInteger(v)&&v>=0&&v<10000000;
const maxAge=36*3600000;
const dated=ms=>`<time datetime="${new Date(ms).toISOString().slice(0,10)}">${day.format(ms)} UTC</time>`;

const external='target="_blank" rel="noopener noreferrer"';
const safe=url=>text(url)&&/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"'\\]+$/i.test(url);
// Pose keys identify static illustrations only. Other companies share the building
// and checklist icons, with a stable pair of characters derived from their name.
const poses=['Rocket Lab','Figma','SpaceX','Reddit','DoorDash','True Anomaly',
  'Anduril Industries','Action Property Management','Scale AI','Hadrian'];
function poseIndex(company){
  const known=poses.indexOf(company);
  return known>=0?known:Array.from(company).reduce((n,c)=>(n*31+c.codePointAt(0))%poses.length,0);
}

// Put the dialogue outside the SVG so it stays legible at phone sizes.
const leads=[
  'I’ve got two leads. And no fingerprints.',
  'The numbers talk. I take notes.',
  'Two theories. One very quiet suspect.',
  'I know a guy. He knows a spreadsheet.',
  'Follow the money. I’ll take the vents.',
  'Keep this between us and the filing cabinet.',
  'I went undercover. The hat did most of it.',
  'I smell a pattern. Technically, I taste it.',
  'The plot thickens. Unlike my résumé.',
  'Nobody move. The numbers just did.'
];
const cold=['The trail goes cold here. Keep the file open.',
  'I could guess. That’s how you frame the wrong guy.',
  'The numbers are keeping quiet. For now.'];
function detectiveLine(company,hasLeads){
  const lines=hasLeads?leads:cold;
  return lines[poseIndex(company)%lines.length];
}
function icon(company,kind){
  let svg=artwork(company,kind);
  if(!svg){
    const index=poseIndex(company);
    const key=kind==='industry'?'Action Property Management':kind==='work'?'Rocket Lab':poses[index];
    svg=artwork(key,kind);
  }
  return `<span class="art ${kind}" aria-hidden="true">${svg}</span>`;
}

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
  const period=i=>esc(bars[i].quarter.replace(/ (\d{2})$/,' 20$1'));
  return `<figure>
    <figcaption>${icon(employer,'revenue')}<strong>Quarterly revenue · ${esc(unit)}</strong>
      <span><b>${esc(yoy)}</b> ${period(5)} vs ${period(1)}</span></figcaption>
    <div class="bars">${bars.map(b=>`<a href="${esc(b.url)}" ${external}>
      <strong>${esc(b.label)}</strong><i style="height:${(b.value/peak*72).toFixed(2)}px"></i>
      <span>${esc(b.quarter)}</span></a>`).join('')}</div>
    <p class="hint">Choose a figure to open its source.${extra?` * Q4 2025 uses full-year revenue less
      <a href="${esc(extra)}" ${external}>the first nine months</a>.`:''}</p>
  </figure>`;
}

export function listingMix(departments,openings){
  const tags=Object.entries(departments).filter(([key,n])=>n&&key!=='unknown')
    .sort((a,b)=>b[1]-a[1]).slice(0,3);
  const other=openings-(departments.unknown||0)-tags.reduce((sum,[,n])=>sum+n,0);
  if(other)tags.push(['Other functions',other]);
  if(departments.unknown)tags.push(['unclassified',departments.unknown]);
  return tags.map(([name,value])=>({name,value,percent:value/openings*100}));
}

export function briefMarkup(row,employer,now){
  return buildBrief(row,employer,now)?.html||'';
}

function buildBrief(row,employer,now=Date.now()){
  if(!validName(employer)||row?.employer!==employer||!text(row.hiring_at))return '';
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
  if(!Array.isArray(facts)||facts.length<1||facts.length>3||
     !Array.isArray(hypotheses)||![0,2].includes(hypotheses.length)||
     hypotheses.some(h=>!text(h?.title)||!text(h.body)))return '';
  const items=facts.map(f=>citation(f,asOf));
  if(items.some(s=>!s)||new Set(facts.map(f=>f.fact)).size!==items.length)return '';
  const plot=chart&&revenue(chart,employer);
  if(chart!==null&&!plot)return '';

  const tags=listingMix(departments,openings);
  const total=count.format(openings)+' '+(openings===1?'listing':'listings');
  const html=`<details><summary>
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
      <div class="tags">${tags.map(({name,value})=>`<span>${esc(name)} <b>${count.format(value)}</b></span>`).join('')}</div>
      <p class="hint">HydraStack groups adverts by job title. An advert can cover more than one hire, and some titles do not identify a team.</p>
      <p><strong>Analysis as of ${day.format(asOf)} UTC</strong><br>${esc(e.reading)}</p>
    </section>
    <section class="hypotheses">
      <div class="banner"><div><span class="persona">Private Eye Hissy</span>
        <h4>${hypotheses.length?'<span class="standard">Two possible explanations</span><span class="themed">Hiring hypotheses</span>':'What remains unknown'}</h4>
        <p class="themed whisper">${detectiveLine(employer,hypotheses.length)}</p></div>
        ${icon(employer,'noir')}</div>
      ${hypotheses.length?`<p class="hint">These are hypotheses about the employer. The reason for a particular vacancy may differ.</p>
        <ol>${hypotheses.map(h=>`<li><strong>${esc(h.title)}</strong><p>${esc(h.body)}</p></li>`).join('')}</ol>`
        :'<p>The available evidence is too limited to explain why this employer is hiring. Ask the team what prompted the opening.</p>'}
    </section>
    <section><h4>${icon(employer,'work')}What the work could involve</h4><p>${esc(e.work)}</p></section>
    <section class="ask"><h4>${icon(employer,'ask')}A question for the team</h4><p>${esc(e.question)}</p></section>
  </div></details>`;
  return {html,tags,total,asOf,at};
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
  .collapse,[open]>summary .expand{display:none}
  [open]>summary .collapse{display:inline}
  [open]>summary{border-radius:14px 14px 0 0}
  [open]>summary .disclosure-hint:after{transform:rotate(225deg);margin-top:4px}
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
  .whisper{position:relative;background:#fff;border:1.5px solid #28344c;border-radius:14px;
    padding:9px 14px;font-size:15px;font-weight:700;line-height:1.35;max-width:30ch;text-wrap:pretty}
  .whisper:after{content:'';position:absolute;right:-7px;top:38%;width:11px;height:11px;
    background:white;border:solid #28344c;border-width:1.5px 1.5px 0 0;transform:skewY(15deg) rotate(45deg)}
  @container(max-width:320px){
    .whisper:after{top:-7px;right:48%;transform:rotate(-45deg)}
  }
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
  .directory>summary{padding-block:10px}
  .directory>summary .art{width:29px}
  .chooser{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:14px var(--pad);font-weight:700}
  .chooser select,.chooser button{box-sizing:border-box;min-height:44px;max-width:100%;min-width:0;
    font:inherit;font-size:16px;color:#2149a2;cursor:pointer;background:white;
    padding:7px 12px;border:1px solid #9eb1d1;border-radius:10px}
  .chooser select{width:min(100%,390px);text-overflow:ellipsis;color:#172744;font-weight:400}
  .chooser :focus-visible{outline:3px solid #2457c6;outline-offset:2px}
  .chooser select:disabled{cursor:wait}
  .chooser [role=status]{font-weight:400;color:#465c79;font-size:14px}
  .chooser [role=status]:empty{display:none}
  .result:not(:empty){margin:0 auto;padding:0 var(--pad) var(--pad);max-width:860px}
  .result summary .hint{display:grid;gap:2px;margin-top:4px;text-wrap:wrap}
  .result summary .hint time{display:inline-block;color:inherit;font:inherit;font-weight:600;margin:0}
  @container (max-width:440px){
    summary{flex-wrap:wrap;row-gap:5px}
    summary>span:has(.hint),.chooser-title{flex:1 0 calc(100% - 64px)}
    .result:not(:empty){padding-inline:0;padding-bottom:0}
    .chooser select{width:100%}
  }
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
export function configureHydraIntel(read,preferences,guest=null){
  session?.controller.abort();
  if(session)for(const cache of [session.cache,session.publicCache])for(const entry of cache.values())entry.release();
  session=typeof read==='function'?{read,preferences,guest,controller:new AbortController(),cache:new Map(),publicCache:new Map()}:null;
  for(const el of globalThis.document?.querySelectorAll?.('hydra-intel,hydra-intel-directory')||[])el.reset();
}

// Share only exact requests in the current session. The null key holds names only.
// No prefetch, browser storage, background polling or profile data.
function request(ctx,key,coverage=false){
  const cache=coverage?ctx.publicCache:ctx.cache;
  const cached=cache.get(key);
  const now=Date.now();
  if(cached&&cached.expires>now)return cached;
  const signal=AbortSignal.any([ctx.controller.signal,AbortSignal.timeout(8000)]);
  const entry={expires:now+120000};
  entry.release=()=>{
    clearTimeout(entry.timer);
    if(cache.get(key)===entry)cache.delete(key);
  };
  entry.pending=Promise.resolve().then(()=>signal.aborted?null:coverage?readReport(signal,key):ctx.read(signal,key)).then(rows=>{
    if(signal.aborted||!Array.isArray(rows))throw Error('Intel unavailable');
    return rows;
  }).catch(()=>{if(key===null)entry.release();return null;});
  cache.set(key,entry);
  entry.timer=setTimeout(entry.release,120000);
  return entry;
}

async function lookup(ctx,employer){
  const entry=request(ctx,employer);
  const rows=await entry.pending;
  if(ctx!==session||Date.now()>=entry.expires)return null;
  const brief=rows?.length===1&&(ctx.guest?ctx.guest.prepare(rows[0],employer,buildBrief):buildBrief(rows[0],employer));
  // Both views can mount in successive tasks. Share a miss briefly so an
  // immediate failure does not issue a second call for the same open job.
  if(!brief){
    if(!entry.failed){
      clearTimeout(entry.timer);
      entry.failed=true;
      // Keep a valid empty response distinct from a failed read, even on a cache hit.
      entry.pending=Promise.resolve(rows?.length===0?[]:null);
      entry.expires=Date.now()+1000;
      entry.timer=setTimeout(entry.release,1000);
    }
    return rows?.length===0?{empty:true}:null;
  }
  return {...brief,expires:entry.expires,cutoff:brief.cutoff??(Date.parse(rows[0].hiring_at)+maxAge)};
}

if(typeof customElements!=='undefined'&&!customElements.get('hydra-intel')){
  class IntelView extends HTMLElement{
    constructor(){
      super();
      this.attachShadow({mode:'open'});
      this.syncTheme=()=>this.toggleAttribute('illustrated',this.ownerDocument.documentElement.dataset.hsTheme==='hissy');
      this.theme=new MutationObserver(this.syncTheme);
    }
    display(html){
      this.shadowRoot.innerHTML=css+html;
      this.syncTheme();
      this.theme.observe(this.ownerDocument.documentElement,{attributes:true,attributeFilter:['data-hs-theme']});
      this.hidden=false;
    }
    clear(){
      this.theme.disconnect();
      clearTimeout(this.expiry);
      this.ticket=null;
      this.hidden=true;
      this.shadowRoot.replaceChildren();
    }
    disconnectedCallback(){this.clear();}
  }

  customElements.define('hydra-intel',class extends IntelView{
    connectedCallback(){
      this.panel=this.closest('details');
      this.toggle=()=>this.reset();
      this.panel?.addEventListener('toggle',this.toggle);
      this.reset();
    }
    disconnectedCallback(){
      this.panel?.removeEventListener('toggle',this.toggle);
      this.clear();
    }
    async reset(expand=false){
      this.clear();
      const employer=this.getAttribute('employer');
      if(!session||!this.isConnected||(this.panel&&!this.panel.open)||!validName(employer))return;
      const ticket=this.ticket={};
      const brief=await lookup(session,employer);
      if(!brief?.html||ticket!==this.ticket||!this.isConnected||this.getAttribute('employer')!==employer)return;
      this.display(brief.html);
      if(expand){
        this.shadowRoot.querySelector('details').open=true;
        this.shadowRoot.querySelector('summary').focus({preventScroll:true});
      }
      // Offer an on-demand refresh without reopening a job. Suppress stale data.
      const {cutoff,expires}=brief;
      this.expiry=setTimeout(()=>{
        if(cutoff<=expires||cutoff<=Date.now())return this.clear();
        this.shadowRoot.innerHTML=css+`<details><summary>
          <span><strong>Hydra Intel</strong> · ${esc(employer)}<span class="hint">Check for an updated brief</span></span>
          ${disclosureHint}</summary></details>`;
        this.shadowRoot.querySelector('details').addEventListener('toggle',()=>this.reset(true),{once:true});
      },Math.min(cutoff,expires)-Date.now()+1);
    }
  });

  customElements.define('hydra-intel-directory',class extends IntelView{
    static observedAttributes=['illustrated'];
    attributeChangedCallback(){this.appearance?.();}
    clear(){
      this.enhancement?.abort();
      this.enhancement=null;
      this.removeAttribute('enhanced');
      this.appearance=null;
      this.refreshEmployers=null;
      super.clear();
    }
    connectedCallback(){this.reset();}
    reset(){
      this.clear();
      const ctx=session;
      if(!ctx||!this.isConnected)return;
      this.display(`<details class="directory">
        <summary>${icon('Rocket Lab','hiring')}
          <span class="chooser-title"><strong>Hydra Intel V3.0</strong> · Browse employers</span>
          ${disclosureHint}</summary>
        <div class="chooser">
          <label for="employer">Company brief</label>
          <select id="employer" disabled><option value="">Choose an employer</option></select>
          <span role="status"></span><button hidden type="button">Try again</button>
        </div>
        <div class="result"></div>
      </details>`);
      const find=s=>this.shadowRoot.querySelector(s);
      const panel=find('details'),select=find('select'),result=find('.result');
      const status=find('[role=status]'),retry=find('button');
      let directory,search,brief,ready,coverage=new Map();
      const mounted=()=>this.isConnected&&ctx===session&&this.shadowRoot.contains(panel);
      this.refreshEmployers=()=>search?.refresh();
      const sheet=document.createElement('link');
      sheet.rel='stylesheet';
      sheet.href='/company-insights.css';
      const draw=(open=true)=>{
        result.innerHTML=brief.html;
        if(brief.forecastOnly)return;
        if(brief.forecast)result.querySelector('.lead').insertAdjacentHTML('afterend',brief.forecast);
        const details=result.querySelector('details');
        // The approved report and the listing snapshot can have different dates.
        details.querySelector('summary .hint').innerHTML=`<span>Report date ${dated(brief.asOf)}</span>
          <span>Listings checked ${dated(brief.at)}</span><span>${brief.total} tracked</span>`;
        search?.enhance(details,brief.tags);
        details.open=open;
        this.dispatchEvent?.(new CustomEvent('company-brief',{bubbles:true,
          detail:{employer:select.value,question:details.querySelector('.ask p')?.textContent||''}}));
      };
      // Only Standard uses the enhanced chooser. Keep the native picker usable
      // if this optional module cannot load, or the theme changes mid-request.
      const enhance=async signal=>{
        const active=()=>!signal.aborted&&mounted()&&!this.hasAttribute('illustrated');
        const ui=await import('./company-insights.mjs').catch(()=>null);
        if(!ui||!active())return;
        const history=ctx.preferences?await ui.roleArchive():null;
        if(!active())return;
        search=ui.employerSearch(panel,select,ctx.preferences,history);
        this.shadowRoot.append(sheet);
        this.toggleAttribute('enhanced',!!ctx.preferences);
        if(brief&&!brief.forecastOnly)draw(result.querySelector('details').open);
      };
      const updateAppearance=()=>{
        // Both guest themes use the public, grouped picker without account tools.
        if(ctx.guest||this.hasAttribute('illustrated')){
          this.enhancement?.abort();
          this.enhancement=null;
          ready=null;
          search?.remove();
          search=null;
          sheet.remove();
          this.removeAttribute('enhanced');
          if(brief&&!brief.forecastOnly)draw(result.querySelector('details').open);
        }else{
          // A switch back to Hissy must not wait for Standard's optional assets.
          this.enhancement=new AbortController();
          const {signal}=this.enhancement;
          const cancelled=new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
          ready=Promise.race([enhance(signal),cancelled]);
        }
      };
      const resetView=()=>{
        clearTimeout(this.expiry);
        this.ticket=null;
        brief=null;
        status.textContent='';
        retry.hidden=true;
        result.replaceChildren();
        this.dispatchEvent?.(new CustomEvent('company-brief',{bubbles:true,detail:null}));
      };
      const current=ticket=>this.ticket===ticket&&mounted()&&panel.open;
      const notice=(message,label='Try again')=>{
        status.textContent=message;
        retry.textContent=label;
        retry.hidden=false;
      };
      const readBrief=async()=>{
        if(!mounted())return;
        resetView();
        const employer=select.value;
        if(select.disabled||!directory?.names.has(employer)||!panel.open)return;
        directory.selected=employer;
        const ticket=this.ticket={};
        status.textContent='Loading employer brief…';
        const meta=coverage.get(employer);
        const release=meta?.outlook===true?request(ctx,employer,true):null;
        const [detail,published]=await Promise.all([
          meta?.report===false?null:lookup(ctx,employer),release?.pending
        ]);
        if(!current(ticket))return;
        let response=detail;
        if(release){
          const forecast=published?.length===1&&published[0].employer===employer?published[0].forecast:null;
          const combined=addForecast(detail,forecast,employer);
          if(combined)response={...combined,expires:Math.min(detail?.expires??Infinity,release.expires)};
          else release.release();
        }
        if(!response)return notice('We couldn’t load this report. Please try again.');
        if(response.empty)return notice('No verified report is available right now. Please check back later.','Check again');
        brief=response;
        draw();
        status.textContent=brief.forecastOnly?'Forecast only':ctx.guest?'Public report':
          'Brief '+count.format(select.selectedIndex)+' of '+count.format(directory.names.size);
        this.expiry=setTimeout(()=>{
          if(!current(ticket))return;
          resetView();
          notice('Check for the latest employer brief.','Refresh brief');
        },Math.min(brief.cutoff,brief.expires)-Date.now()+1);
      };
      const loadNames=async()=>{
        if(!mounted())return;
        resetView();
        select.disabled=true;
        select.replaceChildren(new Option('Choose an employer',''));
        coverage.clear();
        select.value='';
        search?.update();
        if(!panel.open)return;
        const ticket=this.ticket={};
        status.textContent='Loading employers…';
        const entry=request(ctx,null);
        const extra=!ctx.guest&&this.hasAttribute('illustrated')?request(ctx,null,true):null;
        const [rows,metadata]=await Promise.all([entry.pending,extra?.pending,ready]);
        if(!current(ticket))return;
        // Explicit links from Progress and Hiring Radar take precedence in both
        // themes. On reopening a directory keep the user's most recent choice.
        const requested=directory?.selected||this.getAttribute('employer');
        directory=employerDirectory(rows,requested);
        if(!directory){
          entry.release();
          return notice('No employer briefs are available right now.');
        }
        if(ctx.guest)ctx.guest.populate(select,rows);
        else if(employerDirectory(metadata)){
          const merged=withCoverage(rows,metadata);
          directory=employerDirectory(merged,requested);
          coverage=new Map(merged.map(row=>[row.employer,row]));
          populate(select,merged);
        }else for(const name of directory.names)select.add(new Option(name,name));
        select.value=directory.selected;
        select.disabled=false;
        if(requested&&!directory.names.has(requested)){
          directory.selected=requested;
          select.value='';
          search?.update();
          status.textContent='No verified brief for '+requested+'. Choose another employer.';
          return;
        }
        const preferred=search?.update();
        if(!requested&&preferred&&directory.names.has(preferred)){
          select.value=preferred;
          search.mark();
        }
        return readBrief();
      };
      updateAppearance();
      this.appearance=()=>{
        updateAppearance();
        // Rebuild the picker on a theme switch, retaining the selected name.
        if(panel.open&&this.ticket&&retry.hidden)loadNames();
      };
      panel.addEventListener('toggle',loadNames);
      select.addEventListener('change',readBrief);
      retry.onclick=()=>{
        if(select.disabled)return loadNames();
        const entry=ctx.cache.get(select.value);
        if(entry?.failed)entry.release();
        readBrief();
      };
      // Use the same toggle handler for first entry and manual reopens.
      panel.open=true;
    }
  });
}
