// Optional, local draft suggestions. Only the existing profile fields can be saved.
import {suggestSchools} from './schools.mjs';
import {scanResume, relevance} from './resume-scan.mjs';

const degree = /^(?:(?:bachelor|master|doctor)(?:['’]s)?\b|associate(?:['’]s)? (?:of|in|degree)\b|(?:ph\.?d|mba|msba|msc|bsc|bba|m\.?s|b\.?s|b\.?a|m\.?a|b\.?eng|m\.?eng|b\.?tech|a\.?s|a\.?a)\.?(?=\s|,|$))/i;
const bullet = /^(?:[•●▪◦‣∙·■□➢✓]|[-–*](?=\s))\s*/;
const contact = /@|https?:|www\.|linkedin\.com|github\.com|(?:\d[\s().+-]*){10}/i;
const key = s => s.trim().toLowerCase().replace(/\s+/g,' ');
const clean = s => s.trim().replace(bullet,'').replace(/\s+/g,' ').trim();

// A review can start with Education, and acronyms like MBA are values here.
// The document tailoring parser treats the first block as a contact header.
export function sectionsForReview(text) {
  const sections=[];
  let current;
  for (const raw of text.slice(0,100000).split(/\r?\n/)) {
    const line=raw.trim().replace(/[\u200b\ufeff]/g,'');
    if (!line) continue;
    const heading=line.replace(/[:_—–-]+$/,'').trim();
    let kind;
    if (/^(?:education|academic background|academics|education & training)$/i.test(heading)) kind='school';
    else if (/^(?:(?:selected|personal|technical|academic|class|relevant|key|course|research|university|capstone|professional|side) +)*projects?$/i.test(heading)) kind='project';
    if (kind) {
      current={kind,lines:[]};
      sections.push(current);
    } else if (/^(?:[\w &/-]+ )?(?:experience|skills|certificates?|certifications?|employment|history|awards?|coursework|activities|volunteering|interests|references|summary|languages|leadership|publications|tools|qualifications|profile|contact|training|honors|competencies)(?: and .+|\s*:.*)?$/i.test(heading)) {
      current=null;
    } else if (current && current.lines.length<48) current.lines.push(line);
  }
  return sections;
}

export function reviewOptions(sections) {
  const options = {university:[], degree:[], experience:[]};
  const add = (field, value) => {
    const list = options[field];
    if (value && !contact.test(value) && list.length < (field === 'experience' ? 5 : 3) &&
        !list.some(item => key(item) === key(value))) list.push(value);
  };
  for (const {kind,lines} of sections) {
    if (kind === 'school' && (options.university.length < 3 || options.degree.length < 3)) {
      for (const raw of lines.slice(0,32)) {
        for (const part of raw.split(/\t|\s{2,}|\s*[|;]\s*|\s+[–—-]\s+(?=[A-Z])|,\s+(?=(?:B\.?[SA]|M\.?[SA]|MBA|PhD|Bachelor|Master)\b)/i)) {
          const line = clean(part);
          if (degree.test(line)) {
            const name = line.split(/\s+(?:GPA|expected|graduat(?:ion|ed)|(?:19|20)\d\d)\b/i)[0].replace(/[, –-]+$/,'');
            if (name.length <= 120) add('degree',name);
          } else if (line && !contact.test(line)) {
            for (const name of suggestSchools(line)) add('university',name);
          }
        }
      }
    } else if (kind === 'project' && options.experience.length < 5) {
      // Keep a title with its evidence. Never infer skills, dates or employers.
      let project = '';
      const list = bullet.test(lines[0]?.trim());
      for (const raw of lines.slice(0,48)) {
        if (/^(?:[\w &/-]+ )?(?:skills|tools|languages|coursework|certifications)\s*:/i.test(raw.trim())) break;
        if ((list || !bullet.test(raw.trim())) && project) { add('experience',project); project = ''; }
        const line = clean(raw);
        if (!line || contact.test(line) || line.length > 400) continue;
        if (!project) project = line;
        else if (project.length + line.length < 400) project += ' ' + line;
      }
      add('experience',project);
    }
  }
  return options;
}

// Compute the complete edit before changing any field. Recheck the live draft
// because the student may have edited it since the review opened.
export function draftEdits(fields, selections) {
  const edits = {};
  for (const {field, value} of selections) {
    if (!['degree','university','experience'].includes(field)) continue;
    const target = fields[field];
    if (!target || target.disabled) continue;
    const current = edits[field] ?? target.value;
    const item = value.trim();
    if (!item) throw Error('Enter a value or clear the selection.');
    if (field !== 'experience' && current.trim()) {
      if (key(current) === key(item)) continue;
      throw Error('Keep only one school or degree. Clear the existing field first to replace it.');
    }
    if (current.split('\n').some(row => key(row) === key(item))) continue;
    const next = current.trim() ? current.trimEnd() + '\n' + item : item;
    if (next.length > target.maxLength) throw Error('There is not enough space. Shorten your selection or choose fewer projects.');
    edits[field] = next;
  }
  return edits;
}

const labels = {university:'University or college', degree:'Degree or field of study', experience:'Project'};
export function showReview(form, out, options, close) {
  const fields = form.elements;
  const choices = [];
  const hint = document.createElement('p');
  hint.className = 'field-help';
  hint.textContent = 'Edit and check the items you want. Save your workspace to keep them.';
  out.replaceChildren(hint);
  for (const [field, label] of Object.entries(labels)) {
    const target = fields[field];
    if (target.disabled || (field !== 'experience' && target.value.trim())) continue;
    for (const value of options[field]) {
      if (target.value.split('\n').some(row => key(row) === key(value))) continue;
      const row = document.createElement('div');
      row.className = 'resume-choice';
      const pick = document.createElement('input');
      pick.type = 'checkbox';
      const caption = document.createElement('label');
      caption.append(pick, label);
      const edit = document.createElement(field === 'experience' ? 'textarea' : 'input');
      edit.value = value;
      edit.maxLength = target.maxLength;
      if (field === 'experience') edit.rows = value.length > 60 ? 3 : 2;
      pick.setAttribute('aria-label','Add ' + label.toLowerCase() + ' suggestion ' + (choices.length+1));
      if (field !== 'experience') edit.onkeydown = event => {
        if (event.key === 'Enter') { event.preventDefault(); pick.checked = true; }
      };
      edit.setAttribute('aria-label','Edit ' + label.toLowerCase() + ' suggestion ' + (choices.length+1));
      row.append(caption, edit);
      out.append(row);
      choices.push({field,pick,edit});
    }
  }
  if (!choices.length) { out.textContent = 'No new projects or education to add. You can enter details in your workspace.'; return; }
  const apply = document.createElement('button'), skip = document.createElement('button');
  apply.type = skip.type = 'button';
  apply.textContent = 'Add selected to draft';
  skip.textContent = 'Skip';
  skip.className = 'secondary';
  const status = document.createElement('p');
  status.setAttribute('role','status');
  status.className = 'field-help';
  out.append(apply,skip,status);
  skip.onclick = () => close();
  apply.onclick = () => {
    const selected = choices.filter(c => c.pick.checked).map(c => ({field:c.field,value:c.edit.value}));
    if (!selected.length) { status.textContent = 'Choose at least one suggestion or skip.'; return; }
    try {
      const edits = draftEdits(fields,selected);
      for (const [field,value] of Object.entries(edits)) fields[field].value = value;
      close(Object.keys(edits)[0]);
    } catch (error) { status.textContent = error.message; }
  };
}

function duration(months) {
  const years = Math.floor(months / 12), rest = months % 12;
  return [years && years + (years === 1 ? ' year' : ' years'),
    rest && rest + (rest === 1 ? ' month' : ' months')].filter(Boolean).join(' ');
}

// This is a read-only preview, separate from the choices that can be saved.
export function showWorkHistory(form, out, text) {
  const scan = scanResume(text);
  if (!scan.months) return;
  const details = document.createElement('details');
  details.className = 'resume-work';
  function line(tag, value, parent = details) {
    const element = document.createElement(tag);
    element.textContent = value;
    parent.append(element);
    return element;
  }
  line('summary', 'Estimated experience · ' + duration(scan.months));
  line('p', 'This estimate counts overlapping work dates once. It stays on this device and is never saved.').className = 'field-help';
  if (scan.titles.length) line('p', 'Recent roles include ' + scan.titles.join(', ') + '.');
  if (scan.industries.length) {
    const list = line('ul', '');
    const update = () => {
      const fields = ['industries', 'target_roles', 'career_focus', 'career_goal'];
      const profile = Object.fromEntries(fields.map(key => [key, form.elements[key]?.value || '']));
      if (profile.career_focus === 'other') profile.career_focus = form.elements.custom_focus?.value || '';
      const hasTargets = Object.values(profile).some(value => value.trim());
      list.replaceChildren();
      for (const item of relevance(scan, profile)) {
        line('li', item.industry + ' · ' + duration(item.months) + (hasTargets ? '. ' + item.why : ''), list);
      }
    };
    update();
    details.ontoggle = () => { if (details.open) update(); };
  }
  out.append(details);
}
