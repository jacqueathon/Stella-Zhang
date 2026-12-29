// Career style questionnaire: a short set of multiple-choice questions about how a
// student likes to work, and a rule-based match to kinds of jobs that reward that style.
//
// The questions are original. They borrow two well-known ideas: four either/or working
// preferences (popularised by Myers-Briggs type) and four families of strengths
// (popularised by CliftonStrengths). This is neither assessment and is not affiliated
// with or endorsed by their publishers. Results are a prompt for exploration; they do
// not measure ability and must not be used to screen anyone.
//
// Pure functions only: no DOM, no network and no language model.

export const axes = Object.freeze({
  energy: {name: 'Energy', plus: 'Outward', minus: 'Reflective', letters: ['E', 'I'],
    plusText: 'You think out loud and gain energy from being around people.', minusText: 'You do your best thinking alone and prefer fewer, deeper conversations.'},
  info: {name: 'Information', plus: 'Big picture', minus: 'Concrete', letters: ['N', 'S'],
    plusText: 'You look for patterns, possibilities and where things are heading.', minusText: 'You trust facts, examples and what has been shown to work.'},
  decide: {name: 'Decisions', plus: 'People first', minus: 'Logic first', letters: ['F', 'T'],
    plusText: 'You weigh how a choice lands with the people involved.', minusText: 'You weigh evidence and consistency before feelings.'},
  structure: {name: 'Structure', plus: 'Planned', minus: 'Adaptive', letters: ['J', 'P'],
    plusText: 'You like a plan, clear milestones and finishing early.', minusText: 'You keep options open and do well when things change.'},
});
export const domains = Object.freeze({
  doing: {name: 'Getting things done', text: 'You are the one who makes sure work is finished properly and on time.'},
  influencing: {name: 'Winning people over', text: 'You speak up, persuade and help ideas reach an audience.'},
  relating: {name: 'Building relationships', text: 'You hold teams together and notice what people need.'},
  thinking: {name: 'Thinking it through', text: 'You analyse, question and look for a better way.'},
});
const axisKeys = Object.keys(axes), domainKeys = Object.keys(domains);

const scale = (axis, prompt, options) => ({id: '', kind: 'axis', axis, prompt, options: options.map((text, index) => ({key: 'abcd'[index], text, axis, value: [2, 1, -1, -2][index]}))});
const pick = (prompt, options, extra = {}) => ({id: '', kind: 'domain', prompt, options: domainKeys.map((domain, index) => ({key: 'abcd'[index], text: options[index], domain, nudge: extra[domain]}))});

// Sixteen questions: two per preference and eight on strengths. Options within a
// preference question run from one end to the other; strength options are in a fixed
// domain order and are shuffled for display by the view.
export const styleQuestions = Object.freeze([
  scale('energy', 'After a day of back-to-back conversations at a career fair, you feel…', ['Buzzing. I would happily keep going.', 'Good, though ready for a break.', 'Pleased it went well. Now I need quiet.', 'Drained. I would rather have three long conversations than thirty short ones.']),
  pick('In a group project, you naturally end up…', ['keeping the work on schedule', 'presenting and persuading', 'making sure the team works well together', 'working out the approach']),
  scale('info', 'A new assignment lands. What do you look for first?', ['The angle nobody has tried yet.', 'The purpose: why it matters.', 'The steps and the deadline.', 'The exact requirements and an example of good work.']),
  pick('Which task would you pick?', ['Clear a backlog of twenty small jobs', 'Pitch an idea to a sceptical audience', 'Mentor a new teammate', 'Dig into messy data to find out why something happened']),
  scale('decide', 'Two teammates disagree about what to do. You tend to…', ['make sure nobody leaves feeling unheard, even if it takes longer', 'find what each person needs and look for common ground', 'set criteria and score both options', 'weigh the evidence and back the stronger case']),
  pick('People come to you when they need…', ['something finished properly', 'someone to speak up or get a yes', 'someone who will listen', 'a fresh way to look at a problem']),
  scale('structure', 'Your ideal week has…', ['a plan for each day, made in advance', 'a list of goals and rough timings', 'a few fixed points and room to move', 'open space. I work best reacting to what comes up.']),
  pick('The best part of a successful project is…', ['ticking off the final item', 'seeing people buy into it', 'what the team became along the way', 'what we learned from it']),
  scale('energy', 'You have an idea you like. Your first move is to…', ['talk it through with whoever is nearby', 'message a couple of people for reactions', 'sketch it out alone, then share it', 'think on it for a few days before telling anyone']),
  pick('A club you belong to is losing members. You would…', ['fix the calendar and the logistics', 'launch a campaign to bring people back', 'talk to members one by one', 'analyse who left and why']),
  scale('info', 'Which compliment would mean more to you?', ['“You always see where things are heading.”', '“You connect things other people miss.”', '“You are reliable and practical.”', '“You never miss a detail.”']),
  pick('Which sounds most like a good day at work?', ['“I delivered what I promised.”', '“I changed someone’s mind.”', '“I helped someone get unstuck.”', '“I understood something new.”']),
  scale('decide', 'A friend asks for feedback on their résumé. You…', ['ask what they are aiming for and shape your feedback around it', 'start with what works, then suggest changes', 'list the fixes in order of impact', 'mark every problem plainly, because that is most useful']),
  pick('When you learn a new tool, you…', ['follow a tutorial from start to finish', 'learn enough to show other people', 'learn it alongside a friend', 'read about how it works underneath']),
  scale('structure', 'A deadline is two weeks away. You…', ['start today and finish early', 'break it into parts and pace yourself', 'explore for a while, then sprint', 'do your best work close to the deadline']),
  pick('At a networking event you are most likely to…', ['set a goal of three conversations and meet it', 'work the room and introduce people to each other', 'have one long, memorable conversation', 'ask a speaker the question nobody else asked'], {influencing: ['energy', 1], relating: ['energy', -1]}),
].map((question, index) => ({...question, id: `q${index + 1}`})));

// answers: {q1: 'a', ...}. Unknown or missing answers are ignored.
export function scoreStyle(answers = {}) {
  const sums = Object.fromEntries(axisKeys.map(key => [key, 0])), max = {...sums};
  const tally = Object.fromEntries(domainKeys.map(key => [key, 0]));
  let answered = 0;
  for (const question of styleQuestions) {
    const option = question.options.find(item => item.key === answers?.[question.id]);
    if (!option) continue;
    answered++;
    if (question.kind === 'axis') { sums[question.axis] += option.value; max[question.axis] += 2; }
    else {
      tally[option.domain]++;
      if (option.nudge) { sums[option.nudge[0]] += option.nudge[1]; max[option.nudge[0]] += 1; }
    }
  }
  const total = domainKeys.reduce((sum, key) => sum + tally[key], 0);
  const axisScores = Object.fromEntries(axisKeys.map(key => [key, max[key] ? Math.max(-1, Math.min(1, sums[key] / max[key])) : 0]));
  const domainScores = Object.fromEntries(domainKeys.map(key => [key, total ? tally[key] / total : 0.25]));
  const ranked = [...domainKeys].sort((a, b) => domainScores[b] - domainScores[a] || domainKeys.indexOf(a) - domainKeys.indexOf(b));
  // A preference within a fifth of the midpoint is reported as balanced, not as a side.
  const letters = axisKeys.map(key => Math.abs(axisScores[key]) < 0.2 ? '·' : axes[key].letters[axisScores[key] > 0 ? 0 : 1]).join('');
  return {answered, total: styleQuestions.length, complete: answered === styleQuestions.length, axes: axisScores, domains: domainScores, topDomains: ranked, letters};
}

// Kinds of work, each described by the style it tends to reward. The numbers are a
// starting hypothesis written for this app, not research findings.
const family = (id, name, titles, axisValues, domainValues, focuses, words, daily) => ({id, name, titles,
  axes: Object.fromEntries(axisKeys.map((key, index) => [key, axisValues[index]])),
  domains: Object.fromEntries(domainKeys.map((key, index) => [key, domainValues[index]])), focuses, words, daily});
export const jobFamilies = Object.freeze([
  family('data-analytics', 'Data & business analytics', ['Data analyst', 'Business intelligence analyst', 'Reporting analyst'], [-0.4, -0.1, -0.7, 0.4], [0.35, 0.1, 0.05, 0.5], ['Data & analytics'], /\b(sql|python|tableau|analytics|analyst|data|statistics|excel)\b/i, 'turning questions into queries, dashboards and clear answers'),
  family('data-science', 'Data science & research', ['Data scientist', 'Research analyst', 'Machine learning analyst'], [-0.5, 0.6, -0.7, -0.1], [0.2, 0.1, 0.05, 0.65], ['Data & analytics', 'Research & academia'], /\b(python|machine learning|statistics|research|model\w*|data science)\b/i, 'exploring open questions with models, experiments and evidence'),
  family('marketing-brand', 'Marketing & brand', ['Brand associate', 'Marketing coordinator', 'Content strategist'], [0.5, 0.6, 0.3, -0.2], [0.1, 0.45, 0.2, 0.25], ['Marketing & growth', 'Arts, media & entertainment'], /\b(marketing|brand|campaigns?|content|social)\b/i, 'shaping how a product is seen and telling its story to an audience'),
  family('growth-analytics', 'Growth & marketing analytics', ['Marketing analyst', 'Growth analyst', 'CRM analyst'], [0.1, 0.3, -0.4, 0.1], [0.25, 0.3, 0.05, 0.4], ['Marketing & growth', 'Data & analytics'], /\b(marketing|customer insights|analytics|campaigns?|growth|excel|sql)\b/i, 'measuring what campaigns do and deciding where to spend next'),
  family('sales', 'Sales & business development', ['Sales development representative', 'Account executive', 'Partnerships associate'], [0.9, 0.1, 0.2, -0.1], [0.15, 0.6, 0.25, 0], ['Sales & partnerships'], /\b(sales|partnerships?|business development|negotiat\w*)\b/i, 'starting conversations, understanding buyers and closing agreements'),
  family('consulting', 'Consulting & strategy', ['Business analyst', 'Strategy associate', 'Management consultant'], [0.4, 0.7, -0.4, 0.3], [0.15, 0.35, 0.05, 0.45], ['Consulting & strategy', 'Finance & business'], /\b(consult\w*|strategy|business analysis|presentations?|forecasting)\b/i, 'breaking down a client’s problem and persuading them of a way forward'),
  family('finance', 'Financial analysis & planning', ['Financial analyst', 'FP&A analyst', 'Investment analyst'], [-0.3, -0.5, -0.8, 0.7], [0.45, 0.05, 0.05, 0.45], ['Finance & business'], /\b(financ\w*|forecasting|financial modell?ing|valuation|excel|budget\w*)\b/i, 'building models and forecasts that decisions depend on'),
  family('accounting', 'Accounting & audit', ['Staff accountant', 'Audit associate', 'Tax associate'], [-0.4, -0.8, -0.6, 0.9], [0.65, 0.05, 0.05, 0.25], ['Accounting & audit', 'Finance & business'], /\b(accounting|audit|tax|reconcil\w*|compliance)\b/i, 'keeping records exact and checking that the numbers hold up'),
  family('product', 'Product management', ['Associate product manager', 'Product analyst', 'Product owner'], [0.4, 0.6, 0, 0.2], [0.15, 0.35, 0.15, 0.35], ['Product management', 'Software & technology'], /\b(product|roadmaps?|user research|agile|stakeholders?)\b/i, 'deciding what to build next and getting many teams to agree'),
  family('operations', 'Project & operations management', ['Operations analyst', 'Project coordinator', 'Supply chain analyst'], [0.2, -0.5, -0.2, 0.9], [0.6, 0.15, 0.15, 0.1], ['Operations & supply chain', 'Engineering & manufacturing'], /\b(operations|project management|supply chain|logistics|process\w*|scheduling)\b/i, 'keeping complicated work moving on time and within budget'),
  family('people', 'People, recruiting & HR', ['Recruiting coordinator', 'HR associate', 'Talent sourcer'], [0.6, 0.1, 0.8, 0.2], [0.1, 0.25, 0.6, 0.05], ['Human resources'], /\b(recruit\w*|human resources|hr|talent|training|coaching)\b/i, 'helping people join, grow and do well in an organisation'),
  family('customer', 'Customer success & account management', ['Customer success associate', 'Account manager', 'Client services analyst'], [0.6, -0.1, 0.6, 0.1], [0.2, 0.3, 0.5, 0], ['Sales & partnerships', 'Marketing & growth'], /\b(customer\w*|client\w*|account management|support|service)\b/i, 'looking after customers so they stay and get value'),
  family('ux', 'UX research & design', ['UX researcher', 'Product designer', 'Service designer'], [-0.1, 0.6, 0.5, -0.3], [0.1, 0.15, 0.35, 0.4], ['Design & user experience'], /\b(ux|user research|design|figma|usability|interviews?)\b/i, 'learning what people need and designing something that fits'),
  family('engineering', 'Software & data engineering', ['Software engineer', 'Data engineer', 'Analytics engineer'], [-0.6, 0.2, -0.8, 0.2], [0.45, 0, 0.05, 0.5], ['Software & technology', 'Cybersecurity'], /\b(software|engineering|java|javascript|python|cloud|pipelines?|devops|sql)\b/i, 'building and maintaining the systems other people rely on'),
  family('startup', 'Entrepreneurship & startups', ['Founder', 'Startup generalist', 'Venture associate'], [0.5, 0.8, -0.1, -0.6], [0.25, 0.4, 0.05, 0.3], ['Career exploration'], /\b(entrepreneur\w*|startups?|ventures?|founder)\b/i, 'doing a bit of everything to get a new idea off the ground'),
  family('service', 'Education, non-profit & public service', ['Programme coordinator', 'Policy analyst', 'Student services adviser'], [0.2, 0.3, 0.9, 0.2], [0.2, 0.15, 0.55, 0.1], ['Education & teaching', 'Nonprofit & social services', 'Government & public policy', 'Healthcare & nursing'], /\b(education|teaching|non-?profit|policy|public|community|health\w*)\b/i, 'working for a cause, with the people it serves'),
]);

const round = value => Math.round(value);
const side = (key, value) => value > 0 ? axes[key].plus : axes[key].minus;

// How closely a result matches one family: half from the four preferences, half from
// the strengths mix. Returns 0..100 with the reasons behind it.
function familyFit(result, item) {
  const axisGap = axisKeys.reduce((sum, key) => sum + Math.abs(result.axes[key] - item.axes[key]), 0) / (2 * axisKeys.length);
  const domainGap = domainKeys.reduce((sum, key) => sum + Math.abs(result.domains[key] - item.domains[key]), 0) / 2;
  const fit = 100 * (1 - 0.5 * axisGap - 0.5 * domainGap);
  const reasons = [];
  const lead = [...domainKeys].sort((a, b) => item.domains[b] - item.domains[a])[0];
  if (result.topDomains.slice(0, 2).includes(lead) && result.domains[lead] >= 0.25) reasons.push(`“${domains[lead].name}” is among your strongest pulls, and it is the core of this work.`);
  for (const key of [...axisKeys].sort((a, b) => Math.abs(item.axes[b]) - Math.abs(item.axes[a]))) {
    if (reasons.length >= 3) break;
    if (Math.abs(item.axes[key]) >= 0.4 && Math.abs(result.axes[key]) >= 0.2 && Math.sign(item.axes[key]) === Math.sign(result.axes[key])) {
      reasons.push(`You lean ${side(key, result.axes[key]).toLowerCase()} on ${axes[key].name.toLowerCase()}, which this work rewards.`);
    }
  }
  // The biggest mismatch, stated as something to check, not a barrier.
  // Only a real difference in direction counts: the work leans one way and the student the other.
  const opposed = axisKeys.filter(key => Math.abs(item.axes[key]) >= 0.3 && Math.abs(result.axes[key]) >= 0.2 && Math.sign(item.axes[key]) !== Math.sign(result.axes[key]))
    .sort((a, b) => Math.abs(result.axes[b] - item.axes[b]) - Math.abs(result.axes[a] - item.axes[a]));
  const widest = opposed[0];
  const stretch = widest && Math.abs(result.axes[widest] - item.axes[widest]) >= 0.8
    ? `This work is usually more ${side(widest, item.axes[widest]).toLowerCase()} than you prefer. Ask people who do it how much of their week that takes.` : '';
  return {fit, reasons, stretch};
}

const mentions = (item, value) => item.words.test(Array.isArray(value) ? value.join(' ') : String(value ?? ''));

// profile: {focus, skills, roles, industries}. about: questionnaire answers about targets.
export function matchFamilies(result, profile = {}, about = {}) {
  return jobFamilies.map(item => {
    const {fit, reasons, stretch} = familyFit(result, item);
    const stated = item.focuses.includes(profile.focus) || mentions(item, about.roles) || mentions(item, profile.roles);
    const skilled = (profile.skills || []).filter(skill => item.words.test(skill)).slice(0, 3);
    // Stated goals and existing skills nudge the order; style still decides most of it.
    const score = Math.max(0, Math.min(100, round(fit + (stated ? 5 : 0) + Math.min(skilled.length, 2) * 2)));
    return {...item, score, styleFit: round(fit), reasons, stretch, stated, skilled};
  }).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

// ---- Personality type -----------------------------------------------------------
// One of eight types: the strongest of the four strengths, and whether energy points
// outward or inward. The names are this app's own.
const types = {
  doing: [['organizer', 'The Organizer', 'You get people and plans moving and see the work through to the end.'], ['builder', 'The Builder', 'You work steadily and finish what you start, usually without fuss.']],
  influencing: [['persuader', 'The Persuader', 'You speak up, win people over and give ideas momentum.'], ['storyteller', 'The Storyteller', 'You shape a message with care and let it do the persuading.']],
  relating: [['connector', 'The Connector', 'You bring people together and make groups work.'], ['supporter', 'The Supporter', 'You listen closely and people trust you with what matters.']],
  thinking: [['explorer', 'The Explorer', 'You think out loud, ask questions and look for a better way.'], ['analyst', 'The Analyst', 'You dig into the detail and reason your way to an answer.']],
};
export function personalityType(result) {
  const [id, name, text] = types[result.topDomains[0]][result.axes.energy >= 0 ? 0 : 1];
  return {id, name, text};
}
const finished = style => Boolean(style) && styleQuestions.every(question => style.answers?.[question.id]);

// What the account keeps about a finished questionnaire. Column names match customer_insights.
export function personalityInsight(style, profile = {}) {
  if (!finished(style)) return null;
  const result = scoreStyle(style.answers), tidy = scores => Object.fromEntries(Object.entries(scores).map(([key, value]) => [key, Math.round(value * 100) / 100]));
  return {
    personality_type: personalityType(result).name, personality_scores: tidy({...result.axes, ...result.domains}),
    job_types: matchFamilies(result, profile, style.about || {}).slice(0, 5).map(item => ({type: item.name, score: item.score})),
    personality_at: style.completedAt || new Date().toISOString(),
  };
}

// ---- A light nudge to rankings --------------------------------------------------
// Style only separates choices that are otherwise close. It is worth less than any skill,
// goal, school or location match, never lifts someone into a stronger match level, and
// does nothing for a person with no other match.
const closest = (style, profile) => finished(style) ? matchFamilies(scoreStyle(style.answers), profile, style.about || {}).slice(0, 3) : [];
export function nudgeJobs(ranked, profile, style) {
  const fits = closest(style, profile);
  if (!fits.length) return ranked;
  const suits = job => fits.some(item => item.words.test([job.title, job.path].join(' ')));
  return ranked.map((job, index) => ({job, index, suits: suits(job)}))
    .sort((a, b) => (b.job.score ?? 0) - (a.job.score ?? 0) || Number(b.suits) - Number(a.suits) || a.index - b.index).map(item => item.job);
}
export const styleNudge = 3;
export function nudgePeople(people, profile, style) {
  const fits = closest(style, profile);
  if (!fits.length) return people;
  return people.map(person => {
    const points = person.priority?.points || 0;
    const fit = points > 0 && !person.priority.stale && fits.find(item => item.words.test([person.title, person.focus].join(' ')));
    if (!fit) return person;
    const ceiling = points < 22 ? 21 : points < 45 ? 44 : Infinity;
    return {...person, priority: {...person.priority, points: Math.min(points + styleNudge, Math.max(ceiling, points)), reasons: [...person.priority.reasons, `Suits your work style · ${fit.name}`]}};
  });
}

// Jobs already in the app that belong to a family, best first.
export function rolesFor(item, jobs = []) {
  return jobs.filter(job => item.words.test([job.title, job.path, ...(job.tags || [])].join(' '))).slice(0, 3);
}

// ---- About you ------------------------------------------------------------------
// The questionnaire no longer asks for personal details; sign-up and the resume cover them.
// These rules stay so answers saved before that change still load and count.
export const targetIndustries = Object.freeze(['Technology', 'Finance & banking', 'Consulting', 'Healthcare & life sciences', 'Consumer & retail', 'Media & entertainment', 'Gaming', 'Automotive & manufacturing', 'Aerospace & defense', 'Energy & sustainability', 'Education', 'Government & non-profit', 'Real estate', 'Startups']);
export const lookingFor = Object.freeze(['Internship', 'First full-time role', 'A change of field', 'Still exploring']);

const field = (value, limit, label) => {
  const clean = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (clean.length > limit) throw new Error(`${label} can be up to ${limit} characters.`);
  return clean;
};

// Accepts common ways of writing a phone number and stores digits with an optional +.
export function normalizePhone(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (!/^\+?[\d\s().-]+$/.test(raw)) throw new Error('Enter a phone number using digits, spaces, brackets or dashes, or leave it empty.');
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) throw new Error('A phone number has between 7 and 15 digits. Check it, or leave it empty.');
  return (raw.startsWith('+') ? '+' : '') + digits;
}

export function aboutFrom(values = {}) {
  const name = field(values.name, 70, 'Your name');
  if (!name) throw new Error('Enter the name you would like to be called.');
  const email = field(values.email, 120, 'Email');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter an email address such as name@example.com, or leave it empty.');
  const chosen = Array.isArray(values.industries) ? values.industries : String(values.industries ?? '').split('|');
  const industries = targetIndustries.filter(name => chosen.includes(name));
  const otherIndustry = field(values.otherIndustry, 60, 'Other industry');
  let linkedin = field(values.linkedin, 200, 'LinkedIn link');
  if (linkedin) {
    let url;
    try { url = new URL(/^https?:\/\//i.test(linkedin) ? linkedin : `https://${linkedin}`); } catch { url = null; }
    if (!url || !/^([a-z]{2,3}\.)?linkedin\.com$/i.test(url.hostname) || !/^\/in\/[^/]+\/?$/.test(url.pathname)) throw new Error('Enter a LinkedIn profile link such as linkedin.com/in/name, or leave it empty.');
    linkedin = `https://www.linkedin.com${url.pathname.replace(/\/$/, '')}`;
  }
  return {name, email, phone: normalizePhone(values.phone), industries, otherIndustry, roles: field(values.roles, 200, 'Target roles'),
    seeking: lookingFor.includes(values.seeking) ? values.seeking : '', linkedin};
}

// Stored questionnaire state is re-checked on read.
export function normalizeStyle(value) {
  if (!value || typeof value !== 'object') return null;
  const answers = {};
  for (const question of styleQuestions) {
    const key = value.answers?.[question.id];
    if (question.options.some(option => option.key === key)) answers[question.id] = key;
  }
  let about = null;
  try { if (value.about) about = aboutFrom(value.about); } catch { about = null; }
  const stamp = text => typeof text === 'string' && Number.isFinite(Date.parse(text)) ? text : '';
  return {about, answers, completedAt: Object.keys(answers).length === styleQuestions.length ? stamp(value.completedAt) : '', skippedAt: stamp(value.skippedAt)};
}

export function describeStyle(result) {
  return {
    axes: axisKeys.map(key => {
      const value = result.axes[key], balanced = Math.abs(value) < 0.2;
      return {key, name: axes[key].name, plus: axes[key].plus, minus: axes[key].minus, value, balanced,
        label: balanced ? 'Balanced' : side(key, value), text: balanced ? `You move between ${axes[key].plus.toLowerCase()} and ${axes[key].minus.toLowerCase()} depending on the situation.` : value > 0 ? axes[key].plusText : axes[key].minusText};
    }),
    domains: result.topDomains.map(key => ({key, name: domains[key].name, text: domains[key].text, share: result.domains[key]})),
  };
}
