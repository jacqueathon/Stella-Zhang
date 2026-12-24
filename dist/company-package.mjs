// Company packages: network target, resume tailoring and interview evidence.
// Pure rules over the student's own text. Nothing is invented or sent anywhere, and no
// AI service is called. A tailored resume only reorders what the student wrote.
const text = value => String(value ?? '').trim();
const clip = (value, limit) => text(value).replace(/\s+/g, ' ').slice(0, limit);
export const stages = Object.freeze(['Found', 'Messaged', 'Spoke with them', 'Agreed to introduce me']);
export const introStage = stages[3];
export const introTarget = 1;
export const resumeLimit = 20000;

// What a posting can ask for, and the words that show it on a resume.
const lexicon = {
  SQL: ['sql'], Python: ['python', 'pandas'], Excel: ['excel', 'spreadsheet', 'pivot table', 'financial model'],
  Salesforce: ['salesforce'], Oracle: ['oracle'], 'Palantir Foundry': ['foundry'], Databricks: ['databricks', 'spark'],
  ERP: ['erp', 'sap', 'netsuite'], MRP: ['mrp'],
  Dashboards: ['dashboard', 'tableau', 'power bi', 'looker', 'data visuali'], Automation: ['automat', 'pipeline', 'etl', 'script'],
  Statistics: ['statistic', 'regression', 'experiment', 'a/b test'], 'Machine learning': ['machine learning', 'predictive model'],
  'Data analysis': ['analy', 'dataset', 'data set', 'metric', 'retention'],
  Presentations: ['presentation', 'presented', 'powerpoint', 'slide', 'briefed', 'executive', 'reported to'],
  'Process improvement': ['process', 'redesign', 'streamlin', 'bottleneck', 'efficien', 'reduced', 'cut ', 'faster', 'workflow'],
  'Project management': ['project', 'program ', 'programs', 'programme', 'milestone', 'deadline', 'pmp'],
  Stakeholders: ['stakeholder', 'cross-functional', 'partnered', 'client', 'sponsor', 'worked with', 'vendors and'],
  Leadership: ['led ', 'directed', 'managed a team', 'team of', 'coordinated', 'president', 'captain', 'mentored', 'trained'],
  Ownership: ['owned', 'founded', 'initiated', 'proposed', 'launched', 'led ', 'end to end', 'end-to-end', 'built'],
  Ambiguity: ['scoped', 'ambigu', 'from scratch', 'no clear', 'fragmented'],
  Strategy: ['strateg', 'recommend', 'trade-off', 'tradeoff', 'market research', 'business case', 'prioriti'],
  Operations: ['operation', 'logistics', 'fulfil'], Inventory: ['inventory', 'asset track', 'stock', 'warehouse'],
  'Supply chain': ['supply chain', 'procure', 'supplier', 'vendor', 'logistics'], Quality: ['quality', 'testing', 'tested', 'error', 'defect', 'audit'],
  Documentation: ['documentation', 'documented', 'procedure', 'sop ', 'sops', 'manual', 'guide'], Scheduling: ['schedul', 'coordinat', 'calendar', 'event'],
  Finance: ['budget', 'forecast', 'financ', 'cost ', 'costs', 'valuation'], Risk: ['risk', 'issue', 'contingenc'], 'Customer insight': ['customer', 'survey', 'user research'],
};
export const terms = Object.freeze(Object.keys(lexicon));
const patterns = Object.fromEntries(Object.entries(lexicon).map(([term, words]) =>
  [term, new RegExp(words.map(word => `(?<![a-z])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).join('|'), 'i')]));
export const termsIn = value => terms.filter(term => patterns[term].test(` ${value} `));

// ---- Network target ----
export function normalizePackage(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const people = (Array.isArray(source.people) ? source.people : []).filter(person => person && text(person.id) && text(person.name)).slice(0, 100)
    .map(person => ({
      id: clip(person.id, 80), name: clip(person.name, 70), title: clip(person.title, 90),
      stage: stages.includes(person.stage) ? person.stage : stages[0], introTo: clip(person.introTo, 120),
    }));
  const resumes = {};
  for (const [role, resume] of Object.entries(source.resumes && typeof source.resumes === 'object' ? source.resumes : {})) {
    if (/^[a-z0-9-]{1,80}$/.test(role) && text(resume?.text)) resumes[role] = {text: String(resume.text).slice(0, resumeLimit), savedAt: text(resume.savedAt).slice(0, 30)};
  }
  const roles = (Array.isArray(source.roles) ? source.roles : []).filter(role => role && /^my-role-[a-z0-9-]{1,60}$/.test(role.id) && text(role.title)).slice(0, 20)
    .map(role => ({
      id: role.id, title: clip(role.title, 120), status: 'added', checked: /^\d{4}-\d{2}-\d{2}$/.test(role.checked) ? role.checked : '', place: '', pay: '', url: '', note: 'You added this posting.',
      requirements: (Array.isArray(role.requirements) ? role.requirements : []).slice(0, 40).filter(item => text(item?.text)).map(item => ({
        text: clip(item.text, 300), ...(item.any === true ? {any: true} : {}), kind: ['duty', 'required', 'preferred', 'check'].includes(item.kind) ? item.kind : 'duty',
        ...(Array.isArray(item.terms) ? {terms: item.terms.filter(term => terms.includes(term))} : {}),
      })),
    }));
  return {people, resumes, roles};
}
export function normalizePackages(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result = {};
  for (const [id, entry] of Object.entries(value)) {
    if (!/^[a-z0-9-]{1,40}$/.test(id)) continue;
    const pack = normalizePackage(entry);
    if (pack.people.length || pack.roles.length || Object.keys(pack.resumes).length) result[id] = pack;
  }
  return result;
}
export const introducers = pack => pack.people.filter(person => person.stage === introStage);
export const unlocked = pack => introducers(pack).length >= introTarget;

export function savePerson(pack, values, id) {
  const name = clip(values.name, 70);
  if (!name) throw new Error('Enter the person’s name.');
  const stage = stages.includes(values.stage) ? values.stage : stages[0];
  const introTo = clip(values.introTo, 120);
  if (stage === introStage && !introTo) throw new Error('Say who they will introduce you to, such as a name or a team.');
  if (pack.people.some(person => person.id !== id && person.name.toLowerCase() === name.toLowerCase())) throw new Error(`${name} is already on this list.`);
  const person = {id, name, title: clip(values.title, 90), stage, introTo};
  const people = pack.people.some(item => item.id === id) ? pack.people.map(item => item.id === id ? person : item) : [...pack.people, person];
  return {...pack, people};
}

// People the student already recorded elsewhere in the app who work at this company.
export function knownPeople(company, pack, ...lists) {
  const listed = new Set(pack.people.map(person => person.name.toLowerCase()));
  const found = [];
  for (const person of lists.flat().filter(Boolean)) {
    const employer = text(person.company).toLowerCase().replace(/[.,]|\b(inc|llc|corp)\b/g, '').trim();
    const name = clip(person.name, 70);
    if (!name || !company.aliases.includes(employer) || listed.has(name.toLowerCase())) continue;
    listed.add(name.toLowerCase());
    found.push({name, title: clip(person.title, 90)});
  }
  return found.slice(0, 12);
}

export function messages(company, person, profile = {}) {
  const first = text(person?.name).split(' ')[0] || '[Name]', me = text(profile.name) || '[Your name]';
  const study = [text(profile.degree), text(profile.university)].filter(Boolean).join(' at ') || '[your degree and university]';
  return {
    hello: `Hi ${first}, I'm studying ${study} and hoping to join ${company.short} in ${company.track.toLowerCase()}. Your path into the company is close to the one I'm on. Could I ask you two or three questions about the work, in 20 minutes, whenever suits you?\n\nThank you,\n${me}`,
    intro: `Hi ${first}, thank you for talking with me. It helped me understand the team. Would you be comfortable introducing me to ${text(person?.introTo) || 'someone on the operations team'}? I can send you a short note to forward, so it takes you a minute. If it isn't a good time, I completely understand.\n\n${me}`,
  };
}

// ---- Roles ----
const conditionLine = /\b(u\.?s\.? person|citizen|clearance|sponsor|degree|bachelor|master|years?\b.*\bexperience|\d\+? years|start full time|authori[sz]ed to work|relocat|travel)\b/i;
const dutyHead = /^(what you.?ll do|responsibilit|duties|about the (job|role)|the role|day to day)/i;
const requiredHead = /^((required|minimum|basic) qualif|qualifications|requirements|what we.?re looking for|you have)/i;
const preferredHead = /^(preferred|nice to have|bonus|desired)/i;
const stopHead = /^(benefits|compensation|salary|about (us|the company)|equal opportunity|data privacy|perks|how to apply)/i;
const bulletMark = /^\s*(?:[•●▪◦‣∙·]|[-–*](?=\s))\s*/;

export function readPosting(title, source, id, today = '') {
  const name = clip(title, 120);
  if (!name) throw new Error('Enter the job title.');
  if (text(source).length < 120) throw new Error('Paste the whole job description, including the duties and qualifications.');
  let kind = '';
  const requirements = [];
  for (const raw of String(source).slice(0, 30000).split(/\r?\n/)) {
    const marked = bulletMark.test(raw), line = clip(raw.replace(bulletMark, ''), 300);
    if (!line) continue;
    const head = line.replace(/[:*#]/g, '').trim();
    if (!marked && head.length < 60) {
      if (stopHead.test(head)) { kind = 'stop'; continue; }
      if (preferredHead.test(head)) { kind = 'preferred'; continue; }
      if (requiredHead.test(head)) { kind = 'required'; continue; }
      if (dutyHead.test(head)) { kind = 'duty'; continue; }
    }
    if (kind === 'stop' || (!marked && !kind) || line.length < 12) continue;
    const found = termsIn(line);
    if (conditionLine.test(line)) requirements.push({text: line, kind: 'check'});
    else if (found.length) requirements.push({text: line, kind: kind || 'duty', terms: found, ...(found.length > 1 && /\bor\b|e\.g\.|such as/i.test(line) ? {any: true} : {})});
    if (requirements.length === 40) break;
  }
  if (!requirements.some(item => item.terms)) throw new Error('No duties or skills could be read. Paste the part with the bullet points.');
  return {id, title: name, status: 'added', checked: today, requirements};
}
const order = {open: 0, added: 0, past: 1};
export const rolesFor = (company, pack) => [...pack.roles, ...company.roles].sort((a, b) => order[a.status] - order[b.status]);
export const onlyPast = roles => roles.length > 0 && roles.every(role => role.status === 'past');

// ---- Resume ----
const sectionNames = /^(education|(technical |relevant |core )?skills|(relevant |work |professional )?experience|employment|projects?|leadership( experience| & activities)?|activities|awards?|certifications?|summary|objective|coursework|volunteer( experience)?|honors)$/i;
const isHeading = line => {
  const bare = line.replace(/[:_]+$/, '').trim();
  return bare.length < 45 && (sectionNames.test(bare) || (/^[A-Z][A-Z &/-]{3,}$/.test(bare) && bare.split(/\s+/).length <= 4));
};

export function parseResume(source) {
  const resume = {header: [], sections: []};
  let section = null, entry = null;
  for (const raw of String(source ?? '').slice(0, resumeLimit).replace(/\u200b/g, '').split(/\r?\n/)) {
    const line = raw.replace(/\u00a0/g, ' ').trimEnd();
    if (!line.trim()) continue;
    if (!bulletMark.test(line) && isHeading(line.trim()) && (section || resume.header.length)) {
      section = {title: line.trim().replace(/[:_]+$/, ''), entries: []};
      resume.sections.push(section); entry = null; continue;
    }
    if (!section) { resume.header.push(line.trim()); continue; }
    if (bulletMark.test(line)) {
      if (!entry) { entry = {lines: [], bullets: []}; section.entries.push(entry); }
      entry.bullets.push(line.replace(bulletMark, '').trim());
    } else {
      if (!entry || entry.bullets.length) { entry = {lines: [], bullets: []}; section.entries.push(entry); }
      entry.lines.push(line.trim());
    }
  }
  return resume;
}
export function resumeText(resume) {
  const lines = [...resume.header];
  for (const section of resume.sections) {
    lines.push('', section.title);
    section.entries.forEach((entry, index) => {
      if (index && (entry.bullets.length || section.entries[index - 1].bullets.length)) lines.push('');
      lines.push(...entry.lines, ...entry.bullets.map(bullet => `• ${bullet}`));
    });
  }
  return lines.join('\n').trim();
}

const weight = {required: 3, preferred: 2, duty: 2};
const asks = role => role.requirements.filter(item => item.terms?.length);
function bulletScore(bullet, role) {
  const have = new Set(termsIn(bullet));
  let score = asks(role).reduce((sum, item) => sum + (item.terms.some(term => have.has(term)) ? weight[item.kind] || 1 : 0), 0);
  if (score && /\d/.test(bullet)) score += 1;
  return score;
}
const allBullets = resume => resume.sections.flatMap(section => section.entries.flatMap(entry => entry.bullets));
const isSkills = section => /skill/i.test(section.title);

// Reorders bullets inside each job, and skills inside each skills line, so the parts that
// answer this posting come first. Every word stays as the student wrote it.
export function tailorResume(resume, role) {
  let moved = 0;
  const wanted = new Set(asks(role).flatMap(item => item.terms));
  const sections = resume.sections.map(section => ({...section, entries: section.entries.map(entry => {
    const bullets = entry.bullets.map((bullet, index) => ({bullet, index, score: bulletScore(bullet, role)}))
      .sort((a, b) => b.score - a.score || a.index - b.index);
    moved += bullets.filter((item, index) => item.index !== index).length;
    const lines = !isSkills(section) ? entry.lines : entry.lines.map(line => {
      const [, label = '', rest] = line.match(/^([^:,]{2,30}:\s*)?(.*)$/);
      if (/[()]/.test(rest) || !rest.includes(',')) return line;
      const skills = rest.split(/,\s*/).filter(Boolean).map((skill, index) => ({skill, index, hit: termsIn(skill).some(term => wanted.has(term)) ? 0 : 1}));
      const sorted = [...skills].sort((a, b) => a.hit - b.hit || a.index - b.index);
      if (sorted.some((item, index) => item.index !== index)) moved++;
      return label + sorted.map(item => item.skill).join(', ');
    });
    return {lines, bullets: bullets.map(item => item.bullet)};
  })}));
  return {resume: {...resume, sections}, moved};
}

// For each thing the posting asks for: the best line on the resume, or a gap.
export function evidence(resume, role) {
  const bullets = allBullets(resume), skills = resume.sections.filter(isSkills).flatMap(section => section.entries.flatMap(entry => [...entry.lines, ...entry.bullets])).join(', ');
  const listed = new Set(termsIn(skills));
  const rows = asks(role).map(item => {
    const best = bullets.map(bullet => ({bullet, hits: termsIn(bullet).filter(term => item.terms.includes(term)).length + (/\d/.test(bullet) ? 0.5 : 0)}))
      .filter(entry => entry.hits >= 1).sort((a, b) => b.hits - a.hits)[0];
    const skill = item.terms.filter(term => listed.has(term));
    const proved = new Set(bullets.flatMap(termsIn)), missing = item.terms.filter(term => !proved.has(term) && !listed.has(term));
    // `any` marks a list where one is enough, such as "Salesforce, Oracle or SQL".
    const part = Boolean(best) && !item.any && missing.length >= item.terms.length / 2;
    return {...item, bullet: best?.bullet || '', skills: skill, missing, state: part ? 'part' : best ? 'shown' : skill.length ? 'listed' : 'gap'};
  });
  return {rows, checks: role.requirements.filter(item => item.kind === 'check'), shown: rows.filter(row => row.state === 'shown').length, total: rows.length};
}

// Bullets that answer nothing in the posting. Offered as the first to cut when space is short.
export const weakest = (resume, role) => allBullets(resume).filter(bullet => !bulletScore(bullet, role)).slice(0, 4);
export const pageLines = source => String(source).split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 115)), 0);

// The student's own line that best answers an interview question.
export function storyFor(question, resume) {
  if (!question.terms?.length) return '';
  return allBullets(resume).map(bullet => ({bullet, score: termsIn(bullet).filter(term => question.terms.includes(term)).length + (/\d/.test(bullet) ? 0.5 : 0)}))
    .filter(item => item.score >= 1).sort((a, b) => b.score - a.score)[0]?.bullet || '';
}
// One extra question per skill this posting stresses, so practice differs by role.
export function roleQuestions(role) {
  return asks(role).filter(item => item.kind !== 'preferred').slice(0, 3)
    .map(item => ({q: `The posting says: "${item.text}". When have you done something like it?`, from: 'practice', terms: item.terms, tip: 'Give one example with a result. If you have none, say how you would start.'}));
}

export function nextSteps(company, today) {
  const add = days => { const [y, m, d] = today.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10); };
  return [
    {title: `Message three people who work at ${company.short}`, due: add(2), priority: 'High'},
    {title: `Ask one ${company.short} contact for an introduction`, due: add(9), priority: 'High'},
    {title: `Check that the ${company.short} postings are still open`, due: add(3), priority: 'Medium'},
  ];
}
