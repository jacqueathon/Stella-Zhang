// Markup for the career style questionnaire: the invitation, the About you step, one
// question per screen, and the results. app.mjs owns state and click handling.
import {escapeHtml as esc} from './core.mjs';
import {styleQuestions, scoreStyle, matchFamilies, describeStyle, rolesFor, targetIndustries, lookingFor} from './career-style.mjs';

// The stylesheet is added on first use so both entry pages pick it up without editing them.
export function ensureStyleStyles(doc = globalThis.document) {
  if (!doc?.head || doc.getElementById('career-style-style')) return;
  const link = doc.createElement('link');
  link.id = 'career-style-style';
  link.rel = 'stylesheet';
  link.href = '/career-style.css';
  doc.head.append(link);
}

const disclaimer = 'A reflection tool, not a test. It borrows ideas from Myers-Briggs preferences and CliftonStrengths domains but is neither assessment and is not affiliated with them. It does not measure ability.';

export const styleIntro = (firstName, {resume = 0} = {}) => `<div class="style-intro">
  <p class="style-lead">${esc(firstName)}, three minutes now makes everything here more useful to you.</p>
  <ol class="style-steps"><li><strong>About you.</strong> Your contact details and the industries you are aiming for.</li>
    <li><strong>Sixteen quick questions.</strong> There are no right answers. Pick what sounds most like you.</li>
    <li><strong>Your working style.</strong> See the kinds of jobs that reward how you like to work, and why.</li></ol>
  <p class="facts">${disclaimer}</p>
  <div class="modal-actions"><button type="button" class="btn" data-action="style-start">${resume ? `Continue (${resume} of ${styleQuestions.length} answered)` : 'Start'}</button>
    <button type="button" class="btn outline" data-action="style-skip">Not now</button></div></div>`;

const input = (label, name, value, extra = '') => `<label>${label}<input name="${name}" value="${esc(value ?? '')}" ${extra}></label>`;

// account: {email} for a signed-in customer, whose email is fixed by their account.
export function aboutForm(about = {}, {account = null, demo = false} = {}) {
  const chosen = new Set(about.industries || []);
  return `<form id="styleAboutForm" novalidate>
    <p class="style-progress-label">Step 1 of 3 · About you</p>
    <p class="facts">${demo ? 'This is a demo profile. Anything you type stays in this browser.' : 'Saved with your workspace. Only you can see it.'}</p>
    <p id="styleAboutError" class="cap-error" role="alert" hidden></p>
    <div class="form-grid">
      ${input('Name you go by', 'name', about.name, 'required maxlength="70" autocomplete="name"')}
      ${input('Email', 'email', account?.email ?? about.email, `type="email" maxlength="120" autocomplete="email"${account?.email ? ' readonly aria-describedby="styleEmailNote"' : ''}`)}
      ${input('Phone (optional)', 'phone', about.phone, 'type="tel" maxlength="30" autocomplete="tel" placeholder="(949) 555-0100" aria-describedby="stylePhoneNote"')}
      <label>What are you looking for?<select name="seeking"><option value="">Choose one</option>${lookingFor.map(option => `<option${option === about.seeking ? ' selected' : ''}>${esc(option)}</option>`).join('')}</select></label>
    </div>
    ${account?.email ? '<p class="facts" id="styleEmailNote">Your email comes from your account.</p>' : ''}
    <p class="facts" id="stylePhoneNote">Your phone number is kept so it is to hand when you fill in applications. HydraStack does not call or text you.</p>
    <fieldset class="style-chips"><legend>Industries you are aiming for (choose any)</legend>
      ${targetIndustries.map(name => `<label><input type="checkbox" name="industries" value="${esc(name)}"${chosen.has(name) ? ' checked' : ''}><span>${esc(name)}</span></label>`).join('')}</fieldset>
    <div class="form-grid">${input('Another industry (optional)', 'otherIndustry', about.otherIndustry, 'maxlength="60"')}
      ${input('Job titles you have in mind (optional)', 'roles', about.roles, 'maxlength="200" placeholder="Marketing analyst, product analyst"')}</div>
    ${input('LinkedIn profile (optional)', 'linkedin', about.linkedin, 'maxlength="200" placeholder="linkedin.com/in/name" inputmode="url"')}
    <div class="form-actions"><button type="submit" class="btn outline" formnovalidate name="pause" value="yes">Save for later</button><button class="btn">Next: the questions</button></div>
  </form>`;
}

// Options are shown in a fixed but varied order so the first choice is not always the same kind.
export function displayOrder(question, index) {
  const options = [...question.options];
  if (question.kind === 'axis') return index % 4 === 0 ? options : index % 4 === 2 ? options.reverse() : [options[1], options[3], options[0], options[2]];
  const turn = index % options.length;
  return [...options.slice(turn), ...options.slice(0, turn)];
}

export function questionStep(index, answers = {}) {
  const question = styleQuestions[index], total = styleQuestions.length;
  const done = Object.keys(answers).length;
  return `<div class="style-question" data-index="${index}">
    <p class="style-progress-label">Step 2 of 3 · Question ${index + 1} of ${total}</p>
    <div class="style-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}" aria-label="Questions answered"><span style="width:${Math.round(100 * done / total)}%"></span></div>
    <h3 id="styleQuestion" tabindex="-1">${esc(question.prompt)}</h3>
    <div class="style-options" role="group" aria-labelledby="styleQuestion">${displayOrder(question, index).map(option =>
      `<button type="button" class="style-option${answers[question.id] === option.key ? ' is-chosen' : ''}" data-action="style-answer" data-question="${question.id}" data-key="${option.key}" aria-pressed="${answers[question.id] === option.key}">${esc(option.text)}</button>`).join('')}</div>
    <div class="form-actions"><button type="button" class="btn outline" data-action="style-back" data-index="${index}">Back</button>
      ${answers[question.id] ? `<button type="button" class="btn" data-action="style-next" data-index="${index}">${index + 1 === total ? 'See my results' : 'Next'}</button>` : ''}</div>
  </div>`;
}

function axisRow(axis) {
  const left = Math.round(50 - axis.value * 50);
  return `<div class="style-axis"><div class="style-axis-head"><strong>${esc(axis.name)}</strong><span class="pill">${esc(axis.label)}</span></div>
    <div class="style-axis-track" role="img" aria-label="${esc(axis.name)}: ${esc(axis.label)}"><span class="style-axis-dot" style="left:${left}%"></span></div>
    <div class="style-axis-ends"><span>${esc(axis.plus)}</span><span>${esc(axis.minus)}</span></div>
    <p class="facts">${esc(axis.text)}</p></div>`;
}

function familyCard(item, jobs, rank) {
  const roles = rolesFor(item, jobs);
  return `<article class="card style-family${rank === 0 ? ' is-top' : ''}">
    <div class="style-family-head"><div><p class="eyebrow">${rank === 0 ? 'CLOSEST MATCH' : `MATCH ${rank + 1}`}</p><h4>${esc(item.name)}</h4></div>
      <div class="style-score" role="img" aria-label="Match ${item.score} out of 100"><b>${item.score}</b><small>/ 100</small></div></div>
    <p>The work: ${esc(item.daily)}.</p>
    ${item.reasons.length ? `<ul class="style-reasons">${item.reasons.map(reason => `<li>${esc(reason)}</li>`).join('')}</ul>` : ''}
    ${item.stated ? '<p class="style-note">It also lines up with the focus or job titles you gave.</p>' : ''}
    ${item.skilled.length ? `<p class="style-note">Skills you already list that count here: ${esc(item.skilled.join(', '))}.</p>` : ''}
    ${item.stretch ? `<p class="style-stretch">${esc(item.stretch)}</p>` : ''}
    <p class="facts">Titles to search for: ${esc(item.titles.join(', '))}.</p>
    ${roles.length ? `<div class="style-roles"><span>Archived examples · recheck availability</span>${roles.map(job => `<button type="button" class="text-button" data-action="job" data-id="${esc(job.id)}">${esc(job.title)} · ${esc(job.company)}</button>`).join('')}</div>` : ''}
  </article>`;
}

// style: stored questionnaire state. profile: the student's profile. jobs: roles already in the app.
// extra: optional HTML placed after the kinds of work, such as matching events.
export function resultsView(style, profile, jobs = [], extra = '') {
  const result = scoreStyle(style.answers), view = describeStyle(result);
  const matches = matchFamilies(result, profile, style.about || {});
  const letters = result.letters.includes('·') ? '' : result.letters;
  return `<div class="style-results">
    <p class="style-progress-label">Step 3 of 3 · Your working style</p>
    <p class="style-lead">You lead with <strong>${esc(view.domains[0].name.toLowerCase())}</strong> and <strong>${esc(view.domains[1].name.toLowerCase())}</strong>.</p>
    <section><h3>How you prefer to work</h3><div class="style-axes">${view.axes.map(axisRow).join('')}</div>
      ${letters ? `<p class="facts">If you know Myers-Briggs letters, these answers lean ${esc(letters.split('').join(' · '))}. That is an informal reading of sixteen questions, not an MBTI result.</p>` : ''}</section>
    <section><h3>Where your energy goes</h3><div class="style-domains">${view.domains.map(domain => `<div class="style-domain"><div class="style-domain-head"><strong>${esc(domain.name)}</strong><span>${Math.round(domain.share * 100)}%</span></div>
      <div class="style-bar"><span style="width:${Math.round(domain.share * 100)}%"></span></div><p class="facts">${esc(domain.text)}</p></div>`).join('')}</div></section>
    <section><h3>Kinds of work that fit how you like to work</h3>
      <p class="facts">Each score compares your answers with the style a kind of work tends to reward. Your stated focus and skills nudge the order. A lower score means a different day-to-day, not that you could not do it.</p>
      <div class="style-families">${matches.slice(0, 5).map((item, rank) => familyCard(item, jobs, rank)).join('')}</div>
      <details class="style-rest"><summary>See all ${matches.length} kinds of work</summary><ol>${matches.map(item => `<li><span>${esc(item.name)}</span><b>${item.score}</b></li>`).join('')}</ol></details></section>
    ${extra}
    <p class="facts">${disclaimer}</p>
    <div class="modal-actions"><button type="button" class="btn" data-action="style-task" data-family="${esc(matches[0].id)}">Add a next step to To-do</button>
      <button type="button" class="btn outline" data-action="style-retake">Retake the questions</button>
      <button type="button" class="btn outline" data-action="style-about">Edit About you</button>
      <button type="button" class="btn outline" data-action="close">Done</button></div></div>`;
}

// Card for the home page: an invitation until the questionnaire is finished, then a summary.
export function styleCard(style, profile) {
  const answered = Object.keys(style?.answers || {}).length;
  if (!style?.completedAt) {
    return `<section class="panel style-card"><div><p class="eyebrow">CAREER STYLE · 3 MINUTES</p><h3>${answered ? 'Pick up where you left off.' : 'Which kinds of work fit how you like to work?'}</h3>
      <p class="facts">${answered ? `${answered} of ${styleQuestions.length} questions answered.` : 'Sixteen quick questions about how you work, matched to kinds of jobs. No right answers.'}</p></div>
      <button type="button" class="btn" data-action="${answered || style?.about ? 'style-start' : 'style-open'}">${answered ? 'Continue' : 'Take the questionnaire'}</button></section>`;
  }
  const result = scoreStyle(style.answers), view = describeStyle(result);
  const top = matchFamilies(result, profile, style.about || {}).slice(0, 3);
  return `<section class="panel style-card is-done"><div><p class="eyebrow">YOUR CAREER STYLE</p><h3>${esc(view.domains[0].name)} · ${esc(view.domains[1].name)}</h3>
    <p class="facts">Closest kinds of work: ${top.map(item => `${esc(item.name)} (${item.score})`).join(' · ')}</p></div>
    <button type="button" class="btn outline" data-action="style-results">See my results</button></section>`;
}

export {disclaimer as styleDisclaimer};
