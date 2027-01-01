// One explicit save, using the dashboard's owner, lock, storage and revision checks.
// Do not start a background sync or publish unrelated device edits from this form.
import {careerSnapshot, validateCareer} from '../career-vault.mjs';
import {resumeLimit} from '../company-package.mjs';
import {createWorkspaceStore, createWorkspaceDatabase} from '../workspace-store.mjs';
import {resumeVaultRequest} from './resume-vault-store.mjs';

export async function commitMainResume({owner, text, active, store, request, replace, deviceOnly}) {
  if (!owner || typeof text !== 'string' || !text.trim() || text.includes('\0') || text.length > resumeLimit)
    throw Error('Invalid résumé');
  const guard = () => { if (!active()) throw Error('Account changed'); };
  guard();
  const id = 'account-' + owner;
  const before = await store.checkpoint(id, null);
  guard();
  if (before.state?.profile?.id !== id) throw Error('Unexpected owner');
  const meta = before.careerVault || {};
  if ((meta.enabled === false) !== deviceOnly) throw Error('Sync setting changed');
  const local = careerSnapshot(before.state);
  const row = deviceOnly ? null : await request({read:true});
  guard();
  if (row !== null && (!Number.isSafeInteger(row.revision) || row.revision < 1)) throw Error('Invalid version');
  const version = row?.revision ?? 0;
  if (!deviceOnly && meta.version && version < meta.version) throw Error('Account changed');
  const cloud = row ? validateCareer(row.payload) : careerSnapshot({});
  if ([local.resumeText, cloud.resumeText].some(copy => copy.trim() && copy !== text) && !replace()) return 'cancelled';
  guard();
  let nextVersion = version;
  if (!deviceOnly && cloud.resumeText !== text) {
    const payload = validateCareer({...cloud, resumeText:text});
    const result = await request({expected:version, payload});
    guard();
    if (result?.revision !== version + 1) throw Error('Unconfirmed save');
    nextVersion = result.revision;
  }
  try {
    await store.checkpoint(id, before.revision, current => {
      guard();
      current.state.resumeText = text;
      // Keep existing recovery copies, pause preferences and other field baselines.
      current.careerVault = {...meta, originalLocal:meta.originalLocal ?? local};
      if (!deviceOnly) Object.assign(current.careerVault, {
        originalCloud:meta.originalCloud ?? cloud, version:nextVersion,
        baseline:{...(meta.baseline ?? careerSnapshot({})), resumeText:text}
      });
      return current;
    });
  } catch (error) {
    if (deviceOnly) throw error;
    guard();
    return 'account-only';
  }
  guard();
  return deviceOnly ? 'device' : 'saved';
}

export async function saveMainResume({owner, client, ...options}) {
  const id = 'account-' + owner;
  const store = createWorkspaceStore(key => ({id:key}), () => localStorage, navigator.locks,
    createWorkspaceDatabase(indexedDB));
  const request = resumeVaultRequest(client, owner, options.active);
  return navigator.locks.request('career-vault:' + id, () =>
    commitMainResume({owner, store, request, ...options}));
}
