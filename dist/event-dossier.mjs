// Event dossier: turns an event record and a student profile into a briefing with an
// itinerary, speaker notes, questions to ask and an honest read on relevance.
// Pure functions only: no DOM, no network and no language model. Everything is built
// from the event record and the profile with the rules below, so results are repeatable.

// ---- Themes ---------------------------------------------------------------------
// One shared vocabulary links what an event is about to what a student is aiming for.
export const themes = Object.freeze({
  data: {label: 'data and analytics', words: /\b(data|analytics?|analyst|sql|python|tableau|power bi|statistics?|machine learning|ml|ai|artificial intelligence|forecast\w*|modell?ing|dashboard\w*|research|evidence|insights?)\b/i},
  marketing: {label: 'marketing and growth', words: /\b(marketing|brand\w*|campaigns?|social media|content|creators?|growth|seo|advertis\w*|customer insights?|instagram|linkedin marketing|audience)\b/i},
  finance: {label: 'finance and investment', words: /\b(financ\w*|investment\w*|private equity|m&a|mergers?|acquisitions?|banking|accounting|valuation|deal\w*|economic\w*|wealth|cfo|budget\w*|affordability|costs?)\b/i},
  healthcare: {label: 'health care', words: /\b(health ?care|health|medical|hospital|clinical|patients?|pharma\w*|biotech|life ?sciences?|epidemiolog\w*|hhs|nursing)\b/i},
  technology: {label: 'technology', words: /\b(technology|tech|software|engineering|cloud|digital|product|saas|platforms?|ai|automation|developer\w*)\b/i},
  cybersecurity: {label: 'cybersecurity', words: /\b(cyber\w*|security|zero trust|ciso|incident response|threats?|infosec|data protection)\b/i},
  entrepreneurship: {label: 'entrepreneurship', words: /\b(entrepreneur\w*|start-?ups?|ventures?|founders?|business model|pitch\w*|new venture|innovation|concept paper)\b/i},
  policy: {label: 'policy and government', words: /\b(polic(?:y|ies)|government|public|regulat\w*|legislat\w*|federal|state)\b/i},
  strategy: {label: 'consulting and strategy', words: /\b(strateg\w*|consult\w*|advisory|operations|supply chain|leadership|management|transformation)\b/i},
  law: {label: 'law and compliance', words: /\b(law|legal|litigation|compliance|counsel|attorney\w*)\b/i},
  media: {label: 'media and communications', words: /\b(media|communications?|journalis\w*|report(?:er|ing)|news|podcast\w*|storytelling|creators?)\b/i},
  careers: {label: 'hiring and careers', words: /\b(career fair|career|recruit\w*|hiring|internships?|talent|employers?)\b/i},
});
const themeKeys = Object.keys(themes);

const focusThemes = [
  [/marketing|growth/i, ['marketing', 'data']], [/data|analytics/i, ['data', 'technology']],
  [/finance|business|accounting|audit/i, ['finance', 'strategy']], [/consult|strategy|operations|supply/i, ['strategy', 'finance']],
  [/cyber/i, ['cybersecurity', 'technology']], [/software|technology|engineering|product/i, ['technology', 'data']],
  [/health|nursing|biology|life science/i, ['healthcare']], [/government|policy|nonprofit|social/i, ['policy']],
  [/law|compliance/i, ['law', 'policy']], [/media|arts|entertainment|design/i, ['media', 'marketing']],
  [/sales|partnership/i, ['marketing', 'strategy']], [/human resources/i, ['careers', 'strategy']],
  [/research|academia|education/i, ['data', 'policy']],
];

const text = value => String(value ?? '').trim();
const list = value => Array.isArray(value) ? value.map(text).filter(Boolean) : text(value).split(/[,;\n]/).map(part => part.trim()).filter(Boolean);
const firstName = name => text(name).split(/\s+/)[0] || 'there';
const sentenceList = items => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

export function detectThemes(value) {
  const source = text(value);
  return themeKeys.filter(key => themes[key].words.test(source));
}

// What the student is aiming at, as weighted themes with the reason each one counts.
export function profileThemes(profile = {}) {
  const found = new Map();
  const add = (key, weight, because) => {
    const entry = found.get(key) || {theme: key, weight: 0, because: []};
    entry.weight += weight;
    if (because && !entry.because.includes(because)) entry.because.push(because);
    found.set(key, entry);
  };
  const focus = text(profile.focus);
  for (const [pattern, keys] of focusThemes) {
    if (pattern.test(focus)) keys.forEach((key, index) => add(key, index ? 1.5 : 3, `your focus is ${focus}`));
  }
  for (const industry of list(profile.industries)) for (const key of detectThemes(industry)) add(key, 2, `you listed ${industry} as a target industry`);
  for (const role of list(profile.roles)) for (const key of detectThemes(role)) add(key, 2, `you are aiming for ${role} roles`);
  for (const skill of list(profile.skills)) for (const key of detectThemes(skill)) add(key, 1, `your skills include ${skill}`);
  for (const key of detectThemes(profile.goal)) add(key, 1, 'it matches your stated goal');
  // Kinds of work the career style questionnaire points to. They count for less than
  // anything the student has stated outright.
  // Each theme is added once, credited to the closest kind of work that covers it.
  const styled = new Set();
  for (const fit of Array.isArray(profile.styleFits) ? profile.styleFits : []) {
    for (const key of detectThemes(fit.hint)) {
      if (styled.has(key)) continue;
      styled.add(key);
      add(key, 1.5, `your career style answers point towards ${text(fit.name).toLowerCase()}`);
    }
  }
  return [...found.values()].sort((a, b) => b.weight - a.weight);
}

// Themes an event is about, most central first. Declared themes are ordered by the
// researcher; themes only detected in the text count for less.
function eventThemes(event) {
  const declared = Array.isArray(event.themes) ? event.themes.filter(key => themes[key]) : [];
  const detected = detectThemes([event.title, event.description, (event.tags || []).join(' '), (event.agenda || []).map(item => item.title).join(' ')].join(' '));
  const weights = new Map();
  declared.forEach((key, index) => weights.set(key, index === 0 ? 1 : index === 1 ? 0.7 : 0.4));
  // Pasted events have no researcher ordering, so every detected theme counts equally.
  for (const key of detected) if (!weights.has(key)) weights.set(key, declared.length ? 0.25 : 0.6);
  return weights;
}

// ---- Relevance ------------------------------------------------------------------
export function eventRelevance(event, profile) {
  const mine = profileThemes(profile);
  const weights = eventThemes(event);
  const about = [...weights.keys()];
  const matches = mine.filter(entry => weights.has(entry.theme));
  const top = mine[0]?.weight || 1;
  // How central each shared theme is to the event, scaled by how much it matters to the
  // student. An event whose main theme is the student's main aim scores 100.
  const matched = matches.reduce((sum, entry) => sum + entry.weight / top * weights.get(entry.theme), 0);
  const open = weights.get('careers') === 1;
  // Open hiring events are useful to almost everyone, so they never score as a stretch.
  const score = Math.max(Math.round(100 * Math.min(1, matched)), open ? 55 : 0);
  const label = score >= 60 ? 'Strong fit' : score >= 30 ? 'Worth a look' : 'A stretch';
  const reasons = [...matches].sort((a, b) => b.weight * weights.get(b.theme) - a.weight * weights.get(a.theme)).slice(0, 3)
    .map(entry => `${weights.get(entry.theme) === 1 ? 'Its main subject is' : 'It touches'} ${themes[entry.theme].label}, and ${entry.because[0]}.`);
  if (open) reasons.push('Employers come to recruit, so you can ask about roles directly.');
  const outside = about.filter(key => !mine.some(entry => entry.theme === key)).map(key => themes[key].label);
  const gaps = [];
  if (!matches.length && !open) {
    gaps.push(`This event is mainly about ${sentenceList(outside.slice(0, 3)) || 'topics outside your profile'}. Nothing in your profile points there yet, so treat it as exploration.`);
  } else if (outside.length) {
    gaps.push(`It also covers ${sentenceList(outside.slice(0, 3))}, which your profile does not mention.`);
  }
  return {score, label, reasons, gaps, themes: about, matchedThemes: matches.map(entry => entry.theme)};
}

// ---- Speakers -------------------------------------------------------------------
const kinds = [
  ['journalist', /\b(reporter|correspondent|editor|journalist|host|podcaster)\b/i],
  ['security', /\b(ciso|chief information security|security officer)\b/i],
  ['recruiter', /\b(recruit\w*|talent acquisition|university relations)\b/i],
  ['founder', /\b(founder|co-?founder|entrepreneur)\b/i],
  ['academic', /\b(professor|faculty|dean|researcher|lecturer)\b/i],
  ['clinician', /\b(md|medical director|physician|chief medical|nurse)\b/i],
  ['investor', /\b(investor|venture|private equity|portfolio|general partner)\b/i],
  ['marketer', /\b(marketing|strategist|brand|social media|instructor)\b/i],
  ['leader', /\b(chief|ceo|cfo|coo|cio|president|chair\w*|vice president|vp|head of|director|executive|partner)\b/i],
];
export function speakerKind(speaker) {
  const title = text(speaker.title);
  // Someone described by a past role is asked about their experience, not their current employer.
  if (/^\s*(former|retired|ex-)/i.test(title)) return 'practitioner';
  return kinds.find(([, pattern]) => pattern.test(title))?.[0] || 'practitioner';
}

const sessionQuestion = {
  journalist: (s, topic) => `You follow ${topic} closely. Which part of the story do you think insiders still underestimate?`,
  security: (s, topic) => `In ${topic}, which risk moved up your list most this year, and what did you stop doing to make room for it?`,
  recruiter: (s, topic) => `What does a strong first conversation with an early-career candidate sound like to you?`,
  founder: (s, topic) => `On ${topic}: what did you have to prove first before others took the idea seriously?`,
  academic: (s, topic) => `On ${topic}: which finding do you think practitioners are slowest to act on, and why?`,
  clinician: (s, topic) => `On ${topic}: where does the gap between what the data shows and what happens in practice hurt most?`,
  investor: (s, topic) => `On ${topic}: what would make you change your mind about where this is heading?`,
  marketer: (s, topic) => `On ${topic}: what is one thing you would tell someone to stop doing before they add anything new?`,
  leader: (s, topic) => `On ${topic}: what is the hardest trade-off ${s.org || 'your organisation'} faces over the next year?`,
  practitioner: (s, topic) => `On ${topic}: what would you do differently if you were starting that work again today?`,
};
const careerQuestion = {
  journalist: () => 'When you are learning a new field quickly, who do you call first and what do you ask them?',
  security: () => 'What would you want an analyst joining your team to already understand on day one?',
  recruiter: () => 'Which part of an application do you read first, and what makes you keep reading?',
  founder: s => `What did you check with customers before you committed to ${s.org || 'the business'}?`,
  academic: () => 'Which skill do your strongest students have when they leave that most others do not?',
  clinician: () => 'Where do people with analytical or business backgrounds add the most value alongside clinical teams?',
  investor: () => 'What separates the early-career people you would back from the ones who are simply well prepared?',
  marketer: () => 'Which piece of work would you want to see from someone applying for their first role in your field?',
  leader: () => 'What did your first two roles teach you that still shapes how you hire early-career people?',
  practitioner: () => 'Which skill did you underrate early on that you now use every week?',
};

function bridgeQuestion(speaker, kind, profile, relevance, turn = 0) {
  const skills = list(profile.skills).slice(0, 2);
  const theme = detectThemes(`${speaker.session} ${speaker.title}`)[0] || relevance.themes[0];
  const area = theme ? themes[theme].label : 'this field';
  if (!skills.length) return `I am exploring ${text(profile.focus).toLowerCase() || 'my options'}. What should someone in my position learn about ${area} first?`;
  const mine = `I am building skills in ${sentenceList(skills)}.`;
  if (kind === 'academic') return `${mine} How would you put them to work on questions about ${area}?`;
  if (kind === 'journalist') return `${mine} What do analysts most often get wrong when they explain ${area} to the public?`;
  const where = speaker.org && !/^\s*(former|retired|ex-)/i.test(text(speaker.title)) ? `at ${speaker.org}` : 'in your line of work';
  // Vary the wording so a student who meets several speakers does not repeat one line.
  return [
    `${mine} Where are skills like those most useful ${where}?`,
    `My background is in ${sentenceList(skills)}. Which problems ${where} would you point someone like me towards?`,
    `I am working on ${sentenceList(skills)}. What would make someone with those skills stand out to a team ${where}?`,
  ][turn % 3];
}

function speakerBrief(speaker, event, profile, relevance, turn = 0) {
  const kind = speakerKind(speaker);
  const topic = text(speaker.session) && !/^keynote$|^welcome/i.test(speaker.session) ? `“${speaker.session}”` : themes[relevance.themes[0]]?.label || 'your talk';
  const about = detectThemes(`${speaker.title} ${speaker.org} ${speaker.session}`);
  const mine = profileThemes(profile);
  const shared = mine.filter(entry => about.includes(entry.theme));
  const weight = shared.reduce((sum, entry) => sum + entry.weight, 0);
  const moderator = /moderator|host/i.test(speaker.role);
  const why = shared.length
    ? `Their work touches ${sentenceList(shared.slice(0, 2).map(entry => themes[entry.theme].label))}, and ${shared[0].because[0]}.`
    : moderator ? 'They steer the discussion, so they know which questions the panel has not answered.'
    : `Their session sits outside your stated focus. Useful if you want a wider view of ${themes[relevance.themes[0]]?.label || 'the field'}.`;
  return {
    ...speaker, kind, moderator,
    fit: weight >= 3 ? 'High' : weight > 0 ? 'Some' : 'Low', weight,
    why,
    approach: moderator ? 'Moderators rarely take questions on stage. A networking break is the better moment.'
      : /keynote/i.test(speaker.role) ? 'Keynote speakers are surrounded straight after their talk. Use the Q&A, or try later in the day.'
      : 'Panelists are easiest to reach in the break right after their session.',
    questions: [sessionQuestion[kind](speaker, topic), bridgeQuestion(speaker, kind, profile, relevance, turn), careerQuestion[kind](speaker)],
  };
}

// ---- Itinerary ------------------------------------------------------------------
function itinerary(event, speakers, profile) {
  const mine = profileThemes(profile);
  const items = (event.agenda || []).map((item, index) => {
    const names = item.people || [];
    const present = names.map(name => speakers.find(speaker => speaker.name === name)).filter(Boolean);
    const about = detectThemes(`${item.title} ${present.map(speaker => `${speaker.title} ${speaker.org}`).join(' ')}`);
    const ceremonial = /\b(welcome|introductions?|opening remarks|closing remarks)\b/i.test(item.title);
    const weight = item.kind === 'session' && !ceremonial ? mine.filter(entry => about.includes(entry.theme)).reduce((sum, entry) => sum + entry.weight, 0) : 0;
    return {index, time: text(item.time), title: text(item.title), kind: item.kind || 'session', people: names, note: text(item.note), weight, priority: false, tip: ''};
  });
  // Mark the sessions that best match the profile, then point at the networking windows next to them.
  const ranked = items.filter(item => item.kind === 'session' && item.weight > 0).sort((a, b) => b.weight - a.weight).slice(0, 2);
  for (const item of ranked) item.priority = true;
  for (const item of items) {
    if (item.kind !== 'networking') continue;
    const previous = items[item.index - 1], next = items[item.index + 1];
    const nearby = [previous, next].filter(neighbour => neighbour?.priority).flatMap(neighbour => neighbour.people);
    const target = nearby.map(name => speakers.find(speaker => speaker.name === name)).filter(Boolean).sort((a, b) => b.weight - a.weight)[0];
    if (target) item.tip = `Good moment to introduce yourself to ${target.name}, who speaks ${previous?.people.includes(target.name) ? 'just before' : 'right after'} this.`;
  }
  // One general prompt is enough: put it on the first open networking window.
  const first = items.find(item => item.kind === 'networking' && !item.tip);
  if (first) first.tip = 'The quietest moment to meet someone new. Ask what brought them here.';
  return items;
}

// ---- Preparation ----------------------------------------------------------------
export function introduction(profile, event, relevance) {
  const first = firstName(profile.name);
  const study = text(profile.degree) && text(profile.university) ? `, studying ${profile.degree} at ${profile.university}` : '';
  const focus = text(profile.focus) ? ` I am exploring ${profile.focus.toLowerCase()}.` : '';
  const theme = relevance.matchedThemes[0] || relevance.themes[0];
  const reason = theme ? ` I came to learn more about ${themes[theme].label}.` : '';
  return `Hi, I’m ${first}${study}.${focus}${reason}`;
}

const day = (date, offset) => {
  const base = new Date(`${date}T12:00:00`);
  if (!Number.isFinite(base.getTime())) return '';
  base.setDate(base.getDate() + offset);
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
};
const short = (value, limit) => value.length <= limit ? value : value.slice(0, limit - 1).trimEnd() + '…';

// Tasks the student can add to the To-do list. Dates in the past are left empty.
export function prepTasks(event, dossier, today = '') {
  const name = short(text(event.title), 90);
  const due = offset => { const value = day(event.date, offset); return value && (!today || value >= today) ? value : ''; };
  const top = dossier.speakers[0];
  return [
    {title: `Check registration, cost and eligibility for ${name}`, due: due(-7), priority: 'High'},
    {title: top ? `Prepare two questions for ${top.name} at ${name}` : `Prepare three questions to ask at ${name}`, due: due(-1), priority: 'Medium'},
    {title: `Send follow-up notes to people I met at ${name}`, due: due(1), priority: 'Medium'},
  ].map(task => ({...task, title: short(task.title, 160)}));
}

// The app can widen the profile a dossier is judged with, for example with questionnaire
// answers. The default leaves the profile as it is.
let widen = profile => profile;
export function configureDossier({profile} = {}) {
  widen = typeof profile === 'function' ? profile : (value => value);
}

export function buildDossier(event, profile = {}, {today = ''} = {}) {
  profile = widen(profile) || profile;
  const relevance = eventRelevance(event, profile);
  const speakers = (event.speakers || []).map((speaker, turn) => speakerBrief(speaker, event, profile, relevance, turn))
    .sort((a, b) => b.weight - a.weight || Number(a.moderator) - Number(b.moderator));
  const plan = itinerary(event, speakers, profile);
  const area = themes[relevance.themes[0]]?.label || 'this field';
  const skills = list(profile.skills).slice(0, 2);
  const general = [
    `What brought you to this event, and what are you hoping to take away?`,
    `Which skill do you use most in your work on ${area}?`,
    skills.length ? `I am building skills in ${sentenceList(skills)}. Where would those be most useful on your team?` : `What should someone new to ${area} learn first?`,
    'Is there one person here you think I should meet?',
  ];
  const dossier = {
    event, relevance, speakers, itinerary: plan,
    agendaPublished: plan.some(item => /\d{1,2}[:.]\d{2}/.test(item.time)) && !event.agendaNote,
    upcoming: !today || (event.endDate || event.date) >= today,
    mustSee: plan.filter(item => item.priority),
    topQuestions: speakers.filter(speaker => speaker.weight > 0).slice(0, 3).map(speaker => ({to: speaker.name, question: speaker.questions[0]})),
    generalQuestions: general,
    introduction: introduction(profile, event, relevance),
    checklist: {
      before: ['Confirm the date, registration and who may attend on the organiser’s page.', speakers.length ? 'Read the profiles of the two speakers at the top of your list.' : 'Look up who is attending or exhibiting a week before.', 'Practise your introduction until it takes about 20 seconds.'],
      during: ['Arrive early: the first networking window is the quietest.', 'Ask one prepared question, then listen.', 'Note each person’s name and one detail from the conversation.'],
      after: ['Send a short thank-you within two days, mentioning that detail.', 'Save the people you met and record a next step in My progress.'],
    },
  };
  dossier.tasks = prepTasks(event, dossier, today);
  return dossier;
}

// ---- Reading pasted event details -----------------------------------------------
const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const monthPattern = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const iso = (year, month, date) => {
  const value = `${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
  const check = new Date(`${value}T12:00:00`);
  return Number.isFinite(check.getTime()) && check.getDate() === Number(date) && year >= 2000 && year <= 2100 ? value : '';
};
export function findDate(source) {
  const value = text(source);
  let match = value.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (match) return iso(+match[1], +match[2], +match[3]);
  match = value.match(new RegExp(`\\b${monthPattern}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*[-–]\\s*\\d{1,2})?,?\\s+(\\d{4})\\b`, 'i'));
  if (match) return iso(+match[3], months.findIndex(name => name.startsWith(match[1].toLowerCase().slice(0, 3))) + 1, +match[2]);
  match = value.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${monthPattern}\\.?,?\\s+(\\d{4})\\b`, 'i'));
  if (match) return iso(+match[3], months.findIndex(name => name.startsWith(match[2].toLowerCase().slice(0, 3))) + 1, +match[1]);
  match = value.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (match) return iso(+match[3], +match[1], +match[2]);
  return '';
}

const clock = '\\d{1,2}(?:[:.]\\d{2})?\\s*(?:[ap]\\.?m\\.?)?';
const timeRange = new RegExp(`(${clock})\\s*(?:-|–|—|to|until)\\s*(${clock})`, 'i');
const hasClock = value => /\d{1,2}[:.]\d{2}|\d\s*[ap]\.?m\.?/i.test(value);
const agendaLine = new RegExp(`^\\s*[-•*]?\\s*(${clock}(?:\\s*(?:-|–|—|to)\\s*${clock})?)\\s*[:|\\-–—]?\\s+(\\S.{2,})$`, 'i');
const breakWords = /\b(break|lunch|reception|networking|registration|breakfast|mixer|coffee|check-?in|happy hour|doors|social)\b/i;
const headings = /^(speakers?|panelists?|featuring|featured speakers?|keynotes?( speakers?)?|presenters?|moderators?|agenda|schedule|program(me)?|about|description|details|location|venue|where|when|date|time|tickets?|price|cost|admission|register|registration)\b\s*:?\s*$/i;
const speakerHeading = /^(speakers?|panelists?|featuring|featured speakers?|keynotes?( speakers?)?|presenters?|moderators?)\b\s*:?\s*$/i;
const suffixes = /,?\s+(Ph\.?D\.?|M\.?D\.?|MBA|JD|MPH|MSCE|MS|MA|MJ|MIM|CFA|CPA|CFP®?|Esq\.?)(?![\p{L}])\.?/gu;
const labelLine = /^(where|location|venue|place|address|time|when|hours|date|price|cost|admission|tickets?|fees?|registration fees?|register|rsvp)\s*[:\-–]/i;
const onlyClock = new RegExp(`^${clock}$`, 'i');
// A line that starts with a time and then says what happens. A bare time range is not an agenda item.
const agendaMatch = line => { const slot = line.match(agendaLine); return slot && hasClock(slot[1]) && !onlyClock.test(slot[2].trim()) ? slot : null; };
const personName = /^(?:(?:dr|prof|mr|ms|mrs)\.?\s+)?[A-Z][\p{L}’'.-]*(?:\s+(?:[A-Z]\.|[A-Z][\p{L}’'-]+|de|van|von|del|la)){1,4}$/u;

export function readSpeaker(line) {
  const clean = text(line).replace(/^[-•*\d.)\s]+/, '').replace(/^(keynote|speaker|moderator|panelist|host)\s*:\s*/i, '').replace(suffixes, '');
  const role = /^[-•*\s]*moderator/i.test(line) ? 'Moderator' : /^[-•*\s]*keynote/i.test(line) ? 'Keynote' : 'Speaker';
  let name = '', rest = '';
  const split = clean.match(/^(.+?)\s*(?:,|\s[-–—|]\s|:|\()\s*(.+?)\)?$/);
  if (split) { name = split[1]; rest = split[2]; } else name = clean;
  name = name.trim();
  if (!personName.test(name) || name.length > 60) return null;
  rest = rest.replace(/^[,\s]+/, '').trim();
  let title = rest, org = '';
  const at = rest.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
  if (at) { title = at[1]; org = at[2]; }
  else if (rest.includes(',')) { const index = rest.lastIndexOf(','); title = rest.slice(0, index); org = rest.slice(index + 1); }
  return {name, title: short(title.trim(), 140), org: short(org.trim(), 120), role, session: ''};
}

// Reads free text pasted from an event page into the same shape as a researched event.
// Nothing here is certain: the result lists what was not found so the student can fix it.
export function parseEventText(source) {
  const raw = text(source).replace(/\r/g, '').slice(0, 20000);
  const lines = raw.split('\n').map(line => line.trim());
  const filled = lines.filter(Boolean);
  const title = short(filled.find(line => !headings.test(line) && !agendaMatch(line) && !labelLine.test(line)) || '', 140);
  const date = findDate(raw);
  const labelled = pattern => { const line = filled.find(item => pattern.test(item)); return line ? line.replace(pattern, '').trim() : ''; };
  const timeLine = labelled(/^(time|when|hours)\s*[:\-–]\s*/i) || filled.find(line => timeRange.test(line) && hasClock(line) && !agendaMatch(line) && line.length < 80) || '';
  const range = timeLine.match(timeRange);
  let venue = labelled(/^(where|location|venue|place|address)\s*[:\-–]\s*/i);
  if (!venue) venue = filled.find(line => /\d+\s+\S.*,\s*[A-Z]{2}\s+\d{5}/.test(line) && line.length < 160) || '';
  const price = labelled(/^(price|cost|admission|tickets?|fees?|registration fees?)\s*[:\-–]\s*/i) || filled.find(line => /\$\s?\d|\bfree\b/i.test(line) && line.length < 140) || '';
  const url = raw.match(/https?:\/\/[^\s<>"')]+/i)?.[0] || '';

  const agenda = [], speakers = [];
  const addSpeaker = (speaker, session = '') => {
    if (!speaker) return;
    const known = speakers.find(entry => entry.name.toLowerCase() === speaker.name.toLowerCase());
    if (!known) { speakers.push({...speaker, session: speaker.session || session}); return; }
    // The same person can appear in the agenda and again in a speaker list: keep the fuller record.
    known.title ||= speaker.title; known.org ||= speaker.org; known.session ||= speaker.session || session;
    if (known.role === 'Speaker') known.role = speaker.role;
  };
  let inSpeakers = false;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (!line) { if (!lines[index + 1]) inSpeakers = false; continue; }
    if (speakerHeading.test(line)) { inSpeakers = true; continue; }
    if (headings.test(line)) { inSpeakers = false; continue; }
    const slot = agendaMatch(line);
    if (slot && agenda.length < 40) {
      let titleText = slot[2].trim(), named = [];
      const bracket = titleText.match(/\(([^()]{3,200})\)\s*$/);
      if (bracket) {
        named = bracket[1].split(/[;,]|\band\b/).map(part => ({moderator: /moderat/i.test(part),
          name: part.replace(/\b(moderator|moderated by|keynote|panel|with)\b:?/gi, '').replace(suffixes, '').trim()})).filter(part => personName.test(part.name));
        if (named.length) titleText = titleText.slice(0, bracket.index).trim();
      }
      titleText = short(titleText.replace(/^[:\-–—\s]+/, ''), 160);
      agenda.push({time: slot[1].replace(/\s+/g, ' ').trim(), title: titleText, kind: breakWords.test(titleText) ? 'networking' : 'session', people: named.map(part => part.name)});
      for (const part of named) addSpeaker({name: part.name, title: '', org: '', role: part.moderator ? 'Moderator' : 'Speaker', session: titleText});
      continue;
    }
    const inline = /^(keynote|speaker|moderator|panelist)s?\s*:\s*\S/i.test(line);
    if ((inSpeakers || inline) && speakers.length < 40) addSpeaker(readSpeaker(line));
  }
  const used = new Set([title, timeLine, venue, price]);
  const description = short(filled.find(line => line.length >= 60 && !used.has(line) && !labelLine.test(line) && !agendaMatch(line) && !readSpeaker(line)) || '', 600);
  const event = {
    type: 'event', custom: true, format: 'Your event', title, date, endDate: '',
    time: range ? `${range[1].trim()}–${range[2].trim()}` : '', company: '', city: '', venue: short(venue, 160),
    price: short(price, 140), url, sourceUrl: url, lastChecked: '', description,
    tags: ['Added by you'], themes: detectThemes(raw), audience: '', agenda, speakers,
    caution: 'You added this event. Check every detail against the organiser’s page.',
  };
  const missing = [];
  if (!title) missing.push('a title');
  if (!date) missing.push('the date');
  if (!agenda.length) missing.push('a timed agenda');
  if (!speakers.length) missing.push('speakers');
  return {event, missing};
}

const speakerLine = speaker => [speaker.name, speaker.title, speaker.org].map(text).filter(Boolean).join(', ');
export const agendaToText = agenda => (agenda || []).map(item => `${item.time} ${item.title}${item.people?.length ? ` (${item.people.join(', ')})` : ''}`).join('\n');
export const speakersToText = speakers => (speakers || []).map(speakerLine).join('\n');

// Turns the review form back into an event. Throws a plain message the form can show.
export function customEvent(values, id) {
  const title = text(values.title);
  if (!title || title.length > 140) throw new Error('Give the event a title of up to 140 characters.');
  const date = findDate(values.date);
  if (!date) throw new Error('Enter the event date, for example 18 February 2027 or 2027-02-18.');
  const agenda = text(values.agenda) ? parseEventText(`Agenda\n${values.agenda}`).event.agenda : [];
  const speakers = text(values.speakers).split('\n').map(readSpeaker).filter(Boolean).slice(0, 40);
  for (const item of agenda) for (const name of item.people) {
    const speaker = speakers.find(entry => entry.name === name);
    if (speaker && !speaker.session) speaker.session = item.title;
  }
  let url = '';
  try { const parsed = new URL(text(values.url)); if (['https:', 'http:'].includes(parsed.protocol)) url = parsed.href; } catch { /* optional */ }
  const description = short(text(values.description), 600);
  return {
    id, type: 'event', custom: true, format: 'Your event', title, date, endDate: '', time: short(text(values.time), 60),
    company: short(text(values.organiser), 100), city: '', venue: short(text(values.venue), 160), price: short(text(values.price), 140),
    url, sourceUrl: url, lastChecked: '', description, tags: ['Added by you'],
    themes: detectThemes([title, description, values.agenda, values.speakers].join(' ')), audience: '',
    agenda, speakers, caution: 'You added this event. Check every detail against the organiser’s page.',
  };
}

// Stored events are re-checked on read so a damaged workspace cannot break the page.
export function normalizeCustomEvents(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.filter(event => event && typeof event.id === 'string' && event.id.startsWith('my-event-') && !seen.has(event.id) &&
    typeof event.title === 'string' && event.title.trim() && typeof event.date === 'string' && findDate(event.date) === event.date && seen.add(event.id))
    .slice(0, 20).map(event => ({
      ...customEvent({title: event.title, date: event.date, time: event.time, organiser: event.company, venue: event.venue, price: event.price,
        url: event.url, description: event.description, agenda: agendaToText(event.agenda), speakers: speakersToText(event.speakers)}, event.id),
    }));
}
