import {escapeHtml as esc} from './core.mjs';
import {localDay, selectTasks} from './tasks.mjs';
import {exportWorkspace} from './workspace-backup.mjs';
import {progressWorkbook} from './progress-workbook.mjs';

const formats = [
  {
    format: 'pdf', label: 'PDF report', detail: 'Choose “Save as PDF” when printing.',
    glyph: 'M9 15h7M9 21h14M9 27h11'
  },
  {
    format: 'xlsx', label: 'Excel workbook', detail: 'Saved items, tasks and conversations.',
    glyph: 'M9 15h14v12H9zM9 19h14M9 23h14M14 15v12'
  },
  {
    format: 'json', label: 'JSON backup', detail: 'A private copy you can restore later.',
    glyph: 'M13 14c-4 0 0 7-5 7 5 0 1 7 5 7M19 14c4 0 0 7 5 7-5 0-1 7-5 7'
  }
];

const printIcon = 'M6 8V3h12v5M6 17H3v-7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v7h-3M6 14h12v7H6zM17 11h.5';
const downloadIcon = 'M12 3v12m-5-5 5 5 5-5M4 16v3a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-3';

export function exportOptions() {
  return `<div class="progress-export">
    ${formats.map(({format, label, detail, glyph}) => `
      <button type="button" data-action="export-format" data-format="${format}"
        aria-labelledby="export-${format}-label" aria-describedby="export-${format}">
        <svg class="export-file" width="32" height="38" viewBox="0 0 32 38" aria-hidden="true">
          <path d="M6 1.5h13.5l10 10V33a3.5 3.5 0 0 1-3.5 3.5H6A3.5 3.5 0 0 1 2.5 33V5A3.5 3.5 0 0 1 6 1.5Z" fill="currentColor" fill-opacity=".06"/>
          <path d="M19.5 1.5V9A2.5 2.5 0 0 0 22 11.5H29.5" fill="currentColor" fill-opacity=".15"/>
          <path d="${glyph}"/>
        </svg>
        <span>
          <strong id="export-${format}-label">${label}</strong>
          <span id="export-${format}">${detail}</span>
        </span>
        <svg class="export-action" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path d="${format === 'pdf' ? printIcon : downloadIcon}"/>
        </svg>
      </button>`).join('')}
    <p role="alert" class="warning-text"></p>
  </div>`;
}

// Reports include all saved progress, regardless of the current tab or search.
// Pick fields explicitly so résumé text, account IDs and drafts stay out.
export function progressReport(state, resolve, day = localDay()) {
  const saved = Object.entries(state.leads).map(([id, lead]) => {
    const item = lead.posting || resolve(id);
    return {
      type:lead.type, name:item?.name || item?.title || 'Item no longer listed',
      role:item?.name ? item.title : '', company:lead.type === 'company' ? '' : item?.company,
      stage:lead.stage, application:lead.type === 'job' ? lead.application || 'Interested' : '',
      referral:lead.referral, next:lead.notes, date:localDay(new Date(lead.savedAt))
    };
  });
  const tasks = selectTasks(state.tasks, 'all').map(task => ({
    title:task.title, status:task.completed ? 'Completed' : 'Open', priority:task.priority, due:task.due
  }));
  const plans = state.meetings.map(({person, topic, date, status})=>({person, topic, date, status}));
  const summary = [
    ['Saved jobs', saved.filter(item=>item.type === 'job').length],
    ['Active applications', saved.filter(item=>['Applied','Interviewing','Offer'].includes(item.application)).length],
    ['Interviewing', saved.filter(item=>item.application === 'Interviewing').length],
    ['Open tasks', tasks.filter(task=>task.status === 'Open').length]
  ];
  return {name:state.profile.name, day, summary, saved, tasks, plans};
}

export function progressFile(format, state, resolve, day = localDay()) {
  if (format === 'json') return {
    name:`hydra-stack-${state.profile.id}-progress.json`,
    blob:new Blob([exportWorkspace(state)], {type:'application/json'})
  };
  if (format !== 'xlsx') throw new Error('Unknown progress file type');
  const report = progressReport(state, resolve, day);
  const sheets = [
    {name:'Summary', columns:['HydraStack progress','Value'], widths:[28,36],
      rows:[['Profile',report.name], ['Export date',day], ...report.summary,
        ['Completed tasks',report.tasks.filter(t=>t.status==='Completed').length], ['Conversation plans',report.plans.length]]},
    {name:'Saved items', columns:['Type','Name or title','Role','Company','Stage','Application','Referral','Next step','Saved on'],
      widths:[16,36,28,26,18,20,26,48,16],
      rows:report.saved.map(s=>[s.type,s.name,s.role,s.company,s.stage,s.application,s.referral,s.next,s.date])},
    {name:'Tasks', columns:['Task','Status','Priority','Due date'], widths:[52,18,16,16],
      rows:report.tasks.map(t=>[t.title,t.status,t.priority,t.due])},
    {name:'Conversations', columns:['Person','Topic','Date','Status'], widths:[28,50,16,32],
      rows:report.plans.map(p=>[p.person,p.topic,p.date,p.status])}
  ];
  return {name:`hydra-stack-progress-${day}.xlsx`, blob:progressWorkbook(sheets)};
}

export function reportHtml({name, day, summary, saved, tasks, plans}) {
  const section = (title, rows) => `<section><h2>${title} <span>${rows.length}</span></h2>
    ${rows.join('') || `<p>No ${title.toLowerCase()} yet.</p>`}</section>`;
  const entry = (title, details, note) => `<article><strong>${esc(title)}</strong>
    <div>${details.filter(Boolean).map(esc).join(' · ')}</div>
    ${note ? `<p>Next step — ${esc(note)}</p>` : ''}</article>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <title>HydraStack progress ${esc(day)}</title>
    <style>
      @page { margin: 16mm }
      body { margin: 0; color: #252c35; font: 10pt/1.45 Arial, sans-serif; overflow-wrap: anywhere }
      header { border-top: 4pt solid #315b77; padding-top: 12pt }
      small { color: #315b77; font-weight: bold; letter-spacing: 1.5pt }
      h1, h2 { font-family: Georgia, serif; font-weight: normal; margin: 3pt 0 }
      h1 { font-size: 25pt } h2 { font-size: 16pt; margin-top: 18pt; break-after: avoid }
      h2 span { color: #536475; font: 11pt Arial, sans-serif; margin-left: 4pt }
      dl { display: flex; padding: 10pt 0; border-block: 1pt solid #aebcca; break-inside: avoid }
      dl div { flex: 1 } dt, article div { color: #46576a; font-size: 9pt }
      dd { font-size: 16pt; margin: 0 }
      article { border-top: .5pt solid #cbd3dc; padding: 7pt 0; break-inside: avoid }
      p { margin: 2pt 0; white-space: pre-wrap }
    </style></head><body>
    <header><small>HYDRASTACK &nbsp; / &nbsp; CAREER WORKSPACE</small>
      <h1>Progress report</h1>${esc(name)} · ${esc(day)}</header>
    <dl>${summary.map(([label,count])=>`<div><dt>${label}</dt><dd>${count}</dd></div>`).join('')}</dl>
    ${section('Saved items', saved.map(s=>entry(s.name,
      [s.role,s.company,s.type,s.stage,s.application,s.referral,'Saved '+s.date], s.next)))}
    ${section('Tasks', tasks.map(t=>entry(t.title,[t.status,t.priority+' priority',t.due && 'Due '+t.due])))}
    ${section('Conversation plans', plans.map(p=>entry(p.person,[p.topic,p.date,p.status])))}
  </body></html>`;
}
