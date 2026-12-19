export const careerFocuses = [
  'Marketing & growth', 'Data & analytics', 'Finance & business',
  'Accounting & audit', 'Architecture & construction', 'Arts, media & entertainment',
  'Biology & life sciences', 'Consulting & strategy', 'Cybersecurity', 'Design & user experience',
  'Education & teaching', 'Engineering & manufacturing', 'Environment & sustainability',
  'Government & public policy', 'Healthcare & nursing', 'Human resources', 'Law & compliance',
  'Nonprofit & social services', 'Operations & supply chain', 'Product management',
  'Research & academia', 'Sales & partnerships', 'Software & technology', 'Skilled trades',
  'Career exploration'
];
export const opportunityTypes = ['Internship', 'Co-op', 'New graduate', 'Entry level', 'Part-time', 'Full-time', 'Experienced'];
export const workModes = ['On-site', 'Hybrid', 'Remote'];
export const preferenceColumns = ['target_roles','industries','degree','experience','opportunity_type','work_mode','start_month'];
export const preferredLocations = ['Orange County', 'Inland Empire', 'Los Angeles County'];

export function parseSkills(value) {
  const parts = String(value ?? '').split(',').map(s => s.trim()).filter(Boolean);
  if (parts.length > 20 || parts.some(s => s.length > 40)) throw new Error('Enter up to 20 skills, each up to 40 characters.');
  return [...new Map(parts.map(s => [s.toLocaleLowerCase(), s])).values()];
}

const monthNames = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
// A month name or an abbreviation of at least three letters (Jun, Sept).
const monthNumber = name => name.length >= 3 ? monthNames.findIndex(full => full.startsWith(name)) + 1 : 0;

// Safari on Mac has no month picker, so the field is a plain text box there.
// Accept the ways people naturally type a month and store it as YYYY-MM.
export function parseGraduationMonth(value) {
  const text = String(value ?? '').trim().toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ');
  if (!text) return '';
  const valid = (year, month) => {
    if (!(year >= 2000 && year <= 2100 && month >= 1 && month <= 12)) return null;
    return `${year}-${String(month).padStart(2, '0')}`;
  };
  let match, result = null;
  if ((match = text.match(/^(\d{4}) ?[-/] ?(\d{1,2})$/))) result = valid(+match[1], +match[2]);
  else if ((match = text.match(/^(\d{1,2}) ?[-/] ?(\d{4})$/))) result = valid(+match[2], +match[1]);
  else if ((match = text.match(/^([a-z]+) ?(\d{4})$/)) || (match = text.match(/^(\d{4}) ?([a-z]+)$/))) {
    const [name, year] = /^\d/.test(match[1]) ? [match[2], match[1]] : [match[1], match[2]];
    const month = monthNumber(name);
    if (month) result = valid(+year, month);
  } else if (/^[a-z]+$/.test(text) && monthNumber(text)) {
    throw new Error('Add the year to your graduation month, for example 2027-06 or June 2027.');
  }
  if (!result) throw new Error('Enter your graduation month as a year and month, for example 2027-06 or June 2027.');
  return result;
}

function field(value, limit) {
  const text = String(value ?? '').trim();
  if (text.length > limit) throw new Error('Shorten the entry to ' + limit + ' characters.');
  return text;
}

export function matchingFields(values, expanded = true) {
  const career_focus = field(values.career_focus === 'other' ? values.custom_focus : values.career_focus, 100);
  const preferred_location = field(values.preferred_location === 'other' ? values.custom_location : values.preferred_location, 180);
  const skills = parseSkills(values.skills);
  if (!career_focus || (!expanded && !careerFocuses.slice(0,3).includes(career_focus))) throw new Error('Choose or enter a career focus.');
  if (!skills.length || skills.join(', ').length > 400) throw new Error('Enter at least one skill, up to 400 characters total.');
  if (!expanded && preferred_location && !preferredLocations.includes(preferred_location)) throw new Error('Choose a listed location or Any location.');
  const graduation_month = parseGraduationMonth(values.graduation_month);
  const fields = { career_focus, preferred_location, graduation_month, skills: skills.join(', ') };
  if (values.university !== undefined) fields.university = field(values.university,120);
  if (!expanded) return fields;
  const {opportunity_type = '', work_mode = ''} = values;
  if (opportunity_type && !opportunityTypes.includes(opportunity_type)) throw new Error('Choose a listed opportunity type.');
  if (work_mode && !workModes.includes(work_mode)) throw new Error('Choose a listed work arrangement.');
  let start_month;
  try { start_month = parseGraduationMonth(values.start_month); }
  catch { throw new Error('Enter your available start month and year, for example 2027-06.'); }
  return {...fields, target_roles:field(values.target_roles,200), industries:field(values.industries,160),
    degree:field(values.degree,120), experience:field(values.experience,800), opportunity_type, work_mode, start_month};
}

export function customerProfile(id, values) {
  // A stale or manually edited row must not prevent the account from loading.
  let skills;
  try { skills = parseSkills(values.skills); } catch { skills = []; }
  return { id: 'account-' + id, name: values.display_name, goal: values.career_goal,
    nextStep: values.next_step, skills, focus: values.career_focus || 'Career exploration',
    degree: values.degree || '', university: values.university || '', graduation: values.graduation_month || '',
    experience: values.experience || '', availability: values.start_month || '', resume: '',
    roles: values.target_roles || '', industries: values.industries || '',
    opportunity: values.opportunity_type || '', mode: values.work_mode || '',
    location: values.preferred_location || '', colour: 'teal' };
}
