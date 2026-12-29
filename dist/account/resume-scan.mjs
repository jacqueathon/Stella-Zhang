// Works out career details from the text of a résumé: years of experience, the industries
// worked in and how they relate to the student's direction, and current location.
//
// Fixed rules only. This runs in the student's browser, calls no service and no AI model.
// The results are best guesses kept for the team's reference. They do not rank or screen anyone.
const clean = value => String(value ?? '').replace(/[\u00a0\u2000-\u200a]/g, ' ').replace(/[\u200b\ufeff]/g, '').replace(/[ \t]+/g, ' ').trim();
export const scanVersion = 1;

const industryRules = [
  ['Technology', /\b(software|saas|cloud|cyber ?security|it (support|services|department)|information technology|semiconductor|app development|tech (company|startup)|network (engineer|administrator)|help ?desk|web development|data (cent(er|re)|platform)|artificial intelligence|active directory)\b/i, /\b(google|microsoft|amazon web services|aws|apple|meta|oracle|salesforce|ibm|cisco|intel|nvidia|adobe|snowflake|databricks|western digital|alteryx|ingram micro)\b/i],
  ['Finance & banking', /\b(bank(ing|s)?|investment|asset management|private equity|venture capital|hedge fund|wealth|credit (risk|union)|loans?|mortgage|insurance|accounting firm|audit|tax (prep\w*|services)|brokerage|fintech|portfolio positions|reconciliation)\b/i, /\b(deutsche bank|jp ?morgan|goldman sachs|morgan stanley|wells fargo|bank of america|citi(bank|group)?|chase|pimco|capital group|pacific life|experian|fidelity|charles schwab|blackrock|kpmg|ernst & young|ey|pwc|deloitte tax)\b/i],
  ['Consulting', /\b(consult(ing|ancy)|advisory (firm|services)|client engagements?)\b/i, /\b(mckinsey|bain|boston consulting|bcg|deloitte|accenture|booz allen|capgemini|slalom|protiviti)\b/i],
  ['Healthcare & life sciences', /\b(health ?care|hospital|clinic(al)?|patients?|medical|pharma\w*|biotech\w*|nursing|dental|therapy|ehr|hipaa|laborator(y|ies))\b/i, /\b(kaiser( permanente)?|memorialcare|hoag|uci health|edwards lifesciences|masimo|pfizer|johnson & johnson|cvs|caloptima|medtronic|abbott)\b/i],
  ['Consumer & retail', /\b(retail|store (associate|manager|operations)|merchandis\w*|e-?commerce|cashier|apparel|consumer goods|cpg|point of sale|sales floor|shoppers)\b/i, /\b(target|walmart|costco|nordstrom|macy'?s|best buy|nike|vans|pacsun|amazon|trader joe'?s|procter & gamble|unilever)\b/i],
  ['Hospitality & food service', /\b(restaurants?|hotels?|hospitality|barista|server|caf[eé]|kitchen|catering|guests?|front desk|banquet|theme park|tourism)\b/i, /\b(chipotle|starbucks|mcdonald'?s|marriott|hilton|disneyland|in-n-out|chick-fil-a|taco bell)\b/i],
  ['Media & entertainment', /\b(media|film|television|broadcast\w*|music|publishing|journalis\w*|newspaper|studio|streaming|entertainment|advertising agency|public relations)\b/i, /\b(disney|netflix|warner|paramount|nbc\w*|universal|spotify|hulu|sony pictures)\b/i],
  ['Gaming', /\b(video ?games?|gaming|esports|game (design|studio|development))\b/i, /\b(blizzard|riot games|activision|electronic arts|ea sports|roblox|epic games)\b/i],
  ['Automotive & manufacturing', /\b(automotive|vehicles?|manufactur\w*|assembly line|factory|machining|production line|lean|six sigma)\b/i, /\b(toyota|honda|hyundai|kia|ford|tesla|rivian|general motors|karma automotive|ttm technologies|itt inc)\b/i],
  ['Aerospace & defense', /\b(aerospace|defen[cs]e|aircraft|satellites?|avionics|military|navy|army|air force|marine corps|national guard|spacecraft)\b/i, /\b(anduril|boeing|lockheed|northrop|raytheon|rtx|spacex|general dynamics|l3harris|rocket lab)\b/i],
  ['Energy & sustainability', /\b(energy|utilit(y|ies)|solar|wind power|oil and gas|petroleum|sustainab\w*|renewables?|environmental|recycling|water district)\b/i, /\b(chevron|exxon\w*|shell|edison|sempra|pg&e)\b/i],
  ['Education', /\b(universit(y|ies)|college|school|teach(er|ing)|tutor\w*|students?|classroom|curriculum|campus|professor|education)\b/i, null],
  ['Government & non-profit', /\b(government|city of|county of|state of|federal|public (policy|sector|service)|non-?profit|501\(c\)|ngo|charity|foundation|volunteers?|community outreach)\b/i, /\b(red cross|united way|americorps|peace corps|habitat for humanity)\b/i],
  ['Real estate', /\b(real estate|property management|leasing|tenants?|realt(y|or)|commercial property|escrow)\b/i, /\b(cbre|jll|cushman|irvine company|colliers|zillow|redfin|rexford industrial)\b/i],
  ['Construction & architecture', /\b(construction|contractor|architect(ure|ural)?|civil engineering|building sites?|subcontractors?)\b/i, /\b(aecom|jacobs|turner construction|fluor)\b/i],
  ['Logistics & transportation', /\b(logistics|freight|shipping|warehouse|trucking|supply chain|courier|airlines?|distribution cent(er|re))\b/i, /\b(ups|fedex|usps|dhl|uber|lyft|maersk|delta air|united airlines|southwest airlines)\b/i],
  ['Legal', /\b(law (firm|office)|legal (assistant|services|aid)|paralegal|attorneys?|litigation|court)\b/i, null],
];
export const industries = Object.freeze(industryRules.map(([name]) => name));

// Kinds of work that carry over between industries.
const areas = {
  'data and analysis': /\b(data|analy[sz]\w*|sql|excel|tableau|python|statistic\w*|dashboards?|metrics|insights|reporting)\b/i,
  'finance': /\b(financ\w*|budget\w*|forecast\w*|accounting|audit|reconcil\w*|valuation|invoic\w*|pricing)\b/i,
  'operations': /\b(operations?|process(es)?|logistics|supply chain|inventory|schedul\w*|procurement|workflow|procedures?)\b/i,
  'project management': /\b(projects?|milestones?|program manag\w*|pmp|stakeholders?|roadmaps?|coordinat\w*)\b/i,
  'customer work': /\b(customers?|clients?|guests?|patients?|account manag\w*|support|service)\b/i,
  'sales and marketing': /\b(sales|marketing|brand\w*|campaigns?|social media|partnerships?|growth|seo|outreach)\b/i,
  'software and systems': /\b(software|programming|developer|javascript|java|cloud|databases?|systems?|network\w*|engineer\w*|automat\w*)\b/i,
  'leadership and training': /\b(led|directed|supervis\w*|managed (a )?team|trained|mentor\w*|coached|team of|manager)\b/i,
  'research and writing': /\b(research\w*|writing|wrote|editor\w*|publish\w*|survey\w*|interviews?|policy)\b/i,
  'design': /\b(design\w*|figma|ux|user experience|prototyp\w*|creative|photoshop)\b/i,
  'care and teaching': /\b(teach\w*|tutor\w*|nurs\w*|care|counsel\w*|classroom|health)\b/i,
};
const areasIn = value => Object.keys(areas).filter(name => areas[name].test(value));
// What a direction draws on beyond the words in its own name.
const directionAreas = [
  [/consult|strateg|business analy/i, ['data and analysis', 'finance', 'operations', 'project management', 'customer work']],
  [/product/i, ['data and analysis', 'project management', 'customer work', 'software and systems']],
  [/data|analytic/i, ['data and analysis', 'software and systems']],
  [/financ|account|bank|audit/i, ['finance', 'data and analysis']],
  [/operation|supply|logistic|manufactur|engineer/i, ['operations', 'project management']],
  [/software|technolog|cyber|developer/i, ['software and systems']],
  [/market|sales|partner|growth/i, ['sales and marketing', 'customer work', 'data and analysis']],
  [/human resource|people|recruit/i, ['leadership and training', 'customer work']],
  [/teach|educat|nurs|health|nonprofit|social service/i, ['care and teaching', 'customer work']],
  [/law|policy|government|research|academ|media/i, ['research and writing']],
  [/design|user experience|architect/i, ['design']],
];

// ---- Dates ----------------------------------------------------------------------
const monthNames = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const month = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const season = '(?:spring|summer|fall|autumn|winter)';
const year = "(?:(?:19|20)\\d{2}|['’]\\d{2})";
const point = `(?:(?:${month}|${season}),?\\s*(?:\\d{1,2},?\\s+)?${year}|(?:0?[1-9]|1[0-2])\\s*[/.]\\s*(?:19|20)?\\d{2}|${year})`;
const now = '(?:present|current(?:ly)?|now|today|ongoing)';
const rangePattern = new RegExp(`(?<![\\d/])(${point}|${month}|${season})\\s*(?:-|–|—|―|to|until|through)\\s*(${point}|${now})(?![\\d/])`, 'i');
const seasonPattern = new RegExp(`\\b(summer)\\s+(${year})\\b`, 'i');
const seasonStart = {spring: 3, summer: 6, fall: 9, autumn: 9, winter: 12}, seasonEnd = {spring: 5, summer: 8, fall: 12, autumn: 12, winter: 12};

function readPoint(value, end) {
  const text = value.toLowerCase().replace(/[.,]/g, ' ');
  const name = text.match(/[a-z]{3,}/)?.[0];
  const slash = text.match(/^\s*(\d{1,2})\s*\/\s*(\d{2,4})\s*$/) || value.match(/^\s*(\d{1,2})\s*\.\s*(\d{4})\s*$/);
  let y, m = null;
  if (slash) { m = +slash[1]; y = +slash[2]; }
  else {
    const found = text.match(/(?:19|20)\d{2}/)?.[0] ?? text.match(/['’](\d{2})/)?.[1];
    y = found === undefined ? null : +found;
    if (name) m = seasonStart[name] ? (end ? seasonEnd : seasonStart)[name] : monthNames.indexOf(name.slice(0, 3)) + 1 || null;
  }
  if (y !== null && y < 100) y += y > 60 ? 1900 : 2000;
  return {y, m};
}
// Months counted from year 0, with the end month included. today: YYYY-MM-DD.
export function readRange(line, today) {
  const [ty, tm] = today.split('-').map(Number), limit = ty * 12 + tm - 1;
  const single = !rangePattern.test(line) && line.match(seasonPattern);
  if (single) {
    const {y} = readPoint(single[2]);
    const start = y * 12 + 5;
    return start > limit ? null : {start, end: Math.min(y * 12 + 7, limit), current: false, text: single[0]};
  }
  const match = line.match(rangePattern);
  if (!match) return null;
  const current = new RegExp(`^${now}$`, 'i').test(match[2].trim());
  const to = current ? {y: ty, m: tm} : readPoint(match[2], true), from = readPoint(match[1]);
  if (from.y === null) from.y = to.y; // "June - August 2024"
  if (!to.y || !from.y || from.y < 1950 || from.y > ty + 1) return null;
  // Whole years, such as 2022 - 2024, are read as that many years and no more.
  const start = from.y * 12 + (from.m ?? 1) - 1;
  const end = to.y * 12 + (to.m ?? (from.m ? 12 : from.y === to.y ? 12 : 1)) - 1 - (to.m === null && !from.m && from.y !== to.y ? 1 : 0);
  if (end < start || end - start > 720) return null;
  return {start, end, current: current || end >= limit, text: match[0]};
}
function monthsCovered(ranges, limit) {
  let total = 0, reached = -1;
  for (const {start, end} of ranges.map(r => ({start: r.start, end: Math.min(r.end, limit)})).filter(r => r.end >= r.start).sort((a, b) => a.start - b.start)) {
    const first = Math.max(start, reached + 1);
    if (end >= first) { total += end - first + 1; reached = end; }
  }
  return total;
}

// ---- Structure ------------------------------------------------------------------
const headings = [
  ['work', /^((relevant|professional|work|industry|career|internship|military|additional|other|employment)( and| &)? ?)*(experiences?|employment|work history|employment history|career history|internships?|background)( (history|highlights))?$/i],
  ['school', /^(education|academic background|education (and|&) .+|academics?)$/i],
  ['other', /^((relevant |academic |personal |selected |technical |core |key |class )*(projects?|skills|coursework|competencies|qualifications|strengths)( .{0,30})?|leadership.{0,40}|(extracurricular )?activities.{0,30}|volunteer.{0,30}|community.{0,30}|awards?.{0,30}|honou?rs.{0,30}|certifications?.{0,30}|licen[sc]es?.{0,30}|publications?|interests|languages|summary|objective|profile|professional summary|about me|references|tools.{0,30}|affiliations|memberships)$/i],
];
const bulletMark = /^\s*(?:[•●▪◦‣∙·■□➢✓]|[-–*](?=\s)|o(?=\s{2,}))\s*/;
function headingOf(line) {
  const bare = clean(line).replace(/[:_—–-]+$/, '').trim();
  if (!bare || bare.length > 48 || /\d{4}/.test(bare)) return null;
  return headings.find(([, pattern]) => pattern.test(bare))?.[0] ?? null;
}
const titleWords = /\b(analyst|manager|intern|associate|assistant|coordinator|specialist|engineer|developer|consultant|director|administrator|representative|supervisor|lead|officer|tutor|teacher|instructor|designer|accountant|auditor|technician|cashier|barista|server|clerk|advis[eo]r|agent|founder|president|scientist|researcher|nurse|writer|editor|producer|planner|strategist|recruiter|buyer|operator|driver|sergeant|corporal|specialist|fellow|ambassador|receptionist|owner|partner|architect|paralegal|marketer|co-?op)\b/i;
const states = 'AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC';
const stateNames = {california: 'CA', texas: 'TX', 'new york': 'NY', washington: 'WA', florida: 'FL', illinois: 'IL', arizona: 'AZ', nevada: 'NV', oregon: 'OR', colorado: 'CO', massachusetts: 'MA', georgia: 'GA', virginia: 'VA', 'new jersey': 'NJ', pennsylvania: 'PA', ohio: 'OH', michigan: 'MI', 'north carolina': 'NC'};
const placePattern = new RegExp(`([A-Z][A-Za-z.'’]+(?:[ -][A-Z][A-Za-z.'’]+){0,2}),\\s*(${states}|${Object.keys(stateNames).map(s => s.replace(/(^| )[a-z]/g, c => c.toUpperCase())).join('|')})\\b(?!\\.?[a-z])`);
const cityLead = /^(?:.*\b(?:University|College|Inc|LLC|Corp|Company|Bank|Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Blvd|Way|Lane|Ln|Apt|Unit|Suite)\.? )(?=[A-Z])/;
export function placeIn(value) {
  const match = String(value).match(placePattern);
  if (!match) return '';
  const city = match[1].replace(cityLead, '').trim();
  return city ? `${city}, ${stateNames[match[2].toLowerCase()] ?? match[2]}` : '';
}

function split(source) {
  const lines = String(source).split(/\r?\n/).map(line => line.replace(/[\u00a0\u2000-\u200a]/g, ' ').replace(/[\u200b\ufeff]/g, '').trimEnd()).filter(line => line.trim());
  const sections = [{kind: 'top', lines: []}];
  for (const line of lines) {
    const kind = bulletMark.test(line) ? null : headingOf(line);
    if (kind) sections.push({kind, lines: []});
    else sections.at(-1).lines.push(line);
  }
  return sections;
}

// One entry per date range: the heading lines around the dates, then its bullets.
function entriesIn(lines, today) {
  const dated = lines.map((line, index) => ({index, range: bulletMark.test(line) ? null : readRange(line, today)})).filter(item => item.range);
  // Job and company names sit above their dates in some layouts and beside or below them in
  // others. The first entry shows which, and how many lines to take for the rest.
  const above = Math.min(dated[0]?.index ?? 0, 2);
  const starts = dated.map((item, order) => {
    const floor = order ? dated[order - 1].index + 1 : 0;
    let at = item.index;
    while (at > floor && item.index - at < above && !bulletMark.test(lines[at - 1]) && lines[at - 1].length < 110) at--;
    return at;
  });
  return dated.map((item, order) => {
    const own = lines.slice(starts[order], starts[order + 1] ?? lines.length);
    const firstBullet = own.findIndex(line => bulletMark.test(line));
    const head = own.slice(0, Math.min(firstBullet < 0 ? own.length : firstBullet, 4)).map(clean);
    return {...item.range, head, body: own.slice(head.length).map(line => clean(line.replace(bulletMark, '')))};
  });
}

function industryOf(entry) {
  const head = entry.head.join(' | ').replace(entry.text, ' '), body = entry.body.join(' ');
  // A named employer settles it. Otherwise the heading counts for more than the bullets.
  const named = industryRules.find(([, , employers]) => employers?.test(head));
  if (named) return named[0];
  const count = (pattern, value) => (value.match(new RegExp(pattern.source, 'gi')) || []).length;
  const ranked = industryRules.map(([name, words], index) => ({name, index, score: Math.min(count(words, head), 2) * 3 + Math.min(count(words, body), 4)}))
    .filter(item => item.score >= 2).sort((a, b) => b.score - a.score || a.index - b.index);
  return ranked[0]?.name ?? '';
}

function titleOf(entry) {
  const parts = entry.head.flatMap(line => line.replace(entry.text, ' ').replace(placePattern, ' ').split(/\t|\||•|·|\s[–—-]\s|\s{2,}|,(?=\s)/)).map(part => clean(part).replace(/^[,()\s–—-]+|[,()\s–—-]+$/g, ''));
  const found = parts.find(part => titleWords.test(part) && part.length >= 3 && part.length <= 70);
  return found ?? '';
}

const contact = {
  phone: /(?<!\d)(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/,
  linkedin: /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([A-Za-z0-9%_-]{2,100})/i,
  email: /[^\s@|]+@[^\s@|]+\.[A-Za-z]{2,}/,
};

export function scanResume(source, today) {
  const sections = split(source), words = clean(source);
  const kinds = new Set(sections.map(section => section.kind));
  if (words.replace(/\s/g, '').length < 150) throw new Error('No readable text was found in that file. If it is a scan or a picture, upload the Word file or a PDF saved from Word or Google Docs.');
  const signals = [contact.email.test(words), contact.phone.test(words), contact.linkedin.test(words), kinds.has('work'), kinds.has('school'), kinds.has('other')].filter(Boolean).length;
  if (signals < 2) throw new Error('That file does not look like a resume. Choose your resume as a PDF or Word (.docx) file.');

  const [ty, tm] = today.split('-').map(Number), limit = ty * 12 + tm - 1;
  // Without a work heading, dates outside education and other sections are used.
  const workLines = kinds.has('work') ? sections.filter(section => section.kind === 'work') : sections.filter(section => section.kind === 'top');
  const jobs = workLines.flatMap(section => entriesIn(section.lines, today)).filter(job => job.start <= limit)
    .map(job => ({...job, industry: industryOf(job), title: titleOf(job), areas: areasIn([...job.head, ...job.body].join(' ')), place: placeIn(job.head.join(' | ').replace(/\|/g, '\t'))}))
    .sort((a, b) => b.end - a.end || b.start - a.start);
  const school = sections.filter(section => section.kind === 'school').flatMap(section => entriesIn(section.lines, today))
    .map(item => ({...item, place: placeIn(item.head.join('\t'))}));

  const history = [...new Set(jobs.map(job => job.industry).filter(Boolean))].map(name => {
    const own = jobs.filter(job => job.industry === name);
    return {name, months: monthsCovered(own, limit), jobs: own.length, areas: [...new Set(own.flatMap(job => job.areas))]};
  }).sort((a, b) => b.months - a.months || a.name.localeCompare(b.name));

  const top = sections[0].lines.slice(0, 10).join('\t');
  const recent = [...jobs, ...school].filter(item => item.place).sort((a, b) => b.end - a.end || b.start - a.start)[0];
  const contactPlace = placeIn(top);
  const months = monthsCovered(jobs, limit);
  return {
    version: scanVersion, months, years: Math.round(months / 12 * 10) / 10, jobs: jobs.length,
    industries: history, topIndustry: history[0]?.name ?? '', unclassified: jobs.filter(job => !job.industry).length,
    location: contactPlace || recent?.place || '', locationFrom: contactPlace ? 'contact details' : recent ? 'latest job or school' : '',
    titles: [...new Set(jobs.map(job => job.title).filter(Boolean))].slice(0, 5),
    phone: words.match(contact.phone)?.[0].replace(/(?!^\+)\D/g, '') ?? '',
    linkedin: contact.linkedin.test(words) ? `https://www.linkedin.com/in/${words.match(contact.linkedin)[1]}` : '',
  };
}

const industryKey = value => clean(value).toLowerCase().split(/[^a-z]+/).filter(word => word.length > 3 && !['services', 'service', 'industry'].includes(word)).map(word => word.replace(/(ing|ion|s|e)$/, ''));
// How each past industry relates to where the student says they want to go.
// profile: the values entered on the sign-up form.
export function relevance(scan, profile = {}) {
  const aims = clean(profile.industries).split(/[,;/]/).map(industryKey).filter(words => words.length);
  const direction = [profile.career_focus, profile.target_roles, profile.career_goal].map(clean).join(' ');
  // Leading and training people is useful in any direction.
  const wanted = new Set(['leadership and training', ...areasIn(direction), ...directionAreas.filter(([pattern]) => pattern.test([profile.career_focus, profile.target_roles].join(' '))).flatMap(([, list]) => list)]);
  return scan.industries.map(item => {
    const own = industryKey(item.name);
    const direct = aims.some(words => words.some(word => own.some(part => part.startsWith(word) || word.startsWith(part))));
    const shared = item.areas.filter(area => wanted.has(area)).slice(0, 4);
    const goal = clean(profile.target_roles) || clean(profile.career_focus) || 'their stated goal';
    const level = direct ? 'direct' : shared.length ? 'transferable' : 'limited';
    const why = direct ? `Same industry the student is aiming for${shared.length ? `, with experience in ${shared.join(', ')}` : ''}.`
      : shared.length ? `Different industry, but the ${shared.join(', ')} experience carries over to ${goal}.`
      : `No clear overlap found with ${goal}.`;
    return {industry: item.name, months: item.months, jobs: item.jobs, relevance: level, why: why.slice(0, 300)};
  }).slice(0, 12);
}

// The row stored with the account. Column names match customer_insights.
export function resumeInsight(scan, profile, scannedAt) {
  return {
    years_experience: scan.years, top_industry: scan.topIndustry, industry_history: relevance(scan, profile),
    current_location: scan.location.slice(0, 120), recent_titles: scan.titles, phone: scan.phone.slice(0, 16), linkedin_url: scan.linkedin.slice(0, 200),
    resume_scanned_at: scannedAt,
  };
}
