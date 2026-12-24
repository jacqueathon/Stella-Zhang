import {escapeHtml as esc, safeUrl} from './core.mjs';
import {profileThemes, detectThemes, themes} from './event-dossier.mjs';
import {researchedEvents} from './event-data.mjs';

// Deliberate release gate. Neither printing nor basic personalisation requires an RPC.
export const networkAIEnabled = true;
let active;
export function closePlan() { active?.close(); active?.remove(); active = null; }

const clip = (s,n=160) => {
  const t=String(s||'').replace(/\s+/g,' ').trim();
  return t.length>n ? t.slice(0,n-1).replace(/\s+\S*$/,'')+'…' : t;
};
const text=(s,n)=>esc(clip(s,n));
const label=k=>themes[k]?.label || 'career exploration';
export function contextFor(d,p) {
  const focus=profileThemes(p)[0]?.theme || 'careers';
  const skill=detectThemes([p.skills||[]].flat().join(' '))[0] || 'general';
  const speaker=d.speakers[0]?.name;
  return {focus,skill,speaker:speaker ? (d.event.speakers||[]).findIndex(s=>s.name===speaker) : -1};
}
export function publicEvent(e) {
  return {id:e.id,date:e.date,end:e.endDate||e.date,title:e.title,source:e.sourceUrl,description:e.description||'',
    sessions:(e.agenda||[]).map(a=>a.title),
    speakers:(e.speakers||[]).map(({name,title,org,session})=>({name,title,org,session}))};
}
export async function eventKey(e) {
  const bytes=new TextEncoder().encode(JSON.stringify(publicEvent(e)));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
}
export function sheet(d,p,shared=null,personal=null) {
  const {event:e,relevance:r}=d;
  const source=safeUrl(e.sourceUrl||e.url);
  const session=d.mustSee[0] || d.itinerary.find(i=>i.kind==='session');
  const mixer=d.itinerary.find(i=>i.kind==='networking');
  const speakers=d.speakers.slice(0,2);
  const timing=[
    {time:session?.time||'Session',detail:session?.title||'Check the agenda with the organiser.'},
    {time:mixer?.time||'Conversation',detail:mixer?.tip||mixer?.title||speakers[0]?.approach||'Ask a participant what brought them to the event.'}
  ];
  if(mixer && session && d.itinerary.indexOf(mixer)<d.itinerary.indexOf(session))timing.reverse();
  const ask=(s,i)=>i===0 && personal?.question ? personal.question : s.questions[i===0?1:2] || s.questions[0];
  const date=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)?new Date(value+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):value;
  const when=[[date(e.date),date(e.endDate)].filter(Boolean).join(' – '),e.time,[e.venue,e.city].filter(Boolean).join(', ')].filter(Boolean).join('  ·  ');
  const tips=personal || shared;
  const goal=label(contextFor(d,p).focus);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Networking plan · ${text(e.title,90)}</title><link rel="stylesheet" href="/network-sheet.css"></head><body class="${tips?"compact":""}">
  <header><b>HydraStack</b><span>CAREER ATLAS &nbsp; / &nbsp; NETWORKING PLAN</span></header>
  <main><div class="kicker">${text(e.format||'Event',35)} · ${d.upcoming?'Preparation':'Past event'} · ${text(r.label,40)}</div>
  <h1>${text(e.title,115)}</h1><p class="meta">${text(when||'Confirm timing with the organiser',135)}</p>
  <section class="aim"><h2>Why this fits your goals</h2><p>${text(r.reasons[0]||r.gaps[0]||'Check the programme against your current goals.',175)}</p>
  ${tips? `<p><b>${personal?'Personalised AI suggestion':'Event AI summary'}</b> · ${text(tips.note,150)}</p>`:''}</section>
  <section><h2>01 &nbsp; Introduce yourself</h2><p>“${text(personal?.intro||d.introduction,300)}”</p></section>
  <section><h2>02 &nbsp; ${speakers.length?'People to approach':'People to look for'}</h2>
  ${speakers.map((s,i)=>`<article><h3>${text(s.name,55)} <small>${text([s.title,s.org].filter(Boolean).join(' · '),85)}</small></h3>
    <p class="why">${text(s.session||s.why,125)}</p><p>“${text(ask(s,i),190)}”</p></article>`).join('') ||
   `<p>No named speakers listed. Ask the organiser for an introduction to someone working in ${text(goal)}.</p><p>“${text(personal?.question||shared?.question||d.generalQuestions[2],190)}”</p>`}</section>
  <section><h2>03 &nbsp; Plan your time</h2>${timing.map(t=>`<p><b>${text(t.time,36)}</b> · ${text(t.detail,145)}</p>`).join('')}
  ${shared?.question && speakers.length?`<p>Ask the panel · ${text(shared.question,150)}</p>`:''}</section>
  <section><h2>04 &nbsp; Prepare and follow up</h2>
  <p>□ &nbsp;${text(personal?.prep||(speakers.length===1?'Read the speaker’s profile and prepare a question.':d.checklist.before[1]),135)}</p>
  <p>□ &nbsp;${text(personal?.follow||'Within two days, send a thank-you mentioning one detail from your conversation.',155)}</p></section>
  <section class="notes"><h2>Conversation notes</h2><div>Who I met</div><div>What we discussed</div><div>Next step and date</div></section>
  <footer>${source?`<a href="${esc(source)}" target="_blank" rel="noopener noreferrer">Event source · ${text(new URL(source).hostname)}</a>`:'User-supplied event'}
  ${e.lastChecked?' · Checked '+text(e.lastChecked,15):''}<br>Confirm details and registration with the organiser. ${tips?'AI suggestions are for review.':''}</footer>
  </main></body></html>`;
}

export function showPlan(d,p,request) {
  closePlan();
  const dialog=document.createElement('dialog');
  active=dialog;
  dialog.className='hs-plan';
  dialog.setAttribute('aria-label','Networking plan');
  dialog.innerHTML=`<div class="hs-bar"><strong>Networking plan</strong><button type="button" class="btn" disabled>Print / Save PDF</button><button type="button" class="btn outline">Close</button></div>
    <div class="hs-options"></div><div role="status"></div><iframe title="A4 networking plan" sandbox="allow-same-origin allow-modals allow-popups allow-popups-to-escape-sandbox"></iframe>`;
  const [print,exit]=dialog.querySelectorAll('button');
  const frame=dialog.querySelector('iframe'), options=dialog.querySelector('.hs-options'), status=dialog.querySelector('[role=status]');
  const paint=(shared,personal)=>{print.disabled=true;frame.srcdoc=sheet(d,p,shared,personal);};
  frame.onload=()=>{if(frame.contentDocument?.querySelector('main'))print.disabled=false;};
  print.onclick=()=>frame.contentWindow.print();
  exit.onclick=()=>dialog.close();
  dialog.onclose=()=>{dialog.remove();if(active===dialog)active=null;};
  paint();
  document.body.append(dialog);
  dialog.showModal();
  const known=researchedEvents.find(x=>x.id===d.event.id);
  if(!request||!known||!d.upcoming||JSON.stringify(publicEvent(known))!==JSON.stringify(publicEvent(d.event))) return;
  const ctx=contextFor(d,p);
  async function update(action) {
    options.replaceChildren();
    try {
      const key=await eventKey(known);
      if(!dialog.open)return;
      const res=await request(action,{key,...(action==='request'?{...ctx,consent:'jordan-v1'}:{})});
      if(!dialog.open||!res||res.state==='off')return;
      const match=res.context && Object.keys(ctx).every(k=>res.context[k]===ctx[k]);
      paint(res.shared,match?res.personal:null);
      status.textContent=match&&res.personal?'Your AI suggestions are ready.':res.state==='pending'?'Your AI request is pending. Reopen this plan later.':res.state==='held'?'AI review is unavailable. Your instant plan is ready.':'';
      if(action==='delete' && !res.context)status.textContent='Request and result deleted.';
      if(!res.context && res.state!=='available')return;
      const button=document.createElement('button');
      button.type='button';button.className='btn outline small';
      if(res.context){
        button.textContent='Delete my AI request and result';
        button.onclick=()=>{if(confirm('Remove your private AI plan and cancel any pending request?'))update('delete');};
        if(!match)status.textContent='Your saved request uses different preferences. Delete it to request a new plan.';
      } else {
        const consent=document.createElement('label'),box=document.createElement('input');
        box.type='checkbox';
        consent.append(box,document.createTextNode(` I agree to share this event, focus (${label(ctx.focus)}), skill area (${ctx.skill==='general'?'general':label(ctx.skill)}) and speaker (${d.speakers[0]?.name||'none'}) with Jordan for local AI processing and human review of this plan only. No training, name, CV or contact details. Access ends after 30 days or when the event ends, whichever comes first. Delete here to withdraw. Processing may already have started.`));
        options.append(consent);
        button.disabled=true;button.textContent='Request personalised AI plan';
        box.onchange=()=>button.disabled=!box.checked;
        button.onclick=()=>{if(box.checked){button.disabled=true;update('request');}};
      }
      options.append(button);
    } catch {if(dialog.open)status.textContent='AI service unavailable. You can still print your instant plan.';}
  }
  update('read');
}
