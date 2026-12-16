export const careerFocuses = ['Marketing & growth', 'Data & analytics', 'Finance & business'];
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

export function matchingFields(values) {
  const career_focus = String(values.career_focus ?? '').trim();
  const preferred_location = String(values.preferred_location ?? '').trim();
  const skills = parseSkills(values.skills);
  if (!careerFocuses.includes(career_focus)) throw new Error('Choose a career focus.');
  if (!skills.length || skills.join(', ').length > 400) throw new Error('Enter at least one skill, up to 400 characters total.');
  if (preferred_location && !preferredLocations.includes(preferred_location)) throw new Error('Choose a listed location or Any location.');
  const graduation_month = parseGraduationMonth(values.graduation_month);
  return { career_focus, preferred_location, graduation_month, skills: skills.join(', ') };
}

export function customerProfile(id, values) {
  // A stale or manually edited row must not prevent the account from loading.
  let skills;
  try { skills = parseSkills(values.skills); } catch { skills = []; }
  return { id: 'account-' + id, name: values.display_name, goal: values.career_goal,
    nextStep: values.next_step, skills,
    focus: careerFocuses.includes(values.career_focus) ? values.career_focus : 'Career exploration',
    degree: '', university: '', graduation: values.graduation_month || '',
    experience: '', availability: '', resume: '',
    location: preferredLocations.includes(values.preferred_location) ? values.preferred_location : '', colour: 'teal' };
}
