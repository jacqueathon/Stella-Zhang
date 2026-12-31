import {escapeHtml as esc, safeUrl} from './core.mjs';
import {verifyResume} from './resume-integrity.mjs';
import {evidence, introducers, introStage, introTarget, knownPeople, messages, onlyPast, pageLines, parseResume, resumeText, roleQuestions, rolesFor, stages, storyFor, tailorResume, unlocked, weakest} from './company-package.mjs';

export function ensureCompanyStyles(doc = globalThis.document) {
  if (!doc?.head || doc.getElementById('company-package-style')) return;
  const link = doc.createElement('link');
  link.id = 'company-package-style';
  link.rel = 'stylesheet';
  link.href = '/company-package.css';
  doc.head.append(link);
}
const day = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? new Date(`${value}T12:00:00Z`).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'}) : '';
const source = (url, label = 'Source') => safeUrl(url) ? `<a class="company-source" href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${label} ↗</a>` : '';
const button = (action, label, extra = '', cls = 'btn outline') => `<button type="button" class="${cls}" data-action="${action}" ${extra}>${label}</button>`;
const steps = [['network', 'Network'], ['company', 'Company'], ['resumes', 'Resumes'], ['interview', 'Interview']];
const locked = step => step === 'resumes' || step === 'interview';

function networkStep(company, pack, {known = [], hissy, tasks = []}, open) {
  const found = knownPeople(company, pack, ...known);
  const agreed = introducers(pack), intro = agreed[0];
  const progress = Math.min(agreed.length, introTarget);
  const goal = open && `${esc(intro.name)} will introduce you to ${esc(intro.introTo)}`;
  const suggested = found.length ? `<section class="panel"><h3>You may already know someone</h3><ul class="company-people">${found.map(person => `<li><div><strong>${esc(person.name)}</strong><small>${esc(person.title || 'Role not listed')}</small></div>${button('company-known', 'Add to my list', `data-name="${esc(person.name)}" data-title="${esc(person.title)}"`)}</li>`).join('')}</ul></section>` : '';
  const people = pack.people.length ? `<ul class="company-people">${[...pack.people].sort((a, b) => stages.indexOf(b.stage) - stages.indexOf(a.stage)).map(person => `<li><div><strong>${esc(person.name)}</strong><small>${esc(person.title || 'Role not listed')}${person.introTo ? ` · introducing you to ${esc(person.introTo)}` : ''}</small></div>
        <span class="pill ${person.stage === introStage ? '' : 'muted'}">${esc(person.stage)}</span>
        <div class="company-row-actions">${button('company-message', 'Messages', `data-id="${esc(person.id)}"`, 'text-button')}${button('company-person', 'Update', `data-id="${esc(person.id)}"`, 'text-button')}</div></li>`).join('')}</ul>` : '';
  const add = button('company-person', 'Add a person', '', hissy || !people ? 'btn' : 'text-button');

  if (!hissy) return `<div class="company-plan">
    <section><h3>Your people at ${esc(company.short)}</h3>
      <label class="company-goal">Agreed introductions <strong>${progress} of ${introTarget}</strong>
        <progress value="${progress}" max="${introTarget}"></progress>
      </label>
      <p>${open ? `${goal}. Résumés and interview prep are now available.`
        : people ? 'Ask for an introduction to a colleague. If your contact agrees, choose Update and enter the colleague’s name or team.'
        : 'Ask an employee for an introduction to a teammate. If they agree, record who you’ll meet to unlock résumés and interview prep.'}</p>
      ${open ? button('company-step', 'Tailor a résumé', 'data-step="resumes"', 'btn') : ''}
      ${people}${add}${suggested}
      <details class="company-tasks"><summary>Outreach plan <small>${tasks.length} tasks</small></summary>
        <ol>${tasks.map(task => `<li>${esc(task.title)}</li>`).join('')}</ol>
        ${button('company-tasks', 'Add to To-do')}</details>
    </section>
    <section><h3>Who to look for</h3>
      ${company.meet.map((item, i) => `<details${i ? '' : ' open'}><summary>${esc(item.who)}</summary>
        <p>${esc(item.how)}</p><p>Ask ${esc(item.ask[0].toLowerCase() + item.ask.slice(1))}</p></details>`).join('')}
    </section>
  </div>`;

  return `<section class="panel company-gate ${open ? 'is-open' : ''}"><div><p class="eyebrow">${open ? 'TARGET MET' : 'START HERE'}</p>
      <h3>${open ? goal : `Find one person at ${esc(company.short)} who will introduce you to others`}</h3>
      <p>${open ? 'Resumes and interview prep are open. Keep adding people: a second introduction makes the first one easier to act on.' : 'A LinkedIn connection alone does not count. Someone has to agree to connect you with other people there. That opens your resumes and interview prep.'}</p></div>
      <strong class="company-count">${progress} of ${introTarget}</strong></section>
    ${suggested}
    <section class="panel"><div class="section-heading"><h3>Your people at ${esc(company.short)}</h3>${add}</div>
      ${people || '<p class="facts">Nobody yet. Start with the four kinds of people below.</p>'}
      ${button('company-tasks', 'Add these steps to To-do')}</section>
    <section><h3>Who to look for</h3><div class="company-grid">${company.meet.map(item => `<article class="panel"><strong>${esc(item.who)}</strong><p>${esc(item.how)}</p><p class="facts">Ask: ${esc(item.ask)}</p></article>`).join('')}</div></section>`;
}

const facts = rows => `<div class="company-table"><table><tbody>${rows.map(row => `<tr><th scope="row">${esc(row[0])}</th>${row.slice(1).map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
function companyStep(company) {
  const block = part => `<section class="panel company-research"><div class="section-heading"><h3>${esc(part.title)}</h3><div class="company-sources">${source(part.source)}${(part.more || []).map(([label, url]) => source(url, esc(label))).join('')}</div></div>
    ${part.text ? `<p>${esc(part.text)}</p>` : ''}${part.rows ? facts(part.rows) : ''}${part.items ? facts(part.items.map(item => [item.name, item.role, item.note])) : ''}
    ${part.list ? `<ul>${part.list.map(item => `<li>${esc(item)}</li>`).join('')}</ul>` : ''}${part.note ? `<p class="facts">${esc(part.note)}</p>` : ''}</section>`;
  const {leadership, vision, money, products, culture, risks, words} = company.research;
  return `<p class="company-lead">${esc(company.summary)}</p>${[vision, products, money, leadership, culture, risks, words].map(block).join('')}`;
}

const coverage = fit => `Your resume shows ${fit.shown} of ${fit.total} things it asks for`;
const status = role => role.status === 'open' ? `Seen open${role.checked ? ` ${day(role.checked)}` : ''}` : role.status === 'past' ? 'Past posting' : 'Added by you';
function roleCards(company, pack, role, base) {
  const parsed = base ? parseResume(base) : null;
  return `<div class="company-roles">${rolesFor(company, pack).map(item => `<button type="button" class="company-role ${item.id === role.id ? 'active' : ''}" data-action="company-role" data-id="${esc(item.id)}" aria-pressed="${item.id === role.id}">
    <span class="pill ${item.status === 'past' ? 'amber' : 'muted'}">${esc(status(item))}</span><strong>${esc(item.title)}</strong><small>${esc([item.place, item.pay].filter(Boolean).join(' · '))}</small>
    ${item.warn ? `<span class="company-warn">${esc(item.warn)}</span>` : ''}
    <em>${pack.resumes[item.id] ? 'Resume saved' : parsed ? coverage(evidence(parsed, item)) : 'No resume yet'}</em></button>`).join('')}</div>
    <div class="company-row-actions">${button('company-posting', 'Add another posting')}${role.id.startsWith('my-role-') ? button('company-posting-remove', 'Remove this posting', `data-id="${esc(role.id)}"`, 'text-button') : ''}</div>`;
}

function baseForm(base, sample, cloud) {
  return `<section class="panel"><h3>${base ? 'Your main resume' : 'Start with your main resume'}</h3><p>Paste your full resume, or add a Word file. Each posting then gets its own copy. ${cloud ? 'Your résumé text and saved posting versions sync automatically to your signed-in account unless paused. No external AI is used; the uploaded file itself stays on your device.' : 'It stays in this browser.'}</p>
    <form id="companyResumeForm"><label>Resume text<textarea name="resume" rows="12" maxlength="20000" required placeholder="Paste your resume. Keep the section headings and the bullet points.">${esc(base)}</textarea></label>
    <p id="companyResumeError" class="form-error" role="alert" hidden></p>
    <div class="company-row-actions"><button class="btn" type="submit">Save main resume</button><label class="btn outline company-file">Add a Word file<input id="companyResumeFile" type="file" accept=".docx,.txt"></label>${sample ? button('company-sample', 'Use a made-up sample', '', 'text-button') : ''}${base ? button('company-base-close', 'Cancel', '', 'text-button') : ''}</div></form></section>`;
}

function resumesStep(company, pack, {role, base, sample, editingBase, vaultPanel}) {
  const roles = rolesFor(company, pack), cards = roleCards(company, pack, role, base);
  const past = onlyPast(roles) ? '<div class="notice amber">No open posting is on file. These are past descriptions, so use them to learn what the team looks for.</div>' : '';
  if (!base || editingBase) return `${past}${cards}${baseForm(base, sample, Boolean(vaultPanel))}`;
  const parsed = parseResume(base), fit = evidence(parsed, role), made = tailorResume(parsed, role), saved = pack.resumes[role.id];
  const draft = saved?.text || resumeText(made.resume), cut = weakest(made.resume, role), lines = pageLines(draft);
  const integrity=verifyResume(base,draft);
  const gaps = fit.rows.filter(row => row.state === 'gap');
  return `${past}${cards}
    <section class="panel"><div class="section-heading"><div><p class="eyebrow">${esc(status(role).toUpperCase())}</p><h3>${esc(role.title)}</h3></div>${source(role.url, 'Open posting')}</div>
      ${role.note ? `<p>${esc(role.note)}</p>` : ''}
      ${fit.checks.length ? `<h4>Check these yourself first</h4><ul>${fit.checks.map(item => `<li>${esc(item.text)}</li>`).join('')}</ul>` : ''}</section>
    <section class="panel"><div class="section-heading"><h3>What the posting asks for, and where you show it</h3><strong>${fit.shown} of ${fit.total} shown</strong></div>
      <ul class="company-evidence">${fit.rows.map(row => `<li class="${row.state}"><div><strong>${esc(row.text)}</strong><p>${row.state === 'shown' ? esc(row.bullet) : row.state === 'part' ? `${esc(row.bullet)}<br>Nothing yet for ${esc(row.missing.join(', '))}. Add it only if it is true.` : row.state === 'listed' ? `Only in your skills list: ${esc(row.skills.join(', '))}. Add a bullet that shows it, if you can.` : `Nothing yet for ${esc(row.terms.join(', '))}. Add it only if it is true.`}</p></div><span class="pill ${row.state === 'shown' ? '' : row.state === 'gap' ? 'amber' : 'muted'}">${({shown: 'Shown', part: 'Partly', listed: 'Listed only', gap: 'Gap'})[row.state]}</span></li>`).join('')}</ul>
      <p class="facts">This compares words with fixed rules. It is not a hiring score.</p></section>
    <section class="panel"><div class="section-heading"><h3>Resume for this posting</h3>${saved ? `<span class="pill">Saved ${esc(day(saved.savedAt.slice(0, 10)))}</span>` : ''}</div>
      <p>${saved ? 'This is your saved version.' : made.moved ? `${made.moved} ${made.moved === 1 ? 'line has' : 'lines have'} moved so the strongest match comes first. Every word is still yours.` : 'Your resume already leads with the strongest match, so nothing moved.'}</p>
      <p role="status" data-resume-integrity>${integrity.verified?'Source-verified: ':'Not source-verified: '}${esc(integrity.reason)}</p>
      <p class="facts">Copying and Word export require the original claims to be preserved. You can save edits as a draft; put new, accurate evidence in your main resume first.</p>
      <form id="companyTailoredForm" data-role="${esc(role.id)}"><label>Edit before you save<textarea name="resume" rows="22" maxlength="20000" required>${esc(draft)}</textarea></label>
        <div class="company-row-actions"><button class="btn" type="submit">Save this version</button>${button('company-docx', 'Download as Word')}${button('company-copy-resume', 'Copy text')}${saved ? button('company-retailor', 'Start again from my main resume', '', 'text-button') : ''}${button('company-base', 'Change my main resume', '', 'text-button')}</div></form>
      ${lines > 58 ? '<p class="notice amber">This may run past one page. Check it in Word before you send it.</p>' : ''}
      ${cut.length ? `<details><summary>If you need space, these lines match the posting least</summary><ul>${cut.map(bullet => `<li>${esc(bullet)}</li>`).join('')}</ul></details>` : ''}
      ${gaps.length ? `<details><summary>${gaps.length} ${gaps.length === 1 ? 'gap' : 'gaps'} to be ready to talk about</summary><ul>${gaps.map(row => `<li>${esc(row.text)}</li>`).join('')}</ul></details>` : ''}</section>`;
}

const from = {reported: 'Asked before', guide: 'From a prep guide', practice: 'Practice'};
function interviewStep(company, pack, {role, base, part}) {
  const current = company.interview.find(item => item.id === part) || company.interview[0], resume = parseResume(pack.resumes[role.id]?.text || base || '');
  const questions = [...current.questions, ...(current.id === 'technical' ? roleQuestions(role) : [])];
  const seen = new Set();
  return `<section class="panel"><div class="section-heading"><h3>What to expect</h3>${source(company.process.source)}</div>
      <ol class="company-process">${company.process.steps.map(item => `<li><strong>${esc(item.title)}</strong><p>${esc(item.text)}</p></li>`).join('')}</ol><p class="facts">${esc(company.process.note)}</p></section>
    <div class="tabs company-parts">${company.interview.map(item => `<button type="button" data-action="company-part" data-part="${esc(item.id)}" aria-pressed="${item === current}" class="${item === current ? 'active' : ''}">${esc(item.title)}</button>`).join('')}</div>
    <p class="company-lead">${esc(current.aim)} <span class="facts">Preparing for: ${esc(role.title)}.</span></p>
    <ol class="company-questions">${questions.map(item => { const story = storyFor(item, resume), again = seen.has(story); seen.add(story); return `<li class="panel"><div class="section-heading"><h4>${esc(item.q)}</h4><span class="pill ${item.from === 'reported' ? '' : 'muted'}">${from[item.from]}</span></div>
      <p>${esc(item.tip)}</p>${story ? `<p class="company-story"><span>From your resume${again ? ' (used above, so have a second story ready)' : ''}</span>${esc(story)}</p>` : ''}${source(item.source)}</li>`; }).join('')}</ol>
    <section class="panel company-ask"><p class="eyebrow">FINISH STRONG</p><h3>Three questions to ask them</h3><ol>${current.ask.map(item => `<li>${esc(item)}</li>`).join('')}</ol>${button('company-copy-ask', 'Copy these questions', `data-part="${esc(current.id)}"`)}</section>
    ${base ? '' : `<p class="notice">Add your main resume in the Resumes step to see which of your own stories fits each question.</p>`}`;
}

export function companyHeading(company, hissy) {
  const place = esc(company.base);
  const location = hissy ? ` · ${place} · researched ${esc(day(company.checked))}`
    : `<span class="company-base"><span> · </span>${place}</span>`;
  return `<div><p class="eyebrow">${hissy ? 'COMPANY PACKAGE' : 'Target a company'}</p><h2 id="companyTitle" tabindex="-1">${esc(company.name)}</h2><p class="subtitle">${esc(company.track)}${location}</p></div>`;
}

export function companyPage(company, pack, ui) {
  const open = unlocked(pack), step = steps.some(([key]) => key === ui.step) ? ui.step : 'network';
  const body = locked(step) && !open
    ? `<section class="panel company-locked"><p class="eyebrow">LOCKED</p><h3>${step === 'resumes' ? 'Your tailored resumes open' : 'Interview prep opens'} once someone agrees to introduce you</h3>
        <p>${step === 'resumes' ? 'You will get a separate resume for each posting, with what it asks for matched to your own lines.' : 'You will get four parts: informational, behavioral, technical, and team and culture fit. Each ends with three questions to ask.'}</p>
        <p class="facts">If a posting is about to close, apply on the employer's site now. This lock only affects this page.</p>${button('company-step', 'Work on my network', 'data-step="network"', 'btn')}</section>`
    : step === 'company' ? companyStep(company) : step === 'resumes' ? resumesStep(company, pack, ui) : step === 'interview' ? interviewStep(company, pack, ui) : networkStep(company, pack, ui, open);
  return `<div class="company-package" data-employer="${esc(company.id)}"><header class="company-head">${companyHeading(company, ui.hissy)}</header>
    <nav class="company-steps" aria-label="Package steps">${steps.map(([key, label], index) => `<button type="button" data-action="company-step" data-step="${key}" ${key === step ? 'aria-current="step"' : ''}><span>${index + 1}</span>${label}${locked(key) && !open ? '<small>Locked</small>' : ''}</button>`).join('')}</nav>
    <div class="company-body">${ui.vaultPanel && step==='resumes' ? '<section class="panel" data-resume-vault-panel>'+ui.vaultPanel+'</section>' : ''}${body}</div>
    <p class="facts">Facts were read on ${esc(day(company.checked))} and go out of date. Open the source before you rely on one. No AI service is used, and nothing you enter here is sent to the company.</p></div>`;
}

export function personForm(company, person) {
  return `<form id="companyPersonForm" data-id="${esc(person?.id || '')}"><div class="form-grid"><label>Name<input name="name" required maxlength="70" value="${esc(person?.name || '')}"></label><label>Job title<input name="title" maxlength="90" value="${esc(person?.title || '')}"></label>
    <label class="full">Where things stand<select name="stage">${stages.map(stage => `<option ${stage === person?.stage ? 'selected' : ''}>${esc(stage)}</option>`).join('')}</select></label>
    <label class="full">Who will they introduce you to?<input name="introTo" maxlength="120" value="${esc(person?.introTo || '')}" placeholder="A name or a team. Needed once they agree"></label></div>
    <p id="companyPersonError" class="form-error" role="alert" hidden></p>
    <div class="modal-actions"><button class="btn" type="submit">${person ? 'Save changes' : `Add to my ${esc(company.short)} list`}</button>${person ? button('company-person-remove', 'Remove', `data-id="${esc(person.id)}"`, 'text-button') : ''}</div></form>`;
}
export function messagesView(company, person, profile) {
  const drafts = messages(company, person, profile);
  return `<p>Edit these so they sound like you, then send them yourself.</p>${[['hello', 'First message'], ['intro', 'Asking for the introduction']].map(([key, label]) => `<label>${label}<textarea id="companyMessage-${key}" rows="7">${esc(drafts[key])}</textarea></label>${button('copy', 'Copy', `data-target="companyMessage-${key}"`)}`).join('')}`;
}
export const postingForm = () => `<form id="companyPostingForm"><p>Paste a job description from this company. It gets its own resume and practice questions.</p><label>Job title<input name="title" required maxlength="120"></label><label>Job description<textarea name="posting" rows="12" maxlength="30000" required placeholder="Include the duties and the qualifications, with their bullet points."></textarea></label>
  <p id="companyPostingError" class="form-error" role="alert" hidden></p><div class="modal-actions"><button class="btn" type="submit">Add this posting</button></div></form>`;

export function homeCard(company, pack) {
  const open = unlocked(pack), next = open ? (Object.keys(pack.resumes).length ? 'Practice for the interview' : 'Tailor your first resume') : pack.people.length ? 'Ask for an introduction' : 'Find your first contact';
  return `<section class="company-card panel"><div><p class="eyebrow">TARGET A COMPANY</p><strong>${esc(company.name)}: ${esc(company.track.toLowerCase())}</strong><p class="facts">Next: ${esc(next.toLowerCase())}. Company research, tailored resumes and interview prep in one place.</p></div>${button('company-open', 'Open package')}</section>`;
}


