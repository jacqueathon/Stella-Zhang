import {preferenceColumns} from './profile.mjs';

export const matchingColumns = ['university', 'career_focus', 'preferred_location', 'graduation_month', 'skills'];
const basicColumns = 'display_name,career_goal,next_step,revision';
const allColumns = basicColumns + ',' + matchingColumns.join(',');

export async function readWorkspace(table, owner, isCurrent = () => true) {
  const read = fields => table().select(fields).eq('owner_id', owner).maybeSingle();
  const missing = (result, columns) => result.error?.code === '42703' &&
    columns.some(name => result.error.message === `column customer_workspaces.${name} does not exist`);
  let result = await read(allColumns + ',' + preferenceColumns.join(','));
  const expanded = !missing(result, preferenceColumns);
  if (!expanded && isCurrent()) result = await read(allColumns);
  // Only the known pre-migration schema warrants a retry. Auth, permission,
  // network and unrelated schema failures must retain their normal behavior.
  if (!missing(result, matchingColumns) || !isCurrent()) return {...result, matchingAvailable: true, expanded};
  return {...await read(basicColumns), matchingAvailable: false, expanded:false};
}

export function basicWorkspace(values) {
  return Object.fromEntries(['display_name', 'career_goal', 'next_step'].map(name => [name, values[name]]));
}
