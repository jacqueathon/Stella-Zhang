// Read the same owner-scoped sources as the dashboard. Never start the sync worker.
import {storageKey} from '../core.mjs';
import {createWorkspaceDatabase} from '../workspace-store.mjs';

let transact;
async function browserRecord(id) {
  if (indexedDB.databases && !(await indexedDB.databases()).some(db => db.name === 'hydra-stack-demo-workspaces')) return;
  transact ??= createWorkspaceDatabase(indexedDB);
  return transact(id);
}

const present = value => typeof value === 'string' && value.trim().length > 0;

export async function deviceResume(owner, read = browserRecord, legacy = key => localStorage.getItem(key)) {
  if (!owner) throw Error('Missing owner');
  const id = 'account-' + owner;
  const record = await read(id);
  // Never revive a deleted résumé from legacy storage over an existing workspace.
  const state = record == null ? JSON.parse(legacy(storageKey(id)) ?? 'null') : record.state;
  if ((record && !state) || (state && state.profile?.id !== id)) throw Error('Cannot verify browser workspace');
  return {text: present(state?.resumeText) ? state.resumeText : '', paused: record?.careerVault?.enabled === false};
}

export async function accountResumeExists(client, owner) {
  if (!owner) throw Error('Missing owner');
  // The same row may contain only a questionnaire or tailored applications.
  // A filtered HEAD returns a count without transferring any career documents.
  const {count, error} = await client.from('customer_resume_vault')
    .select('revision', {head:true, count:'exact'}).eq('owner_id', owner)
    .filter('payload->>resumeText', 'match', '[^[:space:]]')
    .abortSignal(AbortSignal.timeout(8000));
  if (error || ![0, 1].includes(count)) throw Error('Cannot verify account copy');
  return count === 1;
}

// Only called on explicit review. Exclude packages and questionnaire answers.
export async function readAccountResume(client, owner) {
  if (!owner) throw Error('Missing owner');
  const {data, error} = await client.from('customer_resume_vault')
    .select('resumeText:payload->>resumeText').eq('owner_id', owner).maybeSingle()
    .abortSignal(AbortSignal.timeout(8000));
  if (error || !present(data?.resumeText)) throw Error('Cannot read saved résumé');
  return data.resumeText;
}

export function describeResume(account, device, paused) {
  if (account && device) return ['Résumé text saved to your account',
    'There’s a copy in this browser too. Choose which one to review.'];
  if (account) return ['Résumé text saved to your account',
    'Review your education, projects, roles and skills without uploading the file again.'];
  if (device) return ['Résumé text saved in this browser',
    account === false ? 'No copy was found on your account.' :
      paused ? 'Private sync is paused. You can check your account separately.' : 'We couldn’t check your account.'];
  if (paused && account === undefined) return ['Private sync is paused',
    'No résumé text was found in this browser. Check your account for an earlier copy.'];
  if (account === undefined || device === undefined) return ['Résumé status unavailable',
    'We couldn’t finish checking for saved text. You can try again or keep editing your profile.'];
  return ['No saved résumé text found',
    'You can import details without saving the résumé. To keep the text for next time, choose a file and select “Save as main résumé”.'];
}
