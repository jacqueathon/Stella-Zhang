import {roleBeta} from '../job-beta.mjs';
import {v11Enabled} from '../job-reading.mjs';
import {careerVaultEnabled} from '../career-vault.mjs';
import {resumeVaultRequest} from './resume-vault-store.mjs';
import {newsroomEnabled} from '../newsroom/feature.mjs';
import {installSchoolPicker} from './schools.mjs';
import {askResumePermission, matchingNoticeVersion} from './matching-consent.mjs';
import { projectUrl, publicKey } from './config.mjs';
import { publicSettings } from './settings.mjs';
import { linkedinSignInEnabled, linkedinProvider, linkedinAuth, linkedinReturn, linkedinName } from './linkedin.mjs';
import { matchingFields, careerFocuses, preferredLocations, opportunityTypes, workModes, preferenceColumns } from './profile.mjs';
import { readWorkspace, matchingColumns, basicWorkspace } from './workspace-store.mjs';
import {careerHistoryReader} from '../career-history.mjs';

const byId = id => document.getElementById(id);
const status = (message, intro = false) => {
  const line = byId('status');
  line.textContent = message;
  line.classList?.toggle('workspace-intro', intro);
};
const login = byId('login');
const workspace = byId('workspace');
const resetSchool = installSchoolPicker(workspace, {
  approve: current => approveResume('profile', current),
  file: text => profileView?.file(text),
  reading: value => profileView?.reading(value)
});
const sections = ['credentials', 'verify', 'recovery', 'account'];
let matchingAvailable = true;
let expanded = false;
let client, makeClient, session, revision, expiryTimer, dataClient, dataToken;
let generation = 0;
let profileView;
function approveResume(surface, sameFile) {
  const ticket = generation, owner = session?.user.id;
  const current = () => Boolean(owner && ticket === generation && owner === session?.user.id && sameFile());
  return askResumePermission({current, async record() {
    const {error} = await client.from('customer_matching_consents')
      .insert({owner_id:owner, surface, notice_version:matchingNoticeVersion})
      .abortSignal(AbortSignal.timeout(12000));
    if (error) throw error;
  }});
}

function profileAppearance() {
  profileView?.close();
  profileView = undefined;
  if (document.documentElement?.dataset.hsTheme !== 'hissy' || workspace.hidden || !session || revision === undefined) return;
  const ticket = generation, owner = session.user.id;
  const active = () => ticket === generation && session?.user.id === owner &&
    !workspace.hidden && document.documentElement.dataset.hsTheme === 'hissy';
  // Load the enhancement only for this view. The regular form remains usable on failure.
  import('../hissy/profile.mjs').then(({mountProfile}) => {
    if (!active() || profileView) return;
    profileView = mountProfile({form:workspace, owner, active, available:matchingAvailable,
      client:careerVaultEnabled ? client : null});
  }).catch(() => {});
}
document.addEventListener?.('hs-appearance', profileAppearance);
let closing = false;
let creating = new URLSearchParams(location.search).get('view') === 'signup';
let mounted = false;
let dashboardOwner, clearResearch;
// A message for the sign-in form after returning from LinkedIn without a session.
let linkedinNotice;
const requestedView = new URLSearchParams(location.search).get('view');
const returnToJobs = new URLSearchParams(location.search).get('from') === 'jobs';
const displayName = user => user.user_metadata?.display_name || user.email?.split('@')[0] || 'My account';

function dashboardVisible(visible) {
  byId('account-panel').hidden = visible;
  byId('dashboard').hidden = !visible;
  document.querySelector('link[href="/account/account.css"]').disabled = visible;
  for (const sheet of document.querySelectorAll('[data-dashboard-style]')) sheet.media = visible ? 'all' : 'not all';
}

async function openDashboard(values, ticket) {
  if (newsroomEnabled && requestedView === 'newsroom') {
    const {mountNewsroom} = await import('../newsroom/reader.mjs');
    if (ticket !== generation) return;
    dashboardOwner = session.user.id;
    mounted = true;
    dashboardVisible(true);
    document.title = 'Newsroom · HydraStack';
    await mountNewsroom(byId('app'), client, () => ticket === generation);
    return;
  }
  const dashboard = await import('../app.mjs');
  if (ticket !== generation) return;
  clearResearch = dashboard.clearResearch;
  dashboardOwner = session.user.id;
  mounted = true;
  const owner = dashboardOwner;
  const beta = v11Enabled ? roleBeta(client, owner,
    () => ticket === generation && session?.user?.id === owner && dashboardOwner === owner) : null;
  await dashboard.mountCustomer(session.user.id, values, requestedView === 'jobs',
    async (filters, signal) => {
      if (filters.v11Controls===true) return beta;
      if (filters.z12) {
        if(ticket!==generation || session?.user?.id!==dashboardOwner)throw Error('Session changed');
        const {data,error}=await client.rpc('z12_job',filters.z12).abortSignal(signal);
        if(error || ticket!==generation || session?.user?.id!==dashboardOwner)throw Error('Report unavailable');
        return data;
      }
      if (!filters.listing_id) {
        const {scope,h1b,...base} = filters;
        if(scope) return client.rpc('hs_remote_jobs',filters).abortSignal(signal);
        return h1b ? client.rpc('explore_h1b_jobs', {h1b,...base}).abortSignal(signal)
          : client.rpc('explore_jobs', base).abortSignal(signal);
      }
      const {data,error} = await client.rpc('explore_job_detail', filters).abortSignal(signal);
      return {data,error,profileSkills:values.skills,readV11:beta?.read};
    }, async body=>{
      if(ticket!==generation)throw Error('Session changed');
      const {data,error}=await client.functions.invoke('atlas-people-v2',{body});
      if(error||ticket!==generation)throw Error('Search unavailable');
      return data;
    }, () => client.rpc('atlas_h1b_summary').abortSignal(AbortSignal.timeout(12000)),
    async employer=>{
      if(ticket!==generation)throw Error('Session changed');
      const result=await client.rpc('atlas_role_titles',{p_employer:employer}).abortSignal(AbortSignal.timeout(12000));
      if(ticket!==generation)throw Error('Session changed');
      return result;
    }, careerStyleStore(session.user, ticket), async params=>{
      if(ticket!==generation || session?.user?.id!==dashboardOwner)throw Error('Account changed');
      const {data,error}=await client.rpc('sync_career_progress',{...params,p_owner:dashboardOwner})
        .abortSignal(AbortSignal.timeout(12000));
      if(error||ticket!==generation||session?.user?.id!==dashboardOwner)throw Error('Sync unavailable');
      return data;
    }, careerVaultEnabled ? resumeVaultRequest(client,session.user.id,()=>ticket===generation&&session?.user?.id===dashboardOwner) : undefined,
    async (action,payload)=>{
      const current=()=>ticket===generation && session?.user?.id===dashboardOwner;
      if(!current())throw Error('Session changed');
      const {data,error}=await client.rpc('member_network_plan',{p_action:action,p_payload:payload,p_owner:dashboardOwner})
        .abortSignal(AbortSignal.timeout(12000));
      if(error||!current())throw Error('Plan unavailable');
      return data;
    },async()=>{
      if(ticket!==generation)throw Error('Session changed');
      const {data,error}=await client.rpc('atlas_top_outlook_v1').abortSignal(AbortSignal.timeout(8000));
      if(error||ticket!==generation)throw Error('Forecast unavailable');
      return data;
    },async (params,signal)=>{
      const current=()=>ticket===generation && session?.user?.id===dashboardOwner;
      if(!current())return null;
      const {data,error}=await client.rpc('z9_company_activity',params).abortSignal(signal);
      return !error&&current()?data:null;
    },async (signal,employer)=>{
      const current=()=>ticket===generation && session?.user?.id===dashboardOwner;
      if(!current())return null;
      const {data,error}=await client.rpc('hydra_intel_brief_v30',{p_employer:employer}).abortSignal(signal);
      return !error&&current()?data:null;
    }, careerHistoryReader(client, dashboardOwner,
      () => ticket === generation && session?.user?.id === dashboardOwner),
    current => approveResume('company', current));
  if (ticket !== generation) return;
  dashboardVisible(true);
  document.title = 'Dashboard · Hydra Stack';
  void dashboard.loadDirectory(async()=>{
    const fields='id,name,company,title,topic,school,kind,checked_on,source_url';
    const signal=AbortSignal.timeout(10000);
    const read=columns=>client.from('priority_directory').select(columns)
      .order('checked_on',{ascending:false}).order('id').limit(500)
      .abortSignal(signal);
    let {data,error}=await read(fields+',linkedin_url');
    // During rollout the optional profile column may not yet be in the schema.
    if(ticket===generation&&['42703','PGRST204'].includes(error?.code)&&/\blinkedin_url\b/.test(error.message)){
      ({data,error}=await read(fields));
    }
    if(error||ticket!==generation)throw Error('Directory unavailable');
    return data;
  }, async()=>{
    // Called once, only when this customer visits Discover people.
    const current=()=>ticket===generation && session?.user?.id===dashboardOwner;
    if(!current())throw Error('Session changed');
    const {data,error}=await client.from('networking_discovery_events')
      .select('name,title,company,topic,event_date,checked_on,source_url,linkedin_url')
      .order('event_date',{ascending:false}).order('name').limit(400)
      .abortSignal(AbortSignal.timeout(10000));
    if(error||!current())throw Error('Past programmes unavailable');
    return data;
  }, async()=>{
    if(ticket!==generation || session?.user?.id!==dashboardOwner)return [];
    const {data,error}=await client.from('networking_reviewed_profiles')
      .select('id,kind,name,title,company,topic,event_date,checked_on,source_url,linkedin_url')
      .order('checked_on',{ascending:false}).order('id').limit(400)
      .abortSignal(AbortSignal.timeout(3500));
    return error||ticket!==generation||session?.user?.id!==dashboardOwner?[]:data;
  }, async()=>{
    const current=()=>ticket===generation && session?.user?.id===dashboardOwner;
    if(!current())return [];
    const {data,error}=await client.from('networking_role_contacts')
      .select('id,name,title,company,city,source_url,linkedin_url,checked_on,expires_at,executive,uci_graduate,scope_urls')
      .order('id').limit(500).abortSignal(AbortSignal.timeout(3500));
    return error||!current()?[]:data;
  });
}


// Career style questionnaire answers for the signed-in customer. Row-level security limits
// every read and write to the owner. If the table has not been created yet the calls fail
// and the dashboard keeps the answers on this device only.
function careerStyleStore(user, ticket) {
  const current = () => { if (ticket !== generation) throw Error('Session changed'); };
  return {
    email: user.email || '',
    async read() {
      current();
      const {data, error} = await client.from('career_style_responses').select('about,answers,completed_at')
        .eq('owner_id', user.id).maybeSingle().abortSignal(AbortSignal.timeout(12000));
      current();
      if (error) throw error;
      return data;
    },
    async save(row) {
      current();
      // owner_id is not sent: the column default (auth.uid()) supplies it and customers cannot write it.
      const {error} = await client.from('career_style_responses').upsert(row, {onConflict: 'owner_id'})
        .abortSignal(AbortSignal.timeout(12000));
      if (error) throw error;
    }
  };
}

function show(section, message) {
  byId('back-home').hidden = section === 'account' || Boolean(session);
  for (const id of sections) byId(id).hidden = id !== section;
  status(message);
}

function showPreferences(data) {
  const fields = workspace.elements;
  const choices = (control, options, custom = false) => {
    control.length = 1;
    for (const value of options) control.add(new Option(value, value));
    if (custom) control.add(new Option('Other — enter your own', 'other'));
  };
  choices(fields.career_focus, expanded ? careerFocuses : careerFocuses.slice(0,3), expanded);
  choices(fields.preferred_location, preferredLocations, expanded);
  for (const label of workspace.querySelectorAll('[data-expanded]')) label.hidden = !expanded;
  if (expanded) {
    choices(fields.opportunity_type, opportunityTypes);
    choices(fields.work_mode, workModes);
    for (const name of preferenceColumns) fields[name].value = data?.[name] ?? '';
  }
  for (const [name, custom, container] of [['career_focus','custom_focus','custom-focus'],
                                         ['preferred_location','custom_location','custom-location']]) {
    const value = data?.[name] ?? '';
    const select = fields[name];
    select.value = value;
    const other = expanded && value && (!select.value || value === 'other');
    if (other) select.value = 'other';
    fields[custom].value = other ? value : '';
    select.onchange = () => {
      const visible = select.value === 'other';
      byId(container).hidden = !visible;
      fields[custom].required = visible;
      fields[custom].disabled = !visible;
    };
    select.onchange();
  }
}

function workspaceBusy(busy) {
  for (const control of workspace.elements) control.disabled = busy;
  if (!matchingAvailable) for (const name of matchingColumns) workspace.elements[name].disabled = true;
  if (!expanded) for (const name of preferenceColumns) workspace.elements[name].disabled = true;
  for (const name of ['custom_focus','custom_location']) {
    workspace.elements[name].disabled = busy || !matchingAvailable || !workspace.elements[name].required;
  }
}

function clearPrivate() {
  generation++;
  document.querySelector('#resume-consent')?.close?.();
  profileView?.close();
  profileView = undefined;
  clearResearch?.();
  dashboardVisible(false);
  if (mounted) {
    if (requestedView === 'newsroom') document.title = 'Customer workspace · Hydra Stack';
    byId('modal').close();
    byId('modal').replaceChildren();
    byId('toast').textContent = '';
    byId('app').replaceChildren();
    mounted = false;
  }
  byId('settings').hidden = byId('back-dashboard').hidden = true;
  byId('account-title').textContent = 'Customer workspace';
  clearTimeout(expiryTimer);
  session = null;
  dataClient = dataToken = null;
  revision = undefined; // A successful empty read alone permits an insert.
  matchingAvailable = true;
  expanded = false;
  byId('profile-error').hidden = true;
  byId('matching-fields').hidden = false;
  byId('matching-notice').hidden = true;
  workspace.reset();
  resetSchool();
  byId('skill-results').textContent = '';
  byId('skill-tools').open = false;
  byId('profile-options').open = false;
  workspace.hidden = true;
  byId('reload').hidden = true;
  byId('identity').textContent = '';
  login.reset();
  byId('recovery').reset();
  workspaceBusy(false);
}

function signedOut(message) {
  clearPrivate();
  closing = false;
  credentialMode();
  show('credentials', message ?? linkedinNotice ?? (creating ? 'Create your account to start your career workspace.' : 'Sign in to access your saved career goal and next step.'));
  linkedinNotice = undefined;
  loginBusy(false);
}

function loginBusy(busy) {
  for (const control of [...login.elements, byId('mode'), byId('reset'), byId('linkedin-login')]) control.disabled = busy;
}

function setExpiry() {
  clearTimeout(expiryTimer);
  const delay = session.expires_at * 1000 - Date.now();
  expiryTimer = setTimeout(() => signedOut('Your session expired. Sign in again.'), Math.max(0, delay));
}

function authChanged(event, next) {
  if (!next || event === 'SIGNED_OUT') {
    signedOut(closing || session ? 'Signed out.' : undefined);
    return;
  }
  if (closing) return;
  if (!(next.expires_at * 1000 > Date.now())) {
    signedOut('Your session expired. Sign in again.');
    return;
  }
  if (next.user.id === session?.user.id) {
    session = next;
    setExpiry();
    return;
  }
  if (dashboardOwner && dashboardOwner !== next.user.id) {
    clearPrivate();
    location.replace('/account/');
    return;
  }
  clearPrivate();
  session = next;
  setExpiry();
  byId('identity').textContent = next.user.email;
  byId('logout').disabled = false;
  show('account', 'Loading your workspace…');
  // Leave the SDK auth callback synchronously, without taking another auth lock.
  const ticket = generation;
  setTimeout(() => { if (ticket === generation) loadWorkspace(); }, 0);
}

function table(token) {
  // Capture the access token before dispatch. An old write cannot acquire a
  // newly signed-in user's JWT, including on the first insert with a DB default.
  if (token !== dataToken) {
    dataClient = makeClient({ accessToken: async () => token });
    dataToken = token;
  }
  return dataClient.from('customer_workspaces');
}

function rejectSession() {
  clearPrivate();
  closing = true;
  byId('logout').disabled = false;
  show('account', 'The service rejected this session. Sign out and sign in again.');
}

async function loadWorkspace() {
  const ticket = ++generation;
  const { access_token: token, user } = session;
  // Fetch only public code while awaiting the profile. Mounting still requires
  // the current session, a successful read and the matching generation.
  const hint=document.querySelector('link[data-dashboard-entry]');
  if(hint?.dataset?.dashboardEntry && !['workspace','settings','newsroom','signup'].includes(requestedView)){
    const link=document.createElement('link');
    link.rel='modulepreload';
    link.href=hint.dataset.dashboardEntry;
    document.head.append(link);
    delete hint.dataset.dashboardEntry;
  }
  // Replace a loaded draft and its revision only after the read succeeds.
  workspaceBusy(true);
  byId('reload').hidden = true;
  status('Loading your workspace…');
  try {
    const { data, error, status: code, matchingAvailable: available, expanded: detailed } = await readWorkspace(
      () => table(token), user.id, () => ticket === generation);
    if (ticket !== generation) return;
    if (code === 401) {
      if (token === session.access_token) return rejectSession();
      byId('reload').hidden = false;
      status(workspace.hidden ? 'Session refreshed. Choose Reload saved workspace to retry.' :
        'Session refreshed. Your draft is here. Choose Save workspace to keep it or Reload saved workspace to retry.');
      return;
    }
    if (error) throw error;
    matchingAvailable = available;
    expanded = detailed;
    byId('matching-details').hidden = !available;
    byId('profile-options').open = Boolean(data);
    byId('options-label').textContent = available
      ? 'Add preferences, experience or a reminder (optional)'
      : 'Add a reminder (optional)';
    byId('profile-error').hidden = true;
    byId('matching-fields').hidden = !available;
    byId('matching-notice').hidden = available;
    revision = data?.revision ?? null;
    if (available) showPreferences(data);
    byId('skill-source').value = '';
    byId('skill-results').textContent = '';
    resetSchool();
    for (const name of ['university', 'career_goal', 'next_step', 'graduation_month', 'skills'])
      workspace.elements[name].value = data?.[name] ?? '';
    workspace.elements.display_name.value = data?.display_name || (data ? displayName(user) : linkedinName(user));
    if (data && requestedView !== 'workspace' && requestedView !== 'settings') {
      await openDashboard({...data, display_name: workspace.elements.display_name.value}, ticket);
      return;
    }
    byId('back-dashboard').hidden = !data;
    if (returnToJobs) {
      byId('back-dashboard').href = '/account/?view=jobs';
      byId('back-dashboard').textContent = '← Back to jobs';
    }
    if (data && requestedView === 'settings') {
      byId('account-title').textContent = 'Account settings';
      byId('settings').hidden = false;
      status('Manage your sign-in details.');
      return;
    }
    byId('account-title').textContent = data ? 'Your career profile' : 'Set up your workspace';
    workspace.hidden = false;
    status((data ? 'Your saved workspace. ' : 'Your workspace is empty. ') + (available
      ? 'Start with your name, goal, focus and skills. Everything else is optional.'
      : 'Add your name and career goal.'), true);
    profileAppearance();
  } catch {
    if (ticket !== generation) return;
    byId('reload').hidden = false;
    status(workspace.hidden ? 'Could not load your workspace. Retry to enable editing.' :
      'Could not load your workspace. Your draft is here. Retry loading the saved copy.');
    if (!workspace.hidden) profileAppearance();
  } finally {
    if (ticket === generation) workspaceBusy(false);
  }
}

byId('skill-scan').onclick = async () => {
  if (!session || workspace.hidden || !expanded) return;
  const ticket = generation;
  const output = byId('skill-results');
  output.textContent = 'Looking for skills…';
  try {
    const { loadCareerModel, skillSuggestions } = await import('../career-coach.mjs');
    const model = await loadCareerModel();
    if (ticket !== generation || !session || workspace.hidden) return;
    const fields = workspace.elements;
    const profile = {goal:fields.career_goal.value, roles:fields.target_roles.value,
      focus:fields.custom_focus.required ? fields.custom_focus.value : fields.career_focus.value,
      skills:fields.skills.value.split(',').map(s=>s.trim()).filter(Boolean)};
    const matches = skillSuggestions(model, profile, fields.experience.value+'\n'+byId('skill-source').value);
    output.textContent = matches.length ? 'Select a skill to add it to your draft.' : 'No new skills recognized. You can enter skills directly above.';
    for (const skill of matches) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '+ '+skill;
      button.onclick = () => {
        const skills = fields.skills.value.split(',').map(s=>s.trim()).filter(Boolean);
        if (!skills.some(s=>s.toLowerCase() === skill.toLowerCase())) skills.push(skill);
        if (skills.length > 20 || skills.join(', ').length > 400) {
          output.textContent = 'The skills list is full. Remove a skill before adding more.';
          return;
        }
        fields.skills.value = skills.join(', ');
        button.remove();
        if (!output.children.length) output.textContent = 'Skills added to your draft. Save your workspace to keep them.';
      };
      output.append(button);
    }
  } catch {
    if (ticket === generation) output.textContent = 'Suggestions are unavailable. You can still enter skills above.';
  }
};

// If a user collapses a partially edited custom location, keep the invalid
// field reachable for native validation. Collapsing never clears a preference.
workspace.addEventListener?.('invalid', event => {
  const options = byId('profile-options');
  if (options.contains(event.target)) options.open = true;
}, true);

workspace.onsubmit = async event => {
  event.preventDefault();
  if (!session || revision === undefined || workspace.hidden) return;
  const ticket = generation;
  const { access_token: token, user } = session;
  let values = Object.fromEntries(new FormData(workspace));
  values.display_name = values.display_name.trim();
  values.career_goal = values.career_goal.trim();
  if (!values.display_name || !values.career_goal) {
    status('Enter your name and career goal.');
    return;
  }
  try {
    byId('profile-error').hidden = true;
    values = {...basicWorkspace(values), ...(matchingAvailable ? matchingFields(values, expanded) : {})};
  }
  catch (error) {
    byId('profile-options').open = true;
    byId('profile-error').textContent = error.message;
    byId('profile-error').hidden = false;
    return;
  }
  if (profileView && !profileView.canLeave()) return;
  workspaceBusy(true);
  byId('reload').hidden = true;
  status('Saving…');
  try {
    const records = table(token);
    const request = revision === null ? records.insert(values) :
      records.update(values).eq('owner_id', user.id).eq('revision', revision);
    const { data, error, status: code } = await request.select('revision').maybeSingle();
    if (ticket !== generation) return;
    if (code === 401) {
      if (token === session.access_token) return rejectSession();
      status('Session refreshed. Your draft is here. Choose Save workspace to retry.');
      return;
    }
    if (error || !data) throw new Error('Unconfirmed write');
    revision = data.revision;
    profileView?.file(null);
    location.replace(returnToJobs ? '/account/?view=jobs' : '/account/');
  } catch {
    if (ticket !== generation) return;
    byId('reload').hidden = false;
    status('Save unconfirmed. Your draft is here. Retry, or reload the saved copy to resolve a conflict.');
  } finally {
    if (ticket === generation) workspaceBusy(false);
  }
};
byId('reload').onclick = () => {
  if (workspace.hidden || window.confirm('Replace this draft with the saved workspace once it loads?')) loadWorkspace();
};
byId('logout').onclick = async () => {
  clearPrivate();
  closing = true;
  byId('logout').disabled = true;
  show('account', 'Signing out…');
  const ticket = generation;
  try {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    if (ticket === generation) signedOut('Signed out.');
  } catch {
    if (!session && !closing && generation === ticket + 1) {
      status('Signed out on this device. The service could not confirm session revocation.');
      return;
    }
    if (ticket !== generation) return;
    byId('logout').disabled = false;
    status('Sign-out could not be confirmed. Retry sign out.');
  }
};
function credentialMode() {
  byId('account-title').textContent = creating ? 'Create your account' : 'Welcome back';
  byId('submit-login').textContent = creating ? 'Sign up' : 'Sign in';
  byId('mode').textContent = creating ? 'Use existing account' : 'Create an account';
  login.elements.password.autocomplete = creating ? 'new-password' : 'current-password';
  login.elements.password.minLength = creating ? 8 : 1;
  byId('password-help').hidden = !creating;
  byId('password-help').textContent = creating ? 'Use at least 8 characters.' : '';
  byId('signup-consent').hidden = !creating;
  byId('terms-accepted').required = creating;
  byId('terms-accepted').checked = byId('marketing-opt-in').checked = false;
}
byId('mode').onclick = () => {
  creating = !creating;
  credentialMode();
  login.elements.password.value = '';
  status(creating ? 'Create your account to start your career workspace.' : 'Sign in to your account.');
  login.elements.email.focus();
};

const callbackUrl = new URL('./', import.meta.url).href;
async function credentialsAction(action) {
  if (action === 'signup' && (!creating || !byId('terms-accepted').checked)) {
    status('Please review and accept the Terms and Conditions to register.');
    return;
  }
  const ticket = generation;
  const { email, password } = Object.fromEntries(new FormData(login));
  loginBusy(true);
  status('Contacting the account service…');
  try {
    if (action === 'reset') {
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: callbackUrl });
      if (error) throw error;
      if (ticket === generation) status('If eligible, you will receive a password reset email.');
    } else if (action === 'signup') {
      const { error } = await client.auth.signUp({ email, password, options: {
        emailRedirectTo: callbackUrl,
        data: {matching_notice_version:matchingNoticeVersion, accepted_terms:true,
          marketing_opt_in:byId('marketing-opt-in').checked === true}
      } });
      if (error) throw error;
      if (ticket === generation) {
        byId('terms-accepted').checked = byId('marketing-opt-in').checked = false;
        status('Check your email to confirm your account. If prompted, sign in after confirming.');
      }
    } else {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch {
    if (ticket === generation) status('Request unsuccessful. Check your details and connection, then retry.');
  } finally {
    if (ticket === generation) { login.elements.password.value = ''; loginBusy(false); }
  }
}
login.onsubmit = e => { e.preventDefault(); credentialsAction(creating ? 'signup' : 'signin'); };
byId('reset').onclick = () => { if (login.elements.email.reportValidity()) credentialsAction('reset'); };

// Sign in with LinkedIn. The button stays hidden unless the feature is switched on.
byId('linkedin-entry').hidden = !linkedinSignInEnabled;
byId('linkedin-login').onclick = async () => {
  if (!linkedinSignInEnabled || !makeClient) return;
  const ticket = generation;
  loginBusy(true);
  status('Opening LinkedIn…');
  try {
    // On success the browser leaves for LinkedIn and comes back to this page with a one-time code.
    const { error } = await makeClient({ auth: linkedinAuth }).auth.signInWithOAuth({
      provider: linkedinProvider, options: { redirectTo: callbackUrl } });
    if (error) throw error;
  } catch {
    if (ticket !== generation) return;
    loginBusy(false);
    status('LinkedIn sign-in is unavailable right now. Use your email and password instead.');
  }
};

byId('settings-reset').onclick = async () => {
  if (!session) return;
  const ticket = generation;
  const { error } = await client.auth.resetPasswordForEmail(session.user.email, { redirectTo: callbackUrl });
  if (ticket === generation) status(error ? 'Could not send the reset email. Try again.' : 'Check your email for the password reset link.');
};

function emailLink(type, hash) {
  // This client's link session is memory-only and isolated from an existing
  // customer's persisted session. No workspace requests run on this path.
  const temporary = makeClient({ auth: { persistSession: false, autoRefreshToken: false,
    detectSessionInUrl: false, storageKey: 'hydra-email-' + crypto.randomUUID() } });
  const finish = message => {
    show(null, message);
    const link = document.createElement('a');
    link.href = callbackUrl;
    link.textContent = 'Return to account';
    byId('status').after(link);
  };
  show('verify', type === 'recovery' ? 'Continue to reset your password.' : 'Continue to confirm your email.');
  byId('verify').onsubmit = async event => {
    event.preventDefault();
    show(null, 'Checking your email link…');
    try {
      const { data, error } = await temporary.auth.verifyOtp({ type, token_hash: hash });
      if (error || !data.session) throw new Error();
      hash = null;
      if (type === 'email') {
        const persistent = makeClient({ auth: { detectSessionInUrl: false } });
        const {data: existing, error: readError} = await persistent.auth.getSession();
        if (readError || (existing.session && existing.session.user.id !== data.session.user.id)) {
          return finish('Email confirmed. Sign out of the other account to continue.');
        }
        const {error: sessionError} = await persistent.auth.setSession({
          access_token: data.session.access_token, refresh_token: data.session.refresh_token
        });
        if (sessionError) return finish('Email confirmed. Sign in to continue.');
        location.replace(callbackUrl);
        return;
      }
      show('recovery', 'Choose a new password.');
      byId('recovery').elements.password.focus();
    } catch { finish('This email link could not be verified. Request a fresh link.'); }
  };
  byId('recovery').onsubmit = async event => {
    event.preventDefault();
    const form = byId('recovery');
    const password = form.elements.password.value;
    form.reset();
    show(null, 'Updating password…');
    try {
      const { error } = await temporary.auth.updateUser({ password });
      if (error) throw error;
      finish('Password updated. You can sign in with your new password.');
    } catch { show('recovery', 'Update failed. Retry or request a new link if it expired.'); }
  };
}

async function start() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const hasLink = Boolean(location.hash || (location.search && !['settings', 'workspace', 'signup', 'jobs', 'newsroom'].includes(requestedView)));
  // Read before the address bar is cleaned, so the one-time code never stays in the URL or history.
  const fromLinkedin = linkedinSignInEnabled && hasLink ? linkedinReturn(location.search, location.hash) : {};
  if (hasLink) history.replaceState(null, '', location.pathname);
  try {
    const { url, key } = publicSettings(projectUrl, publicKey);
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('./supabase.js', import.meta.url);
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    makeClient = options => window.supabase.createClient(url, key, {
      ...options,
      global: { fetch: (input, init = {}) => {
        const timeout = AbortSignal.timeout(15000);
        const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
        return fetch(input, { ...init, signal });
      } }
    });
    if (fromLinkedin.code) {
      // Exchange the code using the verifier this browser stored before leaving. The session is
      // saved by the SDK and picked up by the regular client below.
      let failed = false;
      try { failed = Boolean((await makeClient({ auth: linkedinAuth }).auth.exchangeCodeForSession(fromLinkedin.code)).error); }
      catch { failed = true; }
      if (failed) linkedinNotice = 'LinkedIn sign-in could not be completed. Try again, or use your email and password.';
    } else if (fromLinkedin.refused) {
      linkedinNotice = 'LinkedIn sign-in was cancelled. Try again, or use your email and password.';
    } else if (hasLink) {
      const type = fragment.get('type'), hash = fragment.get('token_hash');
      if (['email', 'recovery'].includes(type) && hash) return emailLink(type, hash);
      show(null, 'Invalid email link. Return to the account page and request a fresh link.');
      const link = document.createElement('a');
      link.href = callbackUrl; link.textContent = 'Return to account'; byId('status').after(link);
      return;
    }
    client = makeClient({ auth: { detectSessionInUrl: false, persistSession: true, autoRefreshToken: true } });
    client.auth.onAuthStateChange(authChanged);
  } catch {
    byId('account-title').textContent = 'Accounts are unavailable here';
    show(null, 'We couldn’t connect to the account service. Please try again later. You can explore the product in the meantime.');
    byId('account-fallback').hidden = false;
  }
}
// A mail link can also land in the already-open account tab.
window.addEventListener('hashchange', () => { if (location.hash) location.reload(); });
window.addEventListener('pagehide', () => { clearPrivate(); show(null, 'Checking session…'); });
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
start();
