export const matchingColumns = ['career_focus', 'preferred_location', 'graduation_month', 'skills'];
const basicColumns = 'display_name,career_goal,next_step,revision';
const allColumns = basicColumns + ',' + matchingColumns.join(',');

export async function readWorkspace(table, owner, isCurrent = () => true) {
  const read = fields => table().select(fields).eq('owner_id', owner).maybeSingle();
  const result = await read(allColumns);
  // Only the known pre-migration schema warrants a retry. Auth, permission,
  // network and unrelated schema failures must retain their normal behavior.
  const missingMatchingColumn = result.error?.code === '42703' &&
    matchingColumns.some(name => result.error.message === `column customer_workspaces.${name} does not exist`);
  if (!missingMatchingColumn || !isCurrent()) return {...result, matchingAvailable: true};
  return {...await read(basicColumns), matchingAvailable: false};
}

export function basicWorkspace(values) {
  return Object.fromEntries(['display_name', 'career_goal', 'next_step'].map(name => [name, values[name]]));
}
