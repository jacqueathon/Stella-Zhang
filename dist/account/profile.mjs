export const careerFocuses = ['Marketing & growth', 'Data & analytics', 'Finance & business'];
export const preferredLocations = ['Orange County', 'Inland Empire', 'Los Angeles County'];

export function parseSkills(value) {
  const parts = String(value ?? '').split(',').map(s => s.trim()).filter(Boolean);
  if (parts.length > 20 || parts.some(s => s.length > 40)) throw new Error('Enter up to 20 skills, each up to 40 characters.');
  return [...new Map(parts.map(s => [s.toLocaleLowerCase(), s])).values()];
}

export function matchingFields(values) {
  const career_focus = String(values.career_focus ?? '').trim();
  const preferred_location = String(values.preferred_location ?? '').trim();
  const graduation_month = String(values.graduation_month ?? '').trim();
  const skills = parseSkills(values.skills);
  if (!careerFocuses.includes(career_focus)) throw new Error('Choose a career focus.');
  if (!skills.length || skills.join(', ').length > 400) throw new Error('Enter at least one skill, up to 400 characters total.');
  if (preferred_location && !preferredLocations.includes(preferred_location)) throw new Error('Choose a listed location or Any location.');
  if (graduation_month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(graduation_month)) throw new Error('Enter a valid graduation month.');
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
