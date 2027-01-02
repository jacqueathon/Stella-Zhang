import {configureHydraIntel} from './hydra-intel.mjs';
import * as hissy from './hissy/workspace.mjs';
import {contactBatch,contactTools,showContactBatch} from './hissy/network.mjs';
import {requestReport,reportBody} from './job-demand.mjs';
import {firstStep,jobPath,configureJobContext} from './job-path.mjs';
import {jobsNav} from './jobs-nav.mjs';
import {forYou} from './for-you.mjs';
import {archivedSkills, mountSkillGraph} from './archived-skills.mjs';
import {newsroomEnabled} from './newsroom/feature.mjs';
import {configureOutlook} from './role-outlook.mjs';
import {dossier,dossierLabel} from './dossier.mjs';
import {historyBadge,configureHistory} from './h1b.mjs';
import {networkButton,showNetwork} from './job-network.mjs';
import {reshape,sampleSkill,illuminate} from './atlas-fluid.mjs';
import {stations} from './atlas-instruments.mjs';
import {plate,skillProfile} from './atlas-plate.mjs';
import {connectedRole,roleOverview,roleCompany,offerReview,similarRoles} from './connected-role.mjs';
import {groupProgress,progressStages,jobCounts,isOpenJob} from './progress.mjs';
import {regionalAtlas,regionalEvidence} from './regional-companies.mjs';
import {configureWaves,renderIntel,renderEvidence,evidenceFor,intelTabs} from './intel.mjs';
import {installDetails} from './job-detail.mjs';
import {configureRoleJourney,archiveSummary} from './job-journey.mjs';
import {market,configureMarket} from './market-radar.mjs';
import {mountGuide,removeGuide,goalPrompt} from './student-start.mjs';
import {conversationStep,uniqueContacts} from './conversation-step.mjs';
import {mountFeed,savedListing} from './job-feed.mjs';
import {installBriefs} from './standard-brief.mjs';
import {enhanceExplore} from './jobs-browse.mjs';
import {networkLogo} from './network-logos.mjs';
import {companyLogo,installLogoFallback} from './company-logos.mjs';
installLogoFallback(document);
installNetworkMapTips({document,findPerson:id=>findPerson(id),helpers:{esc,safeUrl}});
import {eventStatus,nextLocalMidnight,upcomingEvents} from './events.mjs';
import {researchedEvents,eventSnapshotDate} from './event-data.mjs';
import {buildDossier,parseEventText,customEvent,normalizeCustomEvents} from './event-dossier.mjs';
import {renderDossier,dossierStart,pasteForm,reviewForm,eventTeaser,ensureDossierStyles} from './event-dossier-view.mjs';
import {localDay,saveTask,setTaskCompleted,deleteTask,followUpTitle} from './tasks.mjs';
import {createWorkspaceDatabase,createWorkspaceStore} from './workspace-store.mjs';
import {narrowTodo,taskResults} from './todo-list.mjs';
import {ensureTodoStyles,savedTaskSources} from './todo-list.mjs';
import {taskPage,taskWidget as renderTaskWidget,taskEditForm,leadTaskForm} from './tasks-view.mjs';
import {createCareerVault,careerSnapshot,equalCareer} from './career-vault.mjs';
import {progressSync} from './progress-sync.mjs';
import {ensureProgressStyles,progressHeader,boardContent,watchColumns,progressNote,progressHistory,progressEditor,followUpCounts,filterBoard,initialFilters,suggestedStage} from './progress-view.mjs';
ensureProgressStyles();
import {dashboardHistory} from './dashboard-history.mjs';
import {clearJobAddress,installJobSharing,shareButton,showJobAddress} from './job-share.mjs';
installJobSharing(document);
import {applicationStages} from './workspace-backup.mjs';
import {restoreOptions,chooseFile,readFile,restoreReview,restoreBack,selectedFields,updateReview} from './progress-restore.mjs';
import {reportImport,applyImport} from './progress-import.mjs';
import {exportOptions,progressFile,progressReport,reportHtml} from './progress-export.mjs';
import {networkEvidence as profileTopics,conversationCue} from './network-evidence.mjs';
import {topicPicker,contactCue} from './network-topics.mjs';
import {filterContacts} from './contacts.mjs';
import {normalizeContacts,saveContact,removeContact,connectionRows,metAt} from './own-contacts.mjs';
import {contactForm,contactDetail} from './own-contacts-view.mjs';
import {renderNetworkMap,installNetworkMapTips,foldedIndustries,industryOf} from './network-map.mjs';
import {networkCity} from './hissy/network-city.mjs';
import {installNetworkMapMotion} from './network-map-motion.mjs';
import {filterMeetings} from './meetings.mjs';
import {profiles,jobs,people,events} from './data.mjs';
import {createCompanyPackages} from './company-app.mjs';
import {askResumePermission} from './account/matching-consent.mjs';
import {customerProfile} from './account/profile.mjs';
import {roleContacts} from './role-contacts.mjs';
import {reviewedContacts} from './reviewed-people.mjs';
import {prioritise,savedRoles,directoryPeople} from './priority-directory.mjs';
import {rankLeads,rankLine,industryPanel} from './lead-ranking.mjs';
import {researchPanel,searchBoards,monthLabel,recommend} from './career-research.mjs';
import {loadCareerModel} from './career-coach.mjs';
import {coachButton,openCoach} from './coach-view.mjs';
import {openTaskPlanner} from './task-planner.mjs';
import {styleQuestions,aboutFrom,normalizeStyle,scoreStyle,matchFamilies,jobFamilies} from './career-style.mjs';
import {styleIntro,aboutForm,questionStep,resultsView,styleCard,ensureStyleStyles} from './career-style-view.mjs';
import {linkStyleToEvents,eventPicks,eventPicksSection} from './style-events.mjs';
// Dossiers judge events with the profile plus what the career style questionnaire adds.
linkStyleToEvents(()=>styleState());
import {readConnections,buildNetwork,demoConnections,normCompany} from './social-capital.mjs';
import {renderCapital} from './social-capital-view.mjs';
import {buildLens,normalizeDetails,applyDetails,parseDetailLines,mergeConnections,addContactRows,detailKey} from './network-lenses.mjs';
import {lensSection,lensBody,detailsForm,pasteDetailsForm,ensureLensStyles} from './network-lenses-view.mjs';
import {readAny} from './zip.mjs';
import {escapeHtml as esc,safeUrl,storageKey,initialState,updateLead,rankJobs,eligibility,connectionDraft,followupDraft,selectEvidence,storageNotice} from './core.mjs';
const $=s=>document.querySelector(s),app=$('#app'),modal=$('#modal');
const paths={home:'M3 10 12 3l9 7v10H4V10m5 10v-7h6v7',jobs:'M8 7V4h8v3M3 7h18v14H3zM3 12c5 3 13 3 18 0M10 13h4',people:'M16 21v-3c0-3-8-3-8 0v3M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M18 5a3 3 0 0 1 0 6m2 4c2 0 3 1 3 3',progress:'M4 20V10h4v10m4 0V4h4v16m4 0v-7h3v7',user:'M20 21v-3a8 8 0 0 0-16 0v3M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',arrow:'M4 12h15m-6-6 6 6-6 6',chevron:'m8 10 4 4 4-4',bookmark:'M6 3h12v19l-6-4-6 4z',spark:'m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3z',pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 0 1 14 0M14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0',calendar:'M4 5h16v16H4zM4 10h16M8 3v5m8-5v5',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',close:'m6 6 12 12M6 18 18 6',external:'M14 3h7v7m0-7L10 14m0-10H4v16h16v-6',check:'m5 12 4 4L20 5',info:'M12 8v.1m0 4v5M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',target:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 10v4m-2-2h4',book:'M3 4h7l2 3 2-3h7v16h-7l-2 2-2-2H3zM12 7v15',mail:'M3 5h18v14H3zm0 0 9 8 9-8',download:'M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0m-10-6v6l4 2',layers:'m12 2 10 6-10 6L2 8zm-10 10 10 6 10-6M2 17l10 6 10-6',plus:'M12 5v14M5 12h14',copy:'M9 9h12v12H9zM5 15H3V3h12v2',refresh:'M20 8a9 9 0 1 0 1 8M20 3v5h-5',logout:'M10 3H3v18h7m4-14 5 5-5 5m-6-5h11'};
const icon=n=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[n]||paths.spark}"/></svg>`;
let current=null,state=null,view='home',jobTab='jobs',networkTab='people',capital={net:null,error:'',ui:{industry:'',company:'',demo:false}},query='',region='',savedOnly=false,atlas=null,atlasError=false,toastTimer;
let taskFilter='open',renderedTaskState;
let uiVersion=0, pendingTaskForms=0, deferredTaskRefresh=false;
let eventFilter='all',eventDayTimer,eventDetailTrigger;
// Event dossier: the event whose dossier is open, and the text being reviewed before it is saved.
let dossierId=null,pastedEvent=null;
import {showPlan,closePlan,networkAIEnabled} from './network-plan.mjs';
let planRequest;
ensureDossierStyles();
let contactsSavedOnly=false,networkTopic='';
let discoveryShortcut;
// Contacts the student added. freshContact is highlighted once after it is saved;
// contactSignature lets another tab's change redraw this one only when something differs.
let freshContact=null,contactSignature='';
// Priority contacts layout: 'cards' (default) or 'map'. Map state is per session only.
let contactView='cards',mapExpanded=null;
// Industries the person opened on the mind map, and ones they folded again during a search.
const mapOpened=new Set(),mapClosed=new Set();let mapFilter='';
let meetingFilter='all';
// Career style questionnaire: the step being shown, and the account sync functions for a signed-in customer.
let quiz=null,styleRemote=null;
ensureStyleStyles();
let intelCompany='Experian',intelTab='overview';
let pendingRestore=null,backupRead=0;
// Network maps in Social Capital: which map is shown, the selected bubble and the filters.
let lensUi={lens:'company',group:'',query:'',hiring:false,recent:false},lensCache={net:null,sig:'',out:null};
ensureLensStyles();
let profileDraftBaseline=null,pendingProfileSwitch=null;
const sessionWarning='Tasks are kept for this session only. Browser storage is unavailable; export progress before closing.';
const workspaceUpdates=typeof BroadcastChannel==='function'?new BroadcastChannel('hydra-stack-demo-workspaces'):null;
let customer = null;
let approveCompanyFile;
let profileImportRevision = 0;
function approveImport(currentFile) {
  return customer ? approveCompanyFile?.(currentFile) : askResumePermission({demo:true, current:currentFile});
}
// The dashboard and planner both refresh the widget from the current workspace.
const taskWidget=tasks=>renderTaskWidget(tasks,customer&&state.leads);
let cloud,resumeVault,accountHistory;
const recordRoute=(replace=false)=>{
  clearJobAddress();
  if(customer)accountHistory?.write({view,jobTab,networkTab,dossierId},replace);
};
function savePosting(b){
   const id=b.dataset.id;
   const posting={url:id.slice(8),title:b.dataset.title,company:b.dataset.company};
   return writeWorkspace(next=>{
     if(next.leads[id])return false;
     next.leads[id]={type:'job',savedAt:new Date().toISOString(),stage:'Saved',posting};
   });
}
function postingButton(job){
  const url=safeUrl(job.url);
  if(!customer||!url.startsWith('https:'))return '';
  const key='posting:'+url;
  return '<button type="button" class="btn outline" data-action="save-posting" data-id="'+esc(key)+'" data-title="'+esc(job.title)+'" data-company="'+esc(job.employer||job.company)+'">'+(state.leads[key]?'View saved job':'Save job')+'</button>';
}
// Keep employer bookmarks in the same account-scoped workspace as saved jobs.
function employerPreferences(owner){
  const active=()=>customer===owner&&current===owner.id&&view==='jobs'&&jobTab==='companies'&&!hissy.enabled();
  return {
    read(){
      if(!active())return {};
      const saved=Object.entries(state.leads)
        .filter(([id,lead])=>id.startsWith('company:')&&lead.type==='company')
        .sort(([,a],[,b])=>b.savedAt.localeCompare(a.savedAt)).map(([id])=>id.slice(8));
      return {saved,profile:owner,jobs:savedRoles(state.leads,record),index:careerIndex};
    },
    async save(name,enabled){
      const {bookmarkEmployer}=await import('./company-insights.mjs');
      if(!active())return;
      const id='company:'+name;
      const expected=state.leads[id]?.savedAt;
      const result=await writeWorkspace(next=>active()&&bookmarkEmployer(next,name,enabled,expected));
      if(!active()||!result.ownsView)return;
      if(!enabled&&state.leads[id]){
        toast('Review this saved employer in My progress before removing it.');
        return navigate('progress',undefined,false,{savedId:id});
      }
      if(result.changed)toast(enabled?'Employer saved to My progress':'Employer removed from My progress');
    }
  };
}
function progressSummary(){
  const {jobs,active,interviews}=jobCounts(state.leads);
  const missing=active.filter(job=>!job.notes?.trim()).length;
  const count=(n,label)=>`<span><b>${n}</b> ${label}${n===1?'':'s'}</span>`;
  return `<div class="pg-stats">${count(jobs.length,'saved job')}${count(active.length,'active application')}${count(interviews,'interview')}
    ${missing?`<span class="visually-hidden">${missing} active ${missing===1?'application needs':'applications need'} a next step.</span>`:''}</div>`;
}
let searchPeople, readFeed, stopFeed, feedSearch;
let directory=people, directoryStatus='', directoryGeneration=0;
let discovery, readPastProgrammes, appearances=[];
async function openDiscovery(node){
  const owner=customer, generation=directoryGeneration;
  if(!owner || !node)return;
  try{
    const {createDiscovery}=await import('./network-discovery.mjs');
    if(!node.isConnected || owner!==customer || generation!==directoryGeneration)return;
    if(!document.getElementById('discovery-style')){
      const link=document.createElement('link');
      link.id='discovery-style';
      link.rel='stylesheet';
      link.href=new URL('./network-discovery.css',import.meta.url).href;
      document.head.append(link);
    }
    discovery??=createDiscovery(()=>readPastProgrammes(),()=>appearances,()=>profileTopics(customer));
    discovery.mount(node,directory,discoveryShortcut);
    discoveryShortcut=undefined;
  }catch{
    if(node.isConnected)node.textContent='Discovery is temporarily unavailable. Try Priority contacts.';
  }
}
function resetDirectory(){
  discovery?.dispose();
  discovery=readPastProgrammes=discoveryShortcut=undefined;
  appearances=[];
  directoryGeneration++;
  for(const person of directory)if(person.directory)recordsById.delete(person.id);
  directory=people;
  directoryStatus='';
}
export async function loadDirectory(read, readArchive, readReviewed, readRoles){
  readPastProgrammes=readArchive;
  const owner=customer, generation=++directoryGeneration;
  if(!owner)return;
  const [primary,extra,roles]=await Promise.allSettled([
    Promise.resolve().then(read),Promise.resolve().then(readReviewed),Promise.resolve().then(readRoles)
  ]);
  if(customer!==owner||generation!==directoryGeneration)return;
  let base=people;
  try{
    if(Array.isArray(primary.value))base=directoryPeople(people,primary.value);
  }catch{/* Keep the snapshot if the publisher sends a malformed batch. */}
  for(const p of directory)if(p.directory)recordsById.delete(p.id);
  ({directory,appearances}=reviewedContacts(base,extra.value));
  directory=roleContacts(directory,roles.value,Date.now(),appearances);
  for(const person of directory)if(person.directory)recordsById.set(person.id,person);
  directoryStatus=directory.length===people.length
    ?(primary.status==='rejected'?'Directory unavailable. ':'')+'Showing the recruiter snapshot only.'
    :primary.status==='rejected'?'Some directory sources are unavailable.':'';
  discovery?.update(directory);
  // A posting can be open before the optional directory finishes loading.
  // Refresh only the suggestions. Keep the analysis, inputs and scroll position.
  if(view==='jobs')for(const panel of document.querySelectorAll('#main details[data-role-state]')){
    const slot=panel.querySelector('[data-role-contact]');
    const role=panel.querySelector('z-job-context');
    if(!slot||!role||slot.contains(document.activeElement))continue;
    const job={url:panel.dataset.matchUrl||panel.dataset.posting,
      title:role.getAttribute('role-title'),company:role.getAttribute('employer'),
      location:panel.querySelector('[data-action="job-network"]')?.dataset?.location||''};
    if(job.company&&job.title)slot.innerHTML=conversationStep(job,owner,journeyPeople());
  }
  if(!modal.open && (view==='home'||view==='radar'||(view==='network'&&networkTab==='people')||view==='progress')
      && !document.activeElement?.matches('input,textarea,select,[contenteditable]'))renderPage();
}
let careerIndex, activeSearch, readMatchHistory;
export function clearResearch() {
  networkTopic='';
  removeGuide();
  clearCapital();
  hissyPages.reset();
  closePlan(); planRequest=undefined;
  cloud?.stop();cloud=undefined;accountHistory=undefined;
  resumeVault?.stop();resumeVault=undefined;
  configureHistory(null);
  configureOutlook(null);
  configureWaves(null);
  stopColumns?.(); stopColumns=undefined;
  configureJobContext(null);
  configureHydraIntel(null);
  configureRoleJourney(null);
  configureMarket(null);
  selectedCompany='';
  stopFeed?.(); stopFeed = searchPeople = readFeed = undefined;
  feedSearch = undefined;
  activeSearch?.abort();
  activeSearch=null;
  careerIndex=undefined;
  readMatchHistory=undefined;
  resetDirectory();
  quiz=styleRemote=null;
}
async function refreshResearch() {
  if (!customer || activeSearch) return;
  const controller = activeSearch = new AbortController();
  const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(45000)]);
  const owner=customer;
  const update=()=>{const panel=document.getElementById('live-careers');if(panel && customer===owner)panel.innerHTML=careerContent();};
  update();
  try {
    const [model,history] = await Promise.all([loadCareerModel(),readMatchHistory?.(signal)]);
    if(activeSearch!==controller || customer!==owner) return;
    const data = await searchBoards(model,owner,fetch,signal,history);
    if(activeSearch===controller) careerIndex=data;
  } catch { if(activeSearch===controller) careerIndex=null; }
  finally {
    if(activeSearch===controller){
      activeSearch=null;
      update();
      if(customer===owner&&view==='jobs'&&jobTab==='companies')$('hydra-intel-directory')?.refreshEmployers?.();
      if(customer===owner&&view==='network'&&networkTab==='people'&&!modal.open)renderPage();
    }
  }
}
function careerContent() {
  const p=customer;
  const choices=[p.opportunity,p.mode,p.location,p.availability && 'Start from '+monthLabel(p.availability)].filter(Boolean);
  const label=activeSearch?'Checking employer boards…':careerIndex===undefined?'Find matching jobs':careerIndex?'Refresh matches':'Retry search';
  const times=careerIndex?.sources.map(source=>source.checked).filter(Boolean).sort();
  const checked=times?.length ? new Date(times.at(-1)).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}) : '';
  if(!hissy.enabled()){
    return `<div class="job-search-header">
      <div class="match-target">
        <div class="match-heading">
          <h2>${esc(p.roles||p.focus)}</h2>
          <a href="/account/?view=workspace&from=jobs" aria-label="Edit search preferences">Edit</a>
        </div>
        ${p.goal&&p.goal!==(p.roles||p.focus)?'<p>'+esc(p.goal)+'</p>':''}
        ${choices.length?'<p class="subtitle">'+esc(choices.join(' · '))+'</p>':''}
        <div class="job-search-controls">
          <button class="btn" type="button" data-action="refresh-careers" ${activeSearch?'disabled':''}>${icon('search')}${label}</button>
          ${coachButton('compare')}
        </div>
      </div>
      </div>
      ${careerIndex===undefined
        ? '<p class="match-intro">Search 10 employer boards using your profile. Employers won’t receive your profile.</p>'
        : researchPanel(careerIndex,p,Date.now(),true,postingButton,hissy.matchHeader,{compact:true,checked})}`;
  }
  return `<div class="job-search-header">
    <div><p class="eyebrow">YOUR TARGET</p><h2>${esc(p.roles||p.focus)}</h2>
    ${p.goal&&p.goal!==(p.roles||p.focus)?'<p>'+esc(p.goal)+'</p>':''}
    ${choices.length?'<p class="subtitle">'+esc(choices.join(' · '))+'</p>':''}
    <a class="text-button" href="/account/?view=workspace&from=jobs">Edit search preferences</a><div class="coach-actions">${coachButton('compare')}</div></div>
    <div class="job-search-controls">
      <button class="btn" type="button" data-action="refresh-careers" ${activeSearch?'disabled':''}>${icon('search')}${label}</button>
      <small>${checked?'Last checked '+esc(checked):'10 employer boards'}</small>
      <p class="sj-help">Up to six personalised results from ten employer boards. For more openings, browse the collected jobs.</p>
      <button type="button" class="text-button" data-action="role-alternatives" data-keywords="${esc((p.roles||'').split(',')[0])}">Search these roles in Explore jobs</button>
    </div></div>
    ${careerIndex===undefined?'<p class="subtitle">Employers won’t receive your profile.</p>':researchPanel(careerIndex,p,Date.now(),true,postingButton,hissy.matchHeader)}`;
}
const profileFor = id => customer?.id === id ? customer : profiles.find(p => p.id === id);
const workspace=createWorkspaceStore(profileFor,()=>localStorage,navigator.locks,
  createWorkspaceDatabase(globalThis.indexedDB),{
    onCommit:id=>workspaceUpdates?.postMessage(id),
    onSessionOnly(id){
      if(current!==id)return;
      const warning=$('#task-storage-status'),note=$('.task-storage-note'),footer=$('#workspace-storage-status');
      if(warning){warning.className="notice amber";warning.hidden=false;warning.textContent=sessionWarning;}
      if(note)note.textContent='Session only: browser storage is unavailable. Export progress to keep a copy of your tasks.';
      if(footer)footer.textContent='changes kept for this session';
    }
  });
async function writeWorkspace(change,options){
  const id=current,version=uiVersion;
  const before=resumeVault?careerSnapshot(workspace.snapshot(id)):null;
  const changed=await workspace.write(id,change,options);
  if(changed&&current===id){cloud?.schedule();if(resumeVault&&(!equalCareer(before,careerSnapshot(workspace.snapshot(id)))||options?.restore))resumeVault.schedule();}
  if(current===id){state=workspace.snapshot(id);syncDeck();}
  return {changed, ownsView:current===id&&uiVersion===version};
}
const standardHome=()=>view==='home' && !!customer && !hissy.enabled();
const differs=(a,b)=>a!==b && JSON.stringify(a)!==JSON.stringify(b);
function refreshUpNext(leadsChanged){
  const widget=$('.fy-feature .task-widget');
  if(!widget)return;
  const active=document.activeElement;
  const focused=widget.contains(active);
  // Only rebuild the saved-job fallback and counters when the saved items also changed.
  if(leadsChanged){
    renderPage();
  }else{
    widget.outerHTML=taskWidget(state.tasks);
  }
  if(focused){
    const retained=active.dataset.action && $('.task-widget [data-action="'+CSS.escape(active.dataset.action)+'"]');
    const target=retained || $('.fy-feature .task-widget [data-task-toggle]') || $('.fy-default button');
    target?.focus({preventScroll:true});
  }
}
async function refreshSharedTasks(){
  const home=standardHome();
  if(!current||(!home && view!=='tasks')||workspace.isSessionOnly(current))return;
  if(modal.open||pendingTaskForms){deferredTaskRefresh=true;return;}
  deferredTaskRefresh=false;
  const id=current,version=uiVersion;
  await workspace.read(id);
  if(current!==id||uiVersion!==version||(home ? !standardHome() : view!=='tasks'))return;
  if(modal.open||pendingTaskForms){deferredTaskRefresh=true;return;}
  const latest=workspace.snapshot(id);
  if(home){
    const leadsChanged=differs(latest.leads,state.leads);
    if(!leadsChanged && !differs(latest.tasks,state.tasks))return;
    state={...latest,profile:customer};
    syncDeck();
    refreshUpNext(leadsChanged);
    return;
  }
  state=latest;syncDeck();
  if(state===renderedTaskState)return;
  const active=document.activeElement,main=$('#main'),data=active.dataset;
  const formName=active.closest('#taskForm')&&active.name;
  const search=active.matches('input,textarea')?[active.selectionStart,active.selectionEnd]:null;
  renderPage();
  if(active.isConnected)return;
  let target;
  if(formName)target=$('#taskForm').elements.namedItem(formName);
  if(!target&&active.id)target=document.getElementById(active.id);
  if(!target&&data.taskToggle)target=$('[data-task-toggle="'+CSS.escape(data.taskToggle)+'"]');
  if(!target&&data.action){
    target=[...main.querySelectorAll('[data-action]')].find(el=>el.dataset.action===data.action&&el.dataset.id===data.id&&el.dataset.filter===data.filter);
  }
  if(!target&&active.matches('#taskForm button'))target=$('#taskForm button[type="submit"]');
  target??=$('.task-filters .active');
  target?.focus({preventScroll:true});
  if(search?.[0]!=null&&target?.matches('input,textarea'))target.setSelectionRange(...search);
}
workspaceUpdates?.addEventListener('message',e=>{if(e.data===current)refreshSharedTasks();});
window.addEventListener('focus',refreshSharedTasks);
// Keep Priority contacts and the mind map in step when a contact changes in another tab.
workspaceUpdates?.addEventListener('message',e=>{if(e.data===current)refreshSharedContacts();});
window.addEventListener('focus',refreshSharedContacts);
window.addEventListener('storage',e=>{
  if(current&&(e.key===null||e.key===storageKey(current))&&!workspace.isSessionOnly(current))refreshSharedTasks();
});
modal.addEventListener('close',()=>{
  if(!modal.open&&deferredTaskRefresh)refreshSharedTasks();
});
function toast(t){$('#toast').textContent=storageNotice(t,!workspace.isSessionOnly(current));$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3500);}
const avatar=(p,cls='')=>`<span class="avatar ${esc(p.colour||'teal')} ${cls}">${esc(p.initials||p.name.split(' ').map(x=>x[0]).slice(0,2).join(''))}</span>`;
const brand=()=>`<div class="brand"><img src="logo.svg" alt=""><div>hydra<span>stack</span></div></div>`;
const pill=(text,cls='')=>`<span class="pill ${cls}">${esc(text)}</span>`;
const sourceLink=(url,label)=>safeUrl(url)?`<a class="source-link" href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`:'';
const sourceBtn=(url,label)=>`<a class="btn outline" href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('external')}</a>`;
const date=d=>d?new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'Unconfirmed';
function saveButton(id,type){const saved=!!state?.leads[id];return `<button class="bookmark ${saved?'saved':''}" data-action="save" data-id="${esc(id)}" data-type="${type}" aria-label="${saved?'Remove saved lead':'Save lead'}" aria-pressed="${saved}">${icon('bookmark')}</button>`;}
function skillTerrain(job,p,showRole=true){
  const tags=skillProfile(job,p),n=tags.filter(t=>t.matched).length;
  if(!tags.length)return '<p>No role tags to compare.</p>';
  return `<div class="map-title" ${showRole?'':'hidden'}><strong>${esc(job.company)}</strong><span>${esc(job.title)}</span></div>${plate(tags)}<div class="map-key" role="group" aria-label="Inspect a role tag">${tags.map((t,i)=>`<button type="button" class="${t.matched?'ridge':'flat'}" data-skill="${i}" data-caption="${esc(t.label)} · ${t.matched?'Listed in this profile':'Not listed in this profile'}" aria-pressed="false"><b aria-hidden="true">${t.matched?'∧':'—'}</b> ${esc(t.label)}</button>`).join('')}</div><p class="sample-caption">Select a tag to trace its contour.</p><p class="map-readout">${n} of ${tags.length} role tags match this profile. Raised = listed skill; flat = no match.</p>`;
}
function syncDeck(){
 syncOwnRecords();
 const deck=$('.motion-deck');if(!deck?.querySelectorAll)return;
 const groups=groupProgress(state.leads,record,''),figures=stations(state,groups);
 const data=[figures[0],figures[1],{brief:'Employers',detail:'Compare hiring signals and company briefs',figure:figures[5].figure},...figures.slice(2,5)];
 deck.querySelectorAll('.deck-stop').forEach((button,i)=>{
 const {brief,detail,figure}=data[i],signature=brief+detail+figure;if(button._figure===signature)return;const changed=button._figure!==undefined;button._figure=signature;
 button.querySelector('.station-shape').innerHTML=figure;button.querySelector('.station-value').textContent=brief;if(changed)illuminate(button.querySelector('.station-shape'));button.title=detail;button.setAttribute('aria-description',detail);});
}
for(const root of [app,modal]){
  root?.addEventListener?.('toggle',mountSkillGraph,true);
  for(const ev of ['focusin','pointerover','click'])root?.addEventListener?.(ev,e=>{const tag=e.target?.closest?.('button[data-skill]');if(tag)sampleSkill(tag);});
}
function landing(){
  removeGuide();
  clearCapital();
  hissyPages.reset();
  profileDraftBaseline=null;pendingProfileSwitch=null;clearTimeout(eventDayTimer);uiVersion++;current=null;state=null;
  const route=i=>{const p=profiles[i],j=rankJobs(jobs,p)[0];return `<div class="plate-id">FIG. 0${i+1} / ${esc(p.name)}</div>${skillTerrain(j,p)}`};
  app.innerHTML=`<div class="atlas-entry"><nav aria-label="Welcome"><a class="demo-home" href="/" aria-label="HydraStack home">${brand()}</a><a href="/account/">Sign in ↗</a><hs-theme></hs-theme></nav><main id="main" class="atlas-cover">
    <header><p class="folio">STELLA ZHANG &nbsp;/&nbsp; CAREER RESEARCH</p><h1>Hydra<i>Stack</i></h1><p class="standfirst">Trace a path from a skill you have to a role, a person and a next step.</p></header>
    <figure id="routePlate" aria-label="Skill overlap with the first suggested role">${route(0)}</figure>
    <section class="route-index" aria-labelledby="demoHeading"><div class="index-cap"><h2 id="demoHeading">Student editions</h2><span>${profiles.length} profiles</span></div>${profiles.map((p,i)=>`<button class="route-row" data-route="${i}" data-action="choose" data-id="${esc(p.id)}" aria-label="Explore as ${esc(p.name.split(' ')[0])}"><small>0${i+1}</small><strong>${esc(p.name)}</strong><span>${esc(p.focus)}</span><b aria-hidden="true">↗</b></button>`).join('')}</section>
    <aside class="index-note"><span class="folio">EDITION NOTE</span><p>Select a fictional student to explore their workspace. Demo progress stays in this browser.</p></aside></main><footer>HYDRA STACK <span>STELLA ZHANG TEAM</span></footer></div>`;
  const preview=e=>{const row=e.target.closest('[data-route]');if(!row)return;const fig=$('#routePlate');if(fig.dataset.route!==row.dataset.route){fig.dataset.route=row.dataset.route;const prev=fig.querySelector(".terrain");const next=document.createElement("template");next.innerHTML=route(Number(row.dataset.route));const nextSvg=next.content.querySelector(".terrain");const shape=prev ? [...prev.querySelectorAll("[data-band]")].map(el=>getComputedStyle(el).d) : [];fig.replaceChildren(next.content);reshape(shape,nextSvg);}};
  $('.route-index')?.addEventListener('pointerover',preview);$('.route-index')?.addEventListener('focusin',preview);
}
installBriefs(app,{
  isHissy:hissy.enabled,profile:()=>customer,
  icon,openModal
});
// Switch match presentation using the current results, without refreshing boards.
document.addEventListener('hs-appearance',()=>{
  if(customer&&view==='network'&&networkTab==='people'&&$('#contactResults'))renderPage();
  const panel=document.getElementById('live-careers');
  if(!panel||!customer)return;
  const opened=new Set([...panel.querySelectorAll('.research-card:has(.z-match[open])')].map(card=>card.dataset.matchId));
  panel.innerHTML=careerContent();
  for(const card of panel.querySelectorAll('.research-card')){
    if(opened.has(card.dataset.matchId))card.querySelector('.z-match').open=true;
  }
});
const hissyPages=hissy.workspace({
  icon,openModal,getState:()=>state,
  task(title,company,id){
    taskForRole(title,company,id);
    modal.querySelector('#leadTaskForm').dataset.origin='hissy';
  },
  search(keywords){
    jobTab=customer?'feed':'jobs';
    if(customer)feedSearch.params={keywords,company:'',scope:'',place:'',h1b:'',page_number:1};
    navigate('jobs',undefined,false,{homeSearch:keywords});
  }
});
const navs=[['home','home','Home'],['jobs','jobs','Jobs'],['radar','target','Hiring Radar'],['network','people','Network'],['tasks','check','Tasks'],['progress','progress','Progress']];
function accountMenu(p) {
  return `<details class="customer-menu"><summary aria-label="Account menu for ${esc(p.name)}">${avatar(p)}<span>${esc(p.name)}</span>${icon('chevron')}</summary><div>
    <a href="/account/?view=workspace">My workspace</a>${newsroomEnabled ? '<a href="/account/?view=newsroom">Newsroom</a>' : ''}<a href="/account/?view=settings">Account settings</a>
    <button type="button" data-action="account-logout">Sign out</button></div></details>`;
}
function shell(place){
  mountGuide(app,current);
  hissyPages.reset();
 if(capital.owner && capital.owner!==current)clearCapital();
 if(customer)state={...state,profile:customer};const p=state.profile;app.innerHTML=`<div class="shell"><header class="topbar atlas-mast">${brand()}<span class="mast-title">Career workspace</span>${hissy.navigation(view,icon,networkTab)}<div class="top-actions">${customer&&newsroomEnabled?'<a class="h-news" href="/account/?view=newsroom" aria-label="Newsroom">'+icon('book')+'</a>':''}<hs-theme></hs-theme>${customer ? accountMenu(p) : `<button class="mobile-profile icon-button" data-action="nav" data-view="profile" aria-label="My profile">${icon('user')}</button><a class="sj-signup" href="/account/?view=signup">Start my workspace</a><button class="icon-button" data-action="about" aria-label="About this demo">${icon('info')}</button><button class="profile-switch" data-action="switch" aria-label="Switch student profile">${avatar(p)}<span>${esc(p.name.split(' ')[0])}</span>${icon('chevron')}</button><span class="fruit-logos"><img class="strawberry-logo" src="strawberry.svg" alt="Strawberry logo" width="34" height="34"><img class="eggplant-logo" src="eggplant.svg" alt="Eggplant logo" width="34" height="34"></span>`}</div></header><nav class="motion-deck" aria-label="Main navigation" style="--station:${navs.findIndex(n=>n[0]===view)}"><div class="deck-axis" aria-hidden="true"><span></span></div>${navs.map(([id,,label],i)=>`<button class="deck-stop" data-action="nav" data-view="${id}" aria-label="${esc(label)}" ${view===id?'aria-current="page"':''}><span class="station-id" aria-hidden="true">0${i+1}</span><span class="station-shape"></span><span class="station-label">${({home:'Home',jobs:'Jobs',radar:'Hiring Radar',network:'Network',tasks:'Tasks',progress:'Progress'})[id]}</span><small class="station-value"></small></button>`).join('')}</nav><main id="main" class="main" data-section="${view}"></main></div>`;renderPage(place);}
function render(place){if(!current)return landing();shell(place);}
// ---- Career style questionnaire -------------------------------------------------
function styleState(){return normalizeStyle(state?.style);}
const firstUnanswered=answers=>styleQuestions.findIndex(question=>!answers[question.id]);
function styleShow(){
  if(!quiz||!state)return;
  if(quiz.step==='about'){
    openModal('About you',aboutForm(quiz.about||{name:state.profile.name,roles:state.profile.roles||'',otherIndustry:(state.profile.industries||'').slice(0,60)},{account:customer&&styleRemote?.email?{email:styleRemote.email}:null,demo:!customer}),'CAREER STYLE');
    $('#styleAboutForm input[name="name"]')?.focus();
  }else if(quiz.step==='results'){
    openModal('Your career style',resultsView(styleState(),state.profile,rankJobs(jobs,state.profile),eventPicksSection(eventPicks(allEvents(),state.profile,styleState(),localDay()))),'CAREER STYLE');
  }else{
    openModal('How do you like to work?',questionStep(quiz.step,quiz.answers),'CAREER STYLE');
    $('#styleQuestion')?.focus({preventScroll:true});
  }
}
function saveStyle(change){
  return writeWorkspace(next=>{
    const style=normalizeStyle(next.style)||{about:null,answers:{},completedAt:'',skippedAt:''};
    change(style);
    next.style=style;
  });
}
// A signed-in customer's answers are also kept with their account when the table is available.
function pushStyle(){
  const style=styleState();
  if(resumeVault){resumeVault.schedule();return;}
  if(!customer||!styleRemote?.save||!style)return;
  styleRemote.save({about:style.about,answers:style.answers,completed_at:style.completedAt||null})
    .catch(()=>{if(customer)toast('Saved on this device. Syncing to your account is unavailable right now.');});
}
async function adoptRemoteStyle(){
  const id=current,remote=styleRemote;
  let row=null;
  try{row=await remote?.read?.();}catch{/* The table may not exist yet. Answers stay on this device. */}
  if(current!==id||styleRemote!==remote)return;
  const local=styleState(),saved=row&&normalizeStyle({about:row.about,answers:row.answers,completedAt:row.completed_at});
  if(saved?.completedAt&&!local?.completedAt){
    await writeWorkspace(next=>{next.style=saved;});
    if(current===id&&view==='home')renderPage();
  }else if(local?.completedAt&&!saved?.completedAt)pushStyle();
  // The optional assessment remains available on Home.
}
function heading(title,sub,eyebrow='YOUR NEXT CHAPTER',extra=''){return `<header class="page-heading"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p class="subtitle">${sub}</p></div>${extra}</header>`;}
function footer(){
  if(customer&&view==='jobs'&&jobTab==='companies')return '';
  if(customer&&view==='progress'&&(cloud||resumeVault))return `<footer class="pg-sync">
    <button data-action="progress-sync" aria-expanded="false" aria-controls="progressSync">${icon('refresh')} Sync settings ${icon('chevron')}</button>
    <div id="progressSync"><div data-sync-panel>${cloud?.panel()||'Progress saved on this device'}</div>
      ${resumeVault?'<div data-career-vault-panel>'+resumeVault.panel()+'</div>':''}
    </div>
  </footer>`;
  if(customer)return `<footer class="footer"><span data-sync-panel>${cloud?.panel()||'Progress saved on this device'}</span>${resumeVault?'<span data-career-vault-panel>'+resumeVault.panel()+'</span>':''}</footer>`;return `<footer class="footer"><span><span class="count-dot"></span> Demo workspace · <span id="workspace-storage-status">${workspace.isSessionOnly(current) ? 'changes kept for this session' : 'saved on this device'}</span> · no outreach sent</span><button class="text-button" data-action="about">Sources & demo limitations ${icon('arrow')}</button></footer>`;}
function prepareCollectedJob(job) {
  if (!customer || view!=='jobs' || !['feed','live','saved'].includes(jobTab)) return;
  return openCoach('role',{profile:customer,job},openModal,modal);
}
function renderPage(place){const main=$('#main');if(!main)return;
  if(view==='tasks'&&!place&&renderedTaskState!==state&&refreshTaskRows()){syncDeck();return;}
  const mast=document.querySelector('.atlas-mast .mast-title');
  if(mast)mast.textContent=view==='jobs'?'Z2.0ai':'Career workspace';
  main.classList.toggle('z-scope',view==='jobs');
  syncDeck();if(view==='tasks')renderedTaskState=state;const draft=view==='tasks'&&$('#taskForm')?Object.fromEntries(new FormData($('#taskForm'))):null;main.innerHTML=goalPrompt(place?.intent,!!customer)+({home:home,radar:()=>marketPage('radar',place?.employer),jobs:jobsPage,network:networkPage,tasks:tasksPage,progress:progressPage,profile:profilePage}[view]||home)()+footer();
  if(view==='jobs'){
    for(const button of document.querySelectorAll('.h-nav #hs-jobs-links button')){
      const active=jobTab==='companies'?button.dataset.action==='atlas':button.dataset.view==='jobs';
      if(active)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
  }
  if(view==='network'){
    for(const button of document.querySelectorAll('.h-nav [data-view="network"]')){
      if(button.dataset.tab===(networkTab==='events'?'events':'people'))button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
  }
  if(customer && view==='network' && networkTab==='discover')void openDiscovery($('#discoverPeople'));
  if(view!=='progress'){stopColumns?.();stopColumns=undefined;}
  stopFeed?.();
  stopFeed=undefined;
  if(customer && view==='jobs' && jobTab==='feed'){
    const root=$('#job-feed');
    const stop=mountFeed(root,readFeed,feedSearch,prepareCollectedJob,postingButton,place?.postingId?()=>returnToPosting(place):undefined);
    const detach=enhanceExplore(root.querySelector('form'),feedSearch,hissy.enabled);
    stopFeed=()=>{detach();stop();};
  }else if(customer&&view==='jobs'&&['live','saved'].includes(jobTab)){
    stopFeed=installRoleReader(jobTab);
  }
  if(customer&&view==='jobs'&&jobTab==='saved'&&place?.openBrief){
    const mark=Array.from(main.querySelectorAll('[data-action="save-posting"]')).find(b=>b.dataset.id===place.openBrief);
    const panel=mark?.closest('li')?.querySelector('details[data-saved-role]');
    if(panel){panel.open=true;panel.querySelector('summary')?.focus();}
  }
  if(view==='profile')profileDraftBaseline=profileDraftSnapshot();if(view==='progress'){renderProgressBoard();renderMeetingPlans();}updateEventList();updatePriorityContacts();if(draft)for(const [name,value] of Object.entries(draft))$('#taskForm').elements.namedItem(name).value=value;}
// Job research and networking stay in the active workspace. No background matching runs.
let selectedCompany='';
function installRoleReader(tab){
  const root=$(tab==='live'?'#live-careers':'#job-feed');
  return root?installDetails(root,readFeed):undefined;
}
let importGeneration=0;
function clearCapital(){
  importGeneration++;
  capital={net:null,error:'',ui:{industry:'',company:'',demo:false}};
  lensUi={lens:'company',group:'',query:'',hiring:false,recent:false};
  lensCache={net:null,sig:'',out:null};
}
function linkedPeople(){
  // capitalNet appends manually entered contacts after the imported rows.
  // Use corrected titles and employers without copying imports into account state.
  if(!capital.owner||capital.owner!==current||capital.ui.demo||!capital.raw)return [];
  return detailedNet().people.slice(0,capital.raw.length).map(p=>({...p,imported:true}));
}
function journeyPeople(){
  return uniqueContacts([...myContacts(),...linkedPeople(),...directory]);
}
function marketPage(mode,employer,event){
  const heading=mode==='radar'?'<div class="sj-radar-head"><h1>Hiring Radar</h1></div>':'';
  return heading+market({state,customer,atlas,employer,event,directory:journeyPeople(),
    matches:liveRoles(),demoJobs:rankJobs(jobs,state.profile).slice(0,3)},mode);
}
function savedJobsPage(){
  const cards=Object.entries(state.leads).filter(([,v])=>v.type==='job')
    .sort((a,b)=>Date.parse(b[1].savedAt)-Date.parse(a[1].savedAt))
    .map(([id,v])=>{
      const row=record(id);
      if(!row)return '';
      if(v.posting)return savedListing(row,postingButton)||
        `<li>${esc(row.title)} · ${esc(row.company)} · This posting cannot be verified.</li>`;
      return `<li><button type="button" class="text-button" data-action="job" data-id="${esc(id)}">${esc(row.title)} · ${esc(row.company)}</button><small> Archived example</small></li>`;
    }).join('');
  return `<section id="job-feed" aria-label="Saved jobs"><h2>Saved jobs</h2>
    <p>Open a brief to check the current listing. Review notes and application status in <button class="text-button" data-action="nav" data-view="progress">Progress</button>.</p>
    ${cards?'<ul>'+cards+'</ul>':'<p>Save a job to come back to it here.</p><button type="button" class="btn" data-action="jobtab" data-tab="feed">Explore jobs</button>'}</section>`;
}
function taskForRole(title,company,id,action){
  const linked=id&&state.leads[id];
  const pending=!linked&&customer&&id?.startsWith('posting:')&&safeUrl(id.slice(8)).startsWith('https:');
  const next=(action||'Tailor résumé for '+title+' at '+company).slice(0,160);
  let form=leadTaskForm([title,company].filter(Boolean).join(' · '),next,linked?id:undefined);
  if(pending)form=form.replace('<div class="form-grid">','<label class="sj-save"><input type="checkbox" checked name="saveWithTask"> Save this job to Progress and link the task</label><div class="form-grid">');
  openModal('Add task',form,'MY TASKS');
  modal.querySelector('#leadTaskForm').dataset.origin='journey';
  if(pending)modal.querySelector('#leadTaskForm').dataset.pendingPosting=JSON.stringify({url:id.slice(8),title,company});
}
function browse({keywords='',company='',h1b='',scope='',place='',intent}={}){
  jobTab=customer?'feed':'jobs';
  if(customer)feedSearch.params={keywords:keywords.slice(0,100),company,h1b,scope,place,page_number:1};
  return navigate('jobs',undefined,false,{homeSearch:keywords||company,intent});
}
function employerBrief(company,intent){
  selectedCompany=company||'';
  if(selectedCompany)intelCompany=selectedCompany;
  jobTab='companies';
  return navigate('jobs',undefined,false,{intent});
}
document.addEventListener('company-brief',event=>{
  const actions=$('#sj-company-actions');
  if(!actions||!event.target.isConnected)return;
  if(!event.detail){actions.replaceChildren();return;}
  const {employer,question}=event.detail;
  selectedCompany=employer;
  const name=esc(employer),key='company:'+name;
  const saved=Boolean(state.leads['company:'+employer]);
  actions.innerHTML=`<div class="sj-actions">
    <button class="btn" type="button" data-action="radar-jobs" data-company="${name}">View jobs at ${name}</button>
    <button class="btn outline" type="button" data-action="radar-people" data-company="${name}">Find people here</button>
    ${event.target.hasAttribute('enhanced')?'':`<button class="btn outline" type="button" data-action="save" data-type="company" data-id="${key}" aria-pressed="${saved}">${saved?'Following':'Follow employer'}</button>`}
    ${question?'<button class="text-button" type="button" data-action="question-task" data-id="'+key+'" data-question="'+esc(question)+'" data-title="Interview question" data-company="'+name+'">Save question as a task</button>':''}</div>`;
});
function openPlanner(b=document.activeElement){
     const owner=customer;
     openTaskPlanner({
       openModal,modal,profile:owner,record,writeWorkspace,
       linkJobs:()=>!!owner && !hissy.enabled(),
       getState:()=>customer===owner&&current===owner.id?state:null,
       sessionOnly:()=>workspace.isSessionOnly(current),
       onChange(){
         if(view==='home'&&$('.task-widget'))$('.task-widget').outerHTML=taskWidget(state.tasks);
         if(view==='tasks')renderPage();
       }
     });
     // Rendering the To-do list after a write replaces the original opener.
     modal.addEventListener('close',()=>{
       if(!modal.open&&customer===owner&&view==='tasks'&&!b.isConnected)
         $('[data-tool="plan"]')?.focus({preventScroll:true});
     },{once:true});
}
function studentStart(intent){
  // Keep the chosen starting point in this visit only. Never turn it into
  // a profile field, saved lead or application without a separate action.
  switch(intent){
    case 'explore':
    case 'switch':
      if(customer)return openCoach('paths',{profile:customer,state,record,people,jobs,atlas,careerIndex},openModal,modal);
      return browse({intent});
    case 'practice':
      if(customer)return openPlanner();
      return taskForRole('Portfolio example','','','Build a project using '+(state.profile.skills[0]||'a skill from class')+' and describe the result.');
    case 'internship':return browse({keywords:customer?'intern':'',intent});
    case 'graduate':return browse({keywords:customer?'graduate':'',intent});
    case 'sponsorship':return customer?browse({h1b:'new',intent}):navigate('radar',undefined,false,{intent});
    case 'applications':{
      const last=Object.entries(state.leads).filter(([,lead])=>lead.type==='job')
        .sort(([,a],[,b])=>Number(!!b.application)-Number(!!a.application)||Date.parse(b.savedAt)-Date.parse(a.savedAt))[0];
      return navigate('progress',undefined,false,{intent,savedId:last?.[0]});
    }
    case 'interview':return employerBrief('',intent);
  }
}

function home(){
  const p=state.profile;
  const recent=Object.entries(state.leads)
    .filter(([,lead])=>isOpenJob(lead))
    .sort(([,a],[,b])=>Date.parse(b.savedAt)-Date.parse(a.savedAt))
    .map(([id])=>record(id)).find(Boolean);
  const welcome=hissy.welcome(p,customer,state.tasks.filter(t=>!t.completed).length);
  const today=localDay();
  const upcoming=upcomingEvents(allEvents(),today);
  const dossier=nextEventDossier(upcoming,today);
  return welcome+marketPage('home',undefined,dossier?.event)+forYou({
    profile:p, customer, recent, leads:state.leads, tasks:taskWidget(state.tasks),
    people:suggestPeople().slice(0,3), meetingCount:state.meetings.length,
    style:styleCard(styleState(),p), event:eventTeaser(dossier),
    archive:customer ? [] : rankJobs(jobs,p).slice(0,3),
    upcoming:upcoming.slice(0,3),
    icon, avatar
  });
}
function jobCard(j){return `<article class="card"><div class="card-top">${companyLogo(j.company)}${saveButton(j.id,'job')}</div><h3><button type="button" style="font:inherit;color:inherit;text-align:left;padding:0;background:none;border:0;cursor:pointer" data-action="job" data-id="${esc(j.id)}">${esc(j.title)}</button></h3><div class="company-line">${esc(j.company)} <span>·</span> ${icon('pin')}${esc(j.city)}</div>${historyBadge(j.company)}<div class="tags">${pill(j.fit||'Worth exploring','teal')}${pill(j.start==='August 2027'?'August 2027 start':j.employment,'muted')}</div><div class="match-reason">${icon('spark')}<span>${esc(j.reasons?.slice(0,2).join(' · ')||j.tags.slice(0,2).join(' + '))}</span></div>${archivedSkills(j,state.profile)}<div class="card-footer"><small>Snapshot · ${esc(date(j.lastChecked))}</small><button class="text-button" data-action="job" data-id="${j.id}">${view==='jobs'?'Job brief':dossierLabel(j.company)} ${icon('arrow')}</button></div></article>`;}
// Company packages: network first, then research, resumes and interview prep for one employer.
const companies=createCompanyPackages({document,modal,openModal,toast,saveTask,owner:()=>current,state:()=>state,today:localDay,write:writeWorkspace,clipboard:()=>navigator.clipboard,
  approveImport,
  resumeVaultPanel:()=>resumeVault?.panel()||'',
  syncResume:()=>resumeVault?.schedule(),
  known:()=>[state.contacts||[],linkedPeople()],
  open:()=>{jobTab='package';navigate('jobs');},
  refresh:()=>{if(view==='jobs'&&jobTab==='package')renderPage();},
  download:(bytes,name,type)=>{const url=URL.createObjectURL(new Blob([bytes],{type})),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),0);}});
function jobsPage(){const list=rankJobs(jobs,state.profile).filter(j=>(!query||`${j.title} ${j.company} ${j.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase()))&&(!region||j.region===region)&&(!savedOnly||state.leads[j.id]));
  const title=(['feed','jobs','live'].includes(jobTab)?hissy.jobHeading(jobTab):'')+(customer ? jobsNav(jobTab,{saved:true,company:selectedCompany})
    : heading('Role index','A role is a starting point. Understand the fit, the company and your next step.','JOBS & COMPANY INSIGHTS'));
  const tabs=
    [['jobs','Job opportunities'],['companies','Company insights <span class="new-label">Z2.0ai</span>']];
  const menu=customer?'':'<div class="tabs job-tabs">'+tabs.map(([key,label])=>
    `<button data-action="jobtab" data-tab="${key}" aria-pressed="${jobTab===key}" class="${jobTab===key?'active':''}">${label}</button>`).join('')+'</div>';
  if (jobTab==='saved'&&customer)return title+savedJobsPage();
  if (jobTab==='package') return title+menu+companies.page();
  if (jobTab==='feed' && customer) return title+menu+'<section id="job-feed" aria-label="Collected jobs"></section>';
  if (jobTab==='live' && customer) return title+menu+'<section id="live-careers" aria-live="polite">'+careerContent()+'</section>';
  if (jobTab==='companies') return title+menu+'<div id="regional-research">'+companyResearch()+'</div>';
  return title+menu+`<div class="filter-bar"><label class="search-wrap">${icon('search')}<input id="jobSearch" data-search="jobs" type="search" placeholder="Search roles, companies or skills" value="${esc(query)}" aria-label="Search jobs"></label><select id="region" aria-label="Filter by location"><option value="">All locations</option><option ${region==='Orange County'?'selected':''}>Orange County</option><option ${region==='Inland Empire'?'selected':''}>Inland Empire</option></select><button class="btn ${savedOnly?'':'outline'}" data-action="saved-filter">${icon('bookmark')} Saved only</button></div><div class="notice">${icon('info')}<span>These are dated research leads, not a live jobs feed. Current availability, eligibility and sponsorship need rechecking. Matching shows skill overlap, not a hiring probability.</span></div><div class="list-meta"><span>${list.length} opportunities · sorted for ${esc(state.profile.name.split(' ')[0])}</span><span>Sources checked Oct–Nov 2026</span></div><div class="grid-3">${list.length?list.map(jobCard).join(''):`<div class="empty result-none"><strong>No matching opportunities</strong>Try another keyword or location.<br><button class="btn outline small" data-action="clear">Clear filters</button></div>`}</div>`;}
function companyResearch(){
  if(!atlas)return `<div class="empty"><strong>${atlasError?'Company research could not load':'Loading the research snapshot…'}</strong>${atlasError?'<button class="btn outline" data-action="reload-atlas">Try again</button>':''}</div>`;
  if(customer)return '<div class="coach-actions">'+coachButton('companies')+'</div>';
  // The public demo has no signed-in directory. Keep its sample research separate.
  const regional=regionalAtlas(atlas);
  const names=Object.keys(regional.companies);
  if(!names.includes(intelCompany)&&names.length)intelCompany=names[0];
  return renderIntel(regional,{company:intelCompany,tab:intelTab,profile:state.profile,saved:!!state.leads['company:'+intelCompany]});
}
function liveRoles(){
  return customer&&careerIndex?recommend(careerIndex,customer).map(result=>result.job):[];
}
function networkTargets(){
  if(!customer||capital.ui.demo)return rankJobs(jobs,state.profile);
  return [...savedRoles(state.leads,record),...liveRoles()];
}
function suggestPeople(){
  if(customer)return prioritise(directory.filter(p=>!p.v45?.executive),customer,savedRoles(state.leads,record),liveRoles());
  const companies=rankJobs(jobs,state.profile).slice(0,4).map(j=>j.company);return [...people].sort((a,b)=>Number(companies.includes(b.company))-Number(companies.includes(a.company)));}
function networkEvidence(){
  const saved=savedRoles(state.leads,record), live=liveRoles();
  const targets=[...new Map([...saved,...live].map(j=>[JSON.stringify([j.company,j.title]),j])).values()];
  const line=activeSearch?'Checking live matches…':live.length?live.length+' live matches used.':
    careerIndex===null?'Live search unavailable.':'Refresh matches to include current openings.';
  return `<div class="notice"><span><strong>Based on your profile and ${saved.length} saved jobs</strong><br>${esc(line)} ${esc(directoryStatus)}
    Public sources show professional affiliations. Confirm roles before reaching out. Hiring authority is unverified.</span>
    <button type="button" class="btn outline" data-action="refresh-careers" ${activeSearch?'disabled':''}>Refresh matches</button></div>
    ${targets.length?`<details class="panel"><summary>Find people for ${targets.length} saved or matched roles</summary>
    <p>Choose a role to find people at that company. Only submitting a search uses your search allowance.</p>
    ${targets.map(j=>`<div class="section-heading"><span><strong>${esc(j.company)}</strong> · ${esc(j.title)}</span>${networkButton(j)}</div>`).join('')}</details>`:''}`;
}
function networkPage(){
 const events=networkTab==='events';
 return (events?heading('Events','Find workshops, meetups and opportunities to connect.'):heading('Network directory','Build relationships with purpose, from the first hello to the next meeting.','PERSONALISED NETWORKING',`<button class="btn outline" data-action="meeting">${icon('plus')} Plan a meeting</button>`))+`<div class="tabs network-tabs">${[['people','Priority contacts'],...(customer?[['discover','Discover people']]:[]),['events','Events'],['mentors','Mentorship'],['capital','Social Capital']].map(([t,l])=>`<button data-action="networktab" aria-pressed="${networkTab===t}" data-tab="${t}" class="${networkTab===t?'active':''}">${l}</button>`).join('')}</div> ${networkTab==='people'?priorityContacts():networkTab==='discover'&&customer?'<section class="nd" id="discoverPeople" aria-label="Discover people">Loading contacts…</section>':networkTab==='events'?eventList():networkTab==='capital'?renderCapital({...capital,net:detailedNet(),lens:lensUi,rankedJobs:networkTargets()}):mentorList()}`;}
// The imported network with any company or job title the student added laid over it.
function detailedNet(){
  const net=capital.net;
  if(!net)return null;
  const details=normalizeDetails(state?.connectionDetails),sig=JSON.stringify(details);
  if(lensCache.net!==net||lensCache.sig!==sig)lensCache={net,sig,out:Object.keys(details).length?buildNetwork(applyDetails(net.people,details),net.now):net};
  return lensCache.out;
}
// Redraws only the network maps, so the rest of Social Capital keeps its place.
function refreshLenses(focus){
  const section=$('#networkLenses'),net=detailedNet();
  if(!section||!net){renderPage();return;}
  section.outerHTML=lensSection(net,lensUi,networkTargets());
  if(focus)$(focus)?.focus({preventScroll:true});
}
function directoryContactLinks(person){
  const {url,label}=person.linkedin;
  const style=url.startsWith('https://www.linkedin.com/in/')?'linkedin-button':'outline';
  return `<div class="contact-links">
    <a class="btn ${style}" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)} for ${esc(person.name)}">${esc(label)} ${icon('arrow')}</a>
    ${sourceLink(person.sourceUrl,person.source)}
    ${person.education?sourceLink(person.education.url,'Education source'):''}
  </div>`;
}
function contactCard(person){
  const url = safeUrl(person.sourceUrl);
  const linkedin = url.startsWith('https://www.linkedin.com/in/')
    ? `<a class="btn linkedin-button" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="View ${esc(person.name)} on LinkedIn">LinkedIn ${icon('arrow')}</a>`
    : '';
  if(person.own)return `<article class="card contact-card own-contact" data-contact="${esc(person.id)}">
    <div class="card-top"><div class="contact-identity">${avatar(person)}${networkLogo(person.company)}</div>${saveButton(person.id,'person')}</div>
    <h3 class="contact-name">${esc(person.name)}</h3>
    <p class="role contact-role">${esc(person.title)}<br><strong>${esc(person.company)}</strong></p>
    ${person.city?`<div class="company-line">${icon('pin')} ${esc(person.city)}</div>`:''}
    ${person.rank?rankLine(person,esc):''}<div class="tags">${pill('Your contact')}${pill(person.met,'muted')}</div>
    ${person.priority?.cue?'<div class="match-reason">'+icon('people')+'<span>'+esc(person.priority.cue.reason)+'</span></div>':''}
    ${person.notes?`<p class="facts own-contact-notes">${esc(person.notes)}</p>`:''}
    <div class="contact-links">${linkedin}</div>
    <div class="card-footer"><small>Added by you · ${date(person.lastChecked)}</small><button class="text-button" data-action="person" data-id="${esc(person.id)}">Open contact ${icon('arrow')}</button></div>
  </article>`;
  return `<article class="card contact-card">
    <div class="card-top"><div class="contact-identity">${avatar(person)}${networkLogo(person.company)}</div>${saveButton(person.id,'person')}</div>
    <h3 class="contact-name">${esc(person.name)}</h3>
    <p class="role contact-role">${esc(person.title)}<br><strong>${esc(person.company)}</strong></p>
    ${person.city?`<div class="company-line">${icon('pin')} ${esc(person.city)}</div>`:''}
    ${person.rank?rankLine(person,esc):''}<div class="tags">${pill(person.focus,'muted')}</div>
    <div class="match-reason">${icon('people')}<span>${person.priority ? (person.priority.points?'<strong>Why this person</strong><br>'+person.priority.reasons.map(esc).join('<br>'):'Directory contact · No direct match yet') : esc(person.relationship)+' · Hiring link unconfirmed'}</span></div>
    ${person.directory?directoryContactLinks(person):`<div class="contact-links">${linkedin}</div>`}
    <div class="card-footer"><small>${person.selfReported?'Self-reported · checked':person.priority?.stale?'Recheck role':'Source checked'} · ${date(person.lastChecked)}</small><button class="text-button" data-action="person" data-id="${esc(person.id)}">Plan a conversation ${icon('arrow')}</button></div>
  </article>`;
}
// Keep unconfirmed online leads searchable without treating them as warm connections.
function myContacts(){return normalizeContacts(state?.contacts);}
function contactList(){
  return rankLeads(prioritise([...myContacts(),...(customer?directory:people)],customer||state.profile,savedRoles(state.leads,record),liveRoles()));
}
function leadIndustries(visible){return industryPanel(visible,esc,contactsSavedOnly||Boolean(query.trim()||networkTopic));}
function findPerson(id){return directory.find(person=>person.id===id)||myContacts().find(person=>person.id===id);}
// Saved leads look records up by id, so the student's contacts are kept in that index too.
function syncOwnRecords(){
  const mine=state?myContacts():[];
  for(const key of [...recordsById.keys()])if(key.startsWith('my-contact-')&&!mine.some(person=>person.id===key))recordsById.delete(key);
  for(const person of mine)recordsById.set(person.id,person);
}
// Social Capital counts added contacts alongside the imported or sample connections.
function capitalNet(raw){return buildNetwork(addContactRows(raw,connectionRows(state?.contacts)));}
function contactsChanged(id){
  if(capital.raw)capital={...capital,net:capitalNet(capital.raw)};
  syncOwnRecords();
  freshContact=id||null;
  // Open the industry of a contact that was just saved, so it is visible on the map.
  if(id&&findPerson(id))mapOpened.add(industryOf(findPerson(id)));
  renderPage();
  if(!id||view!=='network'||networkTab!=='people')return;
  const node=$(`#contactMap .netmap-person[data-id="${CSS.escape(id)}"]`),card=$(`#contactResults [data-contact="${CSS.escape(id)}"]`);
  const target=contactView==='map'?node:card;
  freshContact=null;
  target?.classList.add('is-fresh');
  target?.scrollIntoView({block:'nearest',behavior:'smooth'});
  if(contactView!=='map')card?.querySelector('[data-action="person"]')?.focus({preventScroll:true});
}
// Another tab or window added, edited or removed a contact: redraw this one to match.
async function refreshSharedContacts(){
  if(!current||view!=='network'||networkTab!=='people'||modal.open||workspace.isSessionOnly(current))return;
  const id=current,version=uiVersion;
  await workspace.read(id);
  if(current!==id||uiVersion!==version||view!=='network'||networkTab!=='people'||modal.open)return;
  const latest=workspace.snapshot(id);
  if(JSON.stringify(normalizeContacts(latest.contacts))===contactSignature)return;
  state=latest;
  contactsChanged(null);
}
function priorityContacts(){
  contactSignature=JSON.stringify(myContacts());
  const compact=customer&&hissy.enabled();
  const list=contactList();
  const industries=leadIndustries(filterContacts(list,state.leads,query,contactsSavedOnly,networkTopic).visible);
  if(!compact&&contactView==='city')contactView='map';
  const layouts=`<div class="netmap-switch" role="group" aria-label="Contact layout">${[['cards','Cards'],...(compact?[['city','3D City']]:[]),['map','Mind map']].map(([v,l])=>`<button type="button" data-action="contact-view" data-view="${v}" aria-pressed="${contactView===v}" class="${contactView===v?'active':''}">${l}</button>`).join('')}</div>`;
  return `${customer&&!compact?'<div class="coach-actions">'+coachButton('contacts')+'</div>':''}<div class="filter-bar">
    <label class="search-wrap">${icon('search')}<input data-search="people" type="search" value="${esc(query)}" placeholder="${compact?'Name, job title, field or company':'Search people, companies or locations'}" aria-label="Search people"></label>
    <button type="button" id="contactSavedOnly" class="btn outline" data-action="contact-saved-only" aria-pressed="false" aria-controls="contactResults" aria-describedby="contactResultStatus">${icon('bookmark')} Saved only <span aria-hidden="true"></span></button>
    <button type="button" class="btn" data-action="contact-add">${icon('plus')} Add a contact</button>
  </div>
  ${topicPicker(list,networkTopic)}
  ${compact?contactTools(coachButton('contacts'),networkEvidence(),industries,icon,layouts):layouts+industries}
  ${compact?'':customer?networkEvidence():`<div class="notice">${icon('people')}<span>Public recruiter profiles from BDashh’s 28 October 2026 snapshot. Current roles need rechecking. No confirmed vacancy ownership, mentorship availability or referral offers are implied.</span></div>`}
  <p id="contactResultStatus" class="${compact?'hs-contact-count':'visually-hidden'}" role="status"></p>
  ${contactView!=='cards'?networkMap():''}
  <div class="grid-3 people-grid" id="contactResults"${contactView!=='cards'?' hidden':''}>
    ${compact?'':list.map(contactCard).join('')}
    <div class="empty result-none" id="contactEmpty" hidden></div>
  </div>
  ${compact?'<button type="button" id="moreContacts" class="btn outline" data-action="more-contacts" aria-controls="contactResults" hidden>Show more contacts</button>':''}`;
}

function networkMap(){
  const list=contactList();
  const {visible}=filterContacts(list,state.leads,query,contactsSavedOnly,networkTopic);
  if(contactView==='city')return networkCity(visible);
  const matches=new Set(visible.map(person=>person.id)),filter=`${networkTopic}|${contactsSavedOnly}|${query.trim()}`;
  // Every fresh start of the map (opening it, Replay / Reset) shows the industries only.
  if(!$('#contactMap'))mapOpened.clear();
  if(!$('#contactMap')||filter!==mapFilter)mapClosed.clear();
  mapFilter=filter;
  const collapsed=foldedIndustries(list,{opened:mapOpened,closed:mapClosed,matches:contactsSavedOnly||networkTopic||query.trim()?matches:null});
  return renderNetworkMap({people:list,profile:state.profile,leads:state.leads,expandedId:mapExpanded,collapsed,
    visibleIds:matches,helpers:{esc,safeUrl,avatar,companyLogo:networkLogo,saveButton,icon}});
}
// Redraws only the mind map and puts focus back on the control that had it.
function refreshNetworkMap(){
  const map=$('#contactMap');
  if(!map)return;
  if(contactView==='city'||map.matches('hs-network-city,.notice')){
    map.outerHTML=networkMap();
    return;
  }
  // A map that was just inserted already reflects the current filters; redrawing it now
  // would cancel its startup sequence before it begins.
  if(map.querySelector('[data-intro="pending"]'))return;
  const active=document.activeElement;
  const key=active?.closest?.('#contactMap')&&active.dataset?{action:active.dataset.action,id:active.dataset.id,industry:active.dataset.industry}:null;
  map.outerHTML=networkMap();
  if(key){
    const selector=key.industry?`#contactMap [data-action="map-branch"][data-industry="${CSS.escape(key.industry)}"]`
      :`#contactMap [data-action="${CSS.escape(key.action||'')}"][data-id="${CSS.escape(key.id||'')}"]`;
    ($(selector)||$(`#contactMap .netmap-person[data-id="${CSS.escape(key.id||'')}"]`))?.focus({preventScroll:true});
  }
}
function updatePriorityContacts(expand=false){
  const grid = $('#contactResults');
  if (!grid) return;
  const {savedCount, visible} = filterContacts(contactList(), state.leads, query, contactsSavedOnly, networkTopic);
  const more=$('#moreContacts');
  if(more){
    const key=JSON.stringify([query,contactsSavedOnly,networkTopic]);
    let limit=grid.dataset.filter===key?Number(grid.dataset.limit):contactBatch;
    if(expand)limit+=contactBatch;
    const fresh=freshContact?visible.findIndex(person=>person.id===freshContact):-1;
    if(fresh>=limit)limit=contactBatch*Math.ceil((fresh+1)/contactBatch);
    grid.dataset.filter=key;
    grid.dataset.limit=String(limit);
    showContactBatch(grid,visible,contactCard,limit,contactView!=='cards',more,$('#contactResultStatus'));
  }
  const visibleIds = new Set(visible.map(person => person.id));
  const toggle = $('#contactSavedOnly');
  toggle.classList.toggle('outline', !contactsSavedOnly);
  toggle.setAttribute('aria-pressed', String(contactsSavedOnly));
  toggle.querySelector('span').textContent = `(${savedCount})`;
  const focused = document.activeElement;
  for (const card of grid.querySelectorAll('.contact-card')){
    const bookmark = card.querySelector('.bookmark');
    const id = bookmark.dataset.id;
    const saved = Boolean(state.leads[id]);
    bookmark.classList.toggle('saved', saved);
    bookmark.setAttribute('aria-pressed', String(saved));
    bookmark.setAttribute('aria-label', saved ? 'Remove saved lead' : 'Save lead');
    card.hidden = !visibleIds.has(id);
    if (card.hidden && card.contains(focused)) toggle.focus();
  }
  $('#leadIndustries').outerHTML = leadIndustries(visible);
  refreshNetworkMap();
  const empty = $('#contactEmpty');
  empty.hidden = visible.length > 0;
  if (!empty.hidden){
    if (networkTopic) empty.textContent = 'No contacts match all these filters. Choose All contacts or clear your other filters.';
    else if (!contactsSavedOnly) empty.textContent = 'No people match this search. Try another name, company or location.';
    else if (!savedCount) empty.textContent = 'No saved contacts yet. Turn off Saved only to find contacts to save.';
    else empty.textContent = 'No saved contacts match this search. Try another search or turn off Saved only.';
  }
  if(more)return;
  const status = $('#contactResultStatus');
  const message = `${visible.length} ${visible.length === 1 ? 'contact' : 'contacts'} shown. ${savedCount} saved.`;
  if (status.textContent !== message) status.textContent = message;
}
const eventFilters = [['all', 'All'], ['upcoming', 'Upcoming'], ['past', 'Past']];
// Events the student added, the researched snapshot, then the earlier demo snapshot.
const myEvents = () => normalizeCustomEvents(state?.customEvents);
const allEvents = () => [...myEvents(), ...researchedEvents, ...events];
const findEvent = id => allEvents().find(event => event.id === id);
// Upcoming events first in date order, then past events with the most recent first.
function sortedEvents() {
  const today = localDay();
  return allEvents().sort((a, b) => (a.date < today) - (b.date < today) || (a.date < today ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
}
function openDossier(id) {
  if (!state || !findEvent(id)) return;
  dossierId = id;
  networkTab = 'events';
  if (modal.open) modal.close();
  if (view !== 'network') { navigate('network').then(() => $('#dossierTitle')?.focus({preventScroll:true})); return; }
  renderPage();
  recordRoute();
  window.scrollTo({top:0,behavior:'instant'});
  $('#dossierTitle')?.focus({preventScroll:true});
}
// The upcoming event that best matches the profile, for the home page.
function nextEventDossier(upcoming, today) {
  return upcoming
    .map(event => buildDossier(event, state.profile, {today}))
    .filter(dossier => dossier.relevance.score >= 30)
    .sort((a, b) => b.relevance.score - a.relevance.score || a.event.date.localeCompare(b.event.date))[0];
}
const eventMonth = new Intl.DateTimeFormat('en-GB', {month:'short', timeZone:'UTC'});

function eventCard(event) {
  return `<article class="card event-card" data-event-date="${esc(event.date)}">
    <div class="card-top">
      <div class="event-date"><small>${eventMonth.format(new Date(event.date)).toUpperCase()}</small><strong>${event.date.slice(-2)}</strong></div>
      ${saveButton(event.id,'event')}
    </div>
    <h3>${esc(event.title)}</h3>
    <div class="company-line">${icon('pin')}${esc([event.city,event.time].filter(Boolean).join(' · '))}</div>
    <p>${esc(event.description)}</p><div class="tags">${event.tags.map(t=>pill(t)).join('')}</div>
    <p class="facts">${esc(event.price)}</p>
    <div class="card-footer"><small data-event-status></small>
      <button class="text-button" data-action="event" data-id="${esc(event.id)}">Event details ${icon('arrow')}</button>
    </div>
    <button type="button" class="btn outline small dossier-open" data-action="event-dossier" data-id="${esc(event.id)}">Open dossier</button>
  </article>`;
}

function eventList() {
  const open = dossierId && findEvent(dossierId);
  if (open) return renderDossier(buildDossier(open, state.profile, {today: localDay()}), {saved: Boolean(state.leads[open.id]), met: metAt(state.contacts, open.id)});
  dossierId = null;
  return `<div class="notice">${icon('calendar')}<span>Events researched on ${date(eventSnapshotDate)}, plus examples from the 10 November 2026 snapshot. Times are Pacific. Check dates, registration and eligibility on the organiser’s page before making plans.</span></div>
    ${dossierStart()}
    <div class="tabs event-filters" id="eventFilters" role="group" aria-label="Event status">
      ${eventFilters.map(([value,label])=>`<button type="button" data-action="event-filter" data-filter="${value}" aria-pressed="false" aria-controls="eventResults">${label} <span></span></button>`).join('')}
    </div>
    <p class="visually-hidden" id="eventCount" role="status"></p>
    <div class="grid-3" id="eventResults">
      ${sortedEvents().map(eventCard).join('')}
      <div class="empty result-none" id="noEvents" hidden>
        <p></p><button class="text-button" data-action="event-filter" data-filter="all">Show all events</button>
      </div>
      <article class="card"><div class="card-top"><span class="stat-icon">${icon('people')}</span>${pill('MAKE IT COUNT','muted')}</div><h3>Go with a conversation in mind.</h3><p class="facts">Choose one question and two people you’d like to learn from. Follow up with a specific detail from your conversation.</p><ul class="checklist"><li>${icon('check')} Check eligibility and registration</li><li>${icon('check')} Prepare a 20-second introduction</li><li>${icon('check')} Record a next step after meeting</li></ul></article>
    </div>`;
}

function updateEventList() {
  clearTimeout(eventDayTimer);
  const filters = $('#eventFilters');
  if (!filters) return;
  const now = new Date();
  const today = localDay(now);
  const counts = {all:0, upcoming:0, past:0};
  const focused = document.activeElement;
  let restoreFocus = false;
  for (const card of document.querySelectorAll('[data-event-date]')) {
    const status = eventStatus(card.dataset.eventDate, today);
    counts.all++;
    counts[status]++;
    card.querySelector('[data-event-status]').textContent = status === 'past'
      ? 'Past event · reference only' : 'Availability needs recheck';
    card.hidden = eventFilter !== 'all' && eventFilter !== status;
    if (card.hidden && card.contains(focused)) restoreFocus = true;
  }
  for (const button of filters.querySelectorAll('button')) {
    const filter = button.dataset.filter;
    button.classList.toggle('active', filter === eventFilter);
    button.setAttribute('aria-pressed', String(filter === eventFilter));
    button.querySelector('span').textContent = counts[filter];
  }
  const count = counts[eventFilter];
  const filterLabel = eventFilters.find(([value])=>value === eventFilter)[1];
  const announcement = `${filterLabel}: ${count} ${count === 1 ? 'event' : 'events'}.`;
  const status = $('#eventCount');
  if (status.textContent !== announcement) status.textContent = announcement;
  const empty = $('#noEvents');
  empty.hidden = count > 0;
  empty.querySelector('p').textContent = eventFilter === 'all' ? 'No events in this snapshot.' :
    `No ${eventFilter} events in this snapshot. Show all events to browse the full list.`;
  empty.querySelector('button').hidden = eventFilter === 'all';
  if (restoreFocus || (empty.hidden && empty.contains(focused))) filters.querySelector('.active').focus();
  // Reclassify an open board at the next local midnight, including DST changes.
  eventDayTimer = setTimeout(updateEventList, nextLocalMidnight(now) - now);
}
function mentorList(){return `<div class="notice">${icon('book')}<span>Mentorship starts with permission and a focused question. These are preparation tools, not a directory of available mentors.</span></div><div class="below"><div class="panel"><h2>Build a mentorship plan</h2>${[['Choose your learning goal',`Focus on one area, such as ${state.profile.skills.slice(0,2).join(' or ')}.`],['Find relevant experience','Look for someone whose career path helps answer your question. Verify their current role.'],['Ask for a small first conversation','Offer a specific topic and a short, flexible meeting. Do not assume ongoing availability.'],['Agree a next step together','Record what you learned and follow through on any agreed action.']].map(([h,p],i)=>`<div class="mini-step"><b>${i+1}</b><div><strong>${esc(h)}</strong><p>${esc(p)}</p></div></div>`).join('')}<div class="form-actions"><button class="btn" data-action="meeting">Create a conversation plan ${icon('arrow')}</button></div></div><div class="panel"><p class="eyebrow">YOUR STARTING QUESTION</p><h3>“What would you focus on learning first if you were entering this field today?”</h3><p class="facts">Connect your question to a verified part of their work. Keep the first request small and make it easy to decline.</p><button class="text-button" data-action="networktab" data-tab="people">Explore potential connections ${icon('arrow')}</button><div class="notice">${icon('info')} Recruiters can offer hiring context. That does not mean they are offering mentorship.</div></div></div>`;}
const recordsById = new Map([...jobs, ...people, ...events, ...researchedEvents].map(item => [item.id, item]));
function record(id){
 if(id.startsWith('posting:')&&state.leads[id]?.posting)return {...state.leads[id].posting,id,type:'job'};
 if(id.startsWith('company:'))return {id,type:'company',title:id.slice(8),company:'Hydra Intel · Company insight'};return recordsById.get(id)||(id.startsWith('my-event-')?myEvents().find(event=>event.id===id):undefined);}
let taskContext;
// Track the exact sources shown by this form. A cross-tab write can replace
// both the task list and the saved items during a completion.
function refreshTaskRows(search=false){
  const todo=$('#todo'), previous=taskContext;
  if(!todo||!renderedTaskState||!previous||previous.day!==localDay()||previous.filter!==taskFilter||
     previous.session!==workspace.isSessionOnly(current)||previous.owner!==current)return false;
  const sources=savedTaskSources(Object.keys(state.leads),record);
  if(sources.size!==previous.sources.size||[...sources].some(([id,label])=>previous.sources.get(id)!==label))return false;
  const args=[state.tasks,taskFilter,query,sources,previous.day];
  if(!narrowTodo(todo,renderedTaskState.tasks,...args)){
    if(!search||renderedTaskState!==state)return false;
    todo.querySelectorAll('.td-group,.td-empty').forEach(node=>node.remove());
    todo.querySelector('span.td-sr[role=status]').outerHTML=taskResults(...args);
  }
  renderedTaskState=state;
  return true;
}
function tasksPage(){
  ensureTodoStyles();
  const sources=savedTaskSources(Object.keys(state.leads),record);
  const day=localDay(),session=workspace.isSessionOnly(current);
  taskContext={sources,day,session,filter:taskFilter,owner:current};
  return taskPage(state.tasks,taskFilter,query,!session,day,{
    customer:!!customer,sources,
    expanded:!!$('#taskForm .td-details[open]')
  });
}
function progressCard({ id, item, lead }) {
  const title = item.name || item.title;
  const detailId = item.type === 'company' ? id.slice(8) : id;
  return {id,item,lead,title,detailId,expanded:openLeads.has(id),selected:selectedLead===id};
}
let progressFilters=initialFilters(), selectedLead='', openLeads=new Set();
function openConnectedRole(id,pane){
  const role=connectedRole(id,{...state,record,jobs:careerIndex?.jobs,feed:feedSearch});
  if(!role){toast('This job is no longer available in your progress.');return;}
  const {job}=role;
  const details=(title,body,label)=>{
    openModal(title,`<button type="button" class="cr-back" data-action="connected-role" data-id="${esc(id)}" data-pane="overview">← Back to role</button>${body}`,label);
    modal.querySelector('.cr-back').focus({preventScroll:true});
  };
  if(pane==='practice'||pane==='fit'){
    return openCoach('role',{profile:customer,job,pane,notes:role.lead.notes},details,modal);
  }
  if(pane==='offer')return details('Review offer',offerReview(job),job.company);
  if(pane==='similar')return details('Find similar roles',similarRoles(role,state.leads,record,icon),job.company);
  if(pane==='people'){
    showNetwork(modal,details,{role:job.title,employer:job.company,url:job.url,location:job.location},state.profile,journeyPeople(),null,false,true);
    return;
  }
  if(pane==='company'){
    const regional=atlas&&regionalAtlas(atlas);
    const source=regional&&Object.hasOwn(regional.companies,job.company)?regional:atlas;
    const evidence=source&&Object.hasOwn(source.companies,job.company)
      ?evidenceFor(source,job.company).map(renderEvidence).join(''):'';
    details(job.company,roleCompany(role,evidence,icon),'Company research');
    return;
  }
  openModal(job.title,roleOverview(role,icon),job.company);
  if(pane==='overview')modal.querySelector('[data-action="close"]').focus({preventScroll:true});
}
const renderedProgress=new WeakMap();
function cardTasks(id){
  return followUpCounts(state.tasks.filter(task=>task.sourceLeadId===id)).get(id);
}
function refreshConnectedRole(source,taskOnly=false){
  const card=taskOnly&&savedCard(source);
  const note=card&&card.querySelector(':scope > .pg-notes');
  const lead=state.leads[source];
  if(note&&lead){
    const tasks=cardTasks(source);
    note.outerHTML=progressNote(lead,tasks,true);
    const history=card.querySelector('.pg-history');
    if(history)history.innerHTML=progressHistory(lead,tasks);
    renderedProgress.set($('#progressBoard'),state);
    if(modal.open)openConnectedRole(source);
    return;
  }
  renderProgressBoard(source);
  const focusTitle=()=>savedCard(source)?.querySelector('.cr-open')?.focus({preventScroll:true});
  if(!modal.open){focusTitle();return;}
  modal.addEventListener('close',()=>{
    if(!modal.open && view==='progress' && document.activeElement===document.body)focusTitle();
  },{once:true});
  openConnectedRole(source);
}
function progressPage(){
  return `<div id="myProgress">${progressHeader(customer,icon,progressFilters,query)}
    ${meetingPlans()}</div>`;
}
let stopColumns;
function renderProgressBoard(keepId){
  stopColumns?.();
  const board=$('#progressBoard');
  const groups=filterBoard(groupProgress(state.leads,record,query),progressFilters,selectedLead);
  const previous=progressSource.get(board);
  const {kind,status,stage,layout}=progressFilters;
  // Opening or closing the filter panel doesn't change the result set.
  const key=JSON.stringify([kind,status,stage,layout,selectedLead]);
  progressSource.set(board,{state,directory,key,query});
  const filtering=Boolean(query.trim()||kind||status||stage);
  const count=[...groups.values()].reduce((n,items)=>n+items.length,0);
  const stats=$('#progressStats');
  if(stats && customer){
    stats.hidden=filtering;
    stats.innerHTML=filtering?'':progressSummary();
  }
  $('#progressCount').textContent=`${count} ${count===1?'item':'items'}${filtering?' found':' saved'}`;
  $('#clearProgress').hidden=!filtering;

  if(count && previous?.state===state && previous.directory===directory && previous.key===key &&
     previous.query!==query && narrowBoard(board,groups))return;
  board.className=stage?'pg-list':'pg-'+layout;
  const pages=new Map();
  const keep=id=>id===keepId||openLeads.has(id);
  board.innerHTML=boardContent(groups,{customer,icon,progressCard,filtering,tasks:state.tasks,keep,
    pages:typeof IntersectionObserver==='function'?pages:null});
  renderedProgress.set(board,state);
  stopColumns=watchColumns(board,pages);
  const button=$('[data-action="progress-filters"] span');
  const filters=[kind,status,stage].filter(Boolean).length;
  if(button)button.textContent=filters?`Filters (${filters})`:'Filters';
  document.querySelectorAll?.('[data-progress-filter]').forEach(el=>{el.value=progressFilters[el.dataset.progressFilter];});
  document.querySelectorAll?.('[data-action="progress-layout"]').forEach(el=>{
    el.setAttribute('aria-pressed',String(el.dataset.layout===(stage?'list':layout)));
  });
}
function savedCard(id){
  return $(`#progressBoard [data-saved-id="${CSS.escape(id)}"]`);
}
// Search never changes ordering or card content within a mounted board.
// Retain the matching cards and their controls when the result only shrinks.
const progressSource=new WeakMap();
function narrowBoard(board,groups){
  const columns=board.querySelectorAll('[data-board-stage]');
  if(columns.length!==groups.size)return false;
  const remove=[];
  for(const column of columns){
    const matches=groups.get(column.dataset.boardStage);
    if(!matches)return false;
    const cards=column.querySelectorAll('[data-saved-id]');
    // Let the regular renderer handle partially loaded columns.
    if(cards.length!==Number(column.querySelector('h2 span').textContent))return false;
    let i=0;
    for(const card of cards){
      if(card.dataset.savedId===matches[i]?.id)i++;
      else remove.push(card);
    }
    if(i!==matches.length)return false;
  }
  for(const card of remove)card.remove();
  for(const column of columns){
    const n=groups.get(column.dataset.boardStage).length;
    const count=column.querySelector('h2 span');
    if(count.textContent===String(n))continue;
    count.textContent=n;
    if(!n){
      column.dataset.empty='true';
      column.insertAdjacentHTML('beforeend','<div class="pg-none">No items</div>');
    }
  }
  return true;
}
function revealSaved(id){
  const target=savedCard(id);
  if(!target){
    $('#progressSearch')?.focus();
    toast('This item is no longer saved.');
    return;
  }
  target.querySelector('h3').focus({preventScroll:true});
  // Keep the column heading in view. On a phone the previous stage may fill many screens.
  const rect=target.getBoundingClientRect();
  if(rect.top<24 || rect.bottom>window.innerHeight-84){
    target.closest('.pg-column').querySelector('h2').scrollIntoView({block:'start',behavior:'instant'});
  }
}
function returnToPosting(place){
  if(!place?.postingId || view!=='jobs' || modal.open)return;
  const button=$(`[data-action="save-posting"][data-id="${CSS.escape(place.postingId)}"]`);
  if(!button)return;
  window.scrollTo({top:place.top,behavior:'instant'});
  button.focus({preventScroll:true});
  const rect=button.getBoundingClientRect();
  if(rect.top<90 || rect.bottom>window.innerHeight-90)button.scrollIntoView({block:'center',behavior:'instant'});
}
function refreshLead(id,field){
  renderProgressBoard(id);
  const target=savedCard(id)?.querySelector(field);
  if(target)target.focus();
  else {
    $('#progressSearch')?.focus();
    if(state.leads[id])toast('Updated. This item no longer matches your filters.');
  }
}

const meetingFilters = [['all', 'All'], ['active', 'Active'], ['completed', 'Completed']];

function meetingPlans(){
  return `<section class="panel meeting-list">
    <div class="section-heading"><h2>Conversation plans</h2><button id="addMeetingPlan" class="text-button" data-action="meeting">${icon('plus')} Add a plan</button></div>
    <div class="tabs meeting-filters" id="meetingFilters" role="group" aria-label="Conversation plan status">
      ${meetingFilters.map(([value,label])=>`<button type="button" data-action="meeting-filter" data-filter="${value}" aria-pressed="false" aria-controls="meetingRows">${label} <span></span></button>`).join('')}
    </div>
    <p class="visually-hidden" id="meetingResultStatus" role="status"></p>
    <div id="meetingRows"></div>
  </section>`;
}

function meetingRow(meeting){
  const proposed = meeting.date ? date(meeting.date) : 'Date not set';
  return `<div class="meeting-row">
    <div><strong>${esc(meeting.person)}</strong><small>${esc(meeting.topic)} · ${proposed} · ${esc(meeting.status)}</small></div>
    <button class="icon-button" data-action="edit-meeting" data-id="${esc(meeting.id)}" aria-label="Edit meeting plan for ${esc(meeting.person)}">${icon('arrow')}</button>
  </div>`;
}

function renderMeetingPlans(){
  const {counts, visible} = filterMeetings(state.meetings, meetingFilter);
  $('#meetingFilters').hidden=!counts.all;
  $('#meetingRows').hidden=!counts.all;
  for (const button of $('#meetingFilters').querySelectorAll('button')){
    const key = button.dataset.filter;
    const selected = key === meetingFilter;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
    button.querySelector('span').textContent = counts[key];
  }
  const empty = {
    all: '',
    active: 'No active plans.',
    completed: 'No completed plans.'
  };
  $('#meetingRows').innerHTML = visible.length ? visible.map(meetingRow).join('') : `<p class="meeting-empty subtitle">${empty[meetingFilter]}</p>`;
  const status = $('#meetingResultStatus');
  const message = `${visible.length} conversation ${visible.length === 1 ? 'plan' : 'plans'} shown.`;
  if (status.textContent !== message) status.textContent = message;
}

async function saveMeetingPlan(form,values){
  const editedId = form.dataset.id;
  const id = editedId || 'meeting-'+crypto.randomUUID();
  const {ownsView} = await writeWorkspace(next=>{
    next.meetings = next.meetings.filter(meeting => meeting.id !== id);
    next.meetings.push({id,...values});
  });
  if(!ownsView || !modal.contains(form) || !modal.open)return;
  modal.close();
  if(view === 'progress'){
    renderMeetingPlans();
    const focusTarget = editedId
      ? $(`#meetingRows [data-id="${CSS.escape(editedId)}"]`) || $('#meetingFilters .active')
      : $('#addMeetingPlan');
    focusTarget?.focus();
  }else if(!$('#contactResults')){
    renderPage();
  }
  toast('Conversation plan saved. No invitation sent.');
}
function profileDraftSnapshot(){
  const form=$('#profileForm');
  return form ? JSON.stringify([...new FormData(form)]) : null;
}
function switchProfile(){
  if(modal.open)modal.close();
  landing();
  window.scrollTo(0,0);
  const heading=$('#main h1');
  heading.tabIndex=-1;
  heading.focus();
}
function requestProfileSwitch(trigger){
  const form=$('#profileForm');
  if(!form || profileDraftSnapshot()===profileDraftBaseline){
    switchProfile();
    return;
  }
  openModal('Discard unsaved profile edits?',`
    <p id="profileSwitchDescription">Your changes to ${esc(state.profile.name)}’s profile have not been saved. Keep editing to review and save them, or discard these edits and choose another profile.</p>
    <div class="modal-actions"><button class="btn outline" data-action="close" autofocus>Keep editing</button><button class="btn" data-action="discard-profile-edits">Discard edits and switch</button></div>`,
    'MY PROFILE','profileSwitchDescription');
  pendingProfileSwitch={form,trigger,profileId:current};
  modal.querySelector('.modal-actions [data-action="close"]').focus();
}
modal.addEventListener('close',()=>{
  if(modal.open || !pendingProfileSwitch)return;
  const {form,trigger,profileId}=pendingProfileSwitch;
  pendingProfileSwitch=null;
  if(current===profileId && form.isConnected && trigger.isConnected)trigger.focus();
});

function profilePage(){const p=state.profile;return heading(state.onboarded?'Make this space yours.':`Let’s get to know you, ${esc(p.name.split(' ')[0])}.`,'Your experience, interests and goals shape what you see next.','YOUR CAREER PROFILE',`<button class="btn outline" data-action="switch">Switch profile</button>`)+`${!state.onboarded?'<div class="onboarding-steps"><span>1 · Select profile</span> → <b>2 · Review career profile</b> → <span>3 · Explore recommendations</span></div>':''}<div class="profile-layout"><aside class="panel profile-summary">${avatar(p,'big')}<h2>${esc(p.name)}</h2>${pill('FICTIONAL DEMO STUDENT','muted')}<p>${esc(p.degree)}<br>${esc(p.university)}</p><div class="profile-complete"><span style="width:${p.goal&&p.skills.length?100:60}%"></span></div><p>Ready to explore<br><small>Switch profiles to compare career paths</small></p><div class="tags" style="justify-content:center">${p.skills.map(s=>pill(s)).join('')}</div></aside><form class="panel" id="profileForm"><div class="form-heading"><h3>Your direction</h3><p>Edit the sample profile to see how recommendations change.</p></div><div class="form-grid"><label>Full name<input name="name" required maxlength="70" value="${esc(p.name)}"></label><label>University<input name="university" required maxlength="90" value="${esc(p.university)}"></label><label>Degree / programme<input name="degree" required maxlength="90" value="${esc(p.degree)}"></label><label>Graduation month<input name="graduation" type="month" required value="${esc(p.graduation)}"></label><label>Career focus<select name="focus">${['Marketing & growth','Data & analytics','Finance & business','Operations & supply chain'].map(v=>`<option ${v===p.focus?'selected':''}>${esc(v)}</option>`).join('')}</select></label><label>Preferred location<select name="location">${['Orange County','Inland Empire','Los Angeles County'].map(v=>`<option ${v===p.location?'selected':''}>${v}</option>`).join('')}</select></label><label class="full">Skills, separated by commas<input name="skills" maxlength="400" value="${esc(p.skills.join(', '))}"></label><label class="full">Experience<textarea name="experience" maxlength="2000">${esc(p.experience)}</textarea></label><label class="full">What are you working towards?<textarea name="goal" maxlength="1000">${esc(p.goal)}</textarea></label><label class="full">Availability<input name="availability" maxlength="150" value="${esc(p.availability)}"></label><label class="full">Résumé notes<textarea id="resumeNotes" name="resume" maxlength="15000" placeholder="Paste relevant experience or import a plain-text résumé. Stored only in this browser.">${esc(p.resume)}</textarea></label></div><label class="import-file">${icon('download')} Import résumé text<input id="resumeFile" type="file" accept=".txt,text/plain"></label><p class="subtitle">Text import only in this demo. Update the skills and focus fields to change matching. No résumé is uploaded or analysed by an AI service.</p><div class="form-actions"><button type="button" class="btn quiet" data-action="reset">Reset this demo profile</button><button type="submit" class="btn">${state.onboarded?'Save profile':'Show my recommendations'} ${icon('arrow')}</button></div></form></div>`;}
let restoreArchiveAddress;
modal.addEventListener('close',()=>{if(!modal.open)restoreArchiveAddress?.()});
function openModal(title,body,eyebrow='HYDRA STACK',descriptionId){
  restoreArchiveAddress?.();
  restoreArchiveAddress=undefined;
  pendingProfileSwitch=null;pendingRestore=null;uiVersion++;if(descriptionId)modal.setAttribute('aria-describedby',descriptionId);else modal.removeAttribute('aria-describedby');modal.innerHTML=`<div class="modal-header"><div><p class="eyebrow">${esc(eyebrow)}</p><h2 id="modalTitle">${esc(title)}</h2></div><button class="icon-button" data-action="close" aria-label="Close dialog">${icon('close')}</button></div><div class="modal-body">${body}</div>`;if(!modal.open)modal.showModal();modal.scrollTop=0;}
async function exportProgress(button){
  const picker=button.closest('.progress-export');
  if(!picker || !modal.open || !modal.contains(picker) || picker.hasAttribute('aria-busy'))return;
  const active=()=>modal.open && modal.contains(picker);
  const format=button.dataset.format;
  picker.setAttribute('aria-busy','true');
  picker.querySelector('[role="alert"]').textContent='';
  try {
    // Read the latest workspace under the same lock as a save, without writing it.
    const {ownsView}=await writeWorkspace(()=>false);
    if(!ownsView || !active())return;
    if(format==='pdf'){
      const frame=document.createElement('iframe');
      frame.title='Progress report';
      frame.setAttribute('sandbox','allow-same-origin allow-modals');
      frame.style.cssText='position:fixed;width:0;height:0;border:0';
      frame.srcdoc=reportHtml(progressReport(state,record));
      try {
        await new Promise((resolve,reject)=>{
          frame.onload=resolve;
          frame.onerror=reject;
          document.body.append(frame);
        });
        if(!active())return frame.remove();
        frame.contentWindow.onafterprint=()=>frame.remove();
        frame.contentWindow.print();
      } catch(error){
        frame.remove();
        throw error;
      }
    } else {
      const {name,blob}=progressFile(format,state,record);
      const link=document.createElement('a');
      const url=URL.createObjectURL(blob);
      link.href=url;
      link.download=name;
      try {link.click();} finally {setTimeout(()=>URL.revokeObjectURL(url),1000);}
      toast(format==='json'?'JSON backup exported':'Excel workbook exported');
    }
    if(active())modal.close();
  } catch {
    if(active())picker.querySelector('[role="alert"]').textContent='Could not export your progress. Please try again.';
  } finally {
    picker.removeAttribute('aria-busy');
  }
}
function openBackupPicker(){
  backupRead++;
  const previous=pendingRestore?.format;
  openModal('Restore backup',restoreOptions(),'MY PROGRESS');
  modal.querySelector(previous?'[data-format="'+previous+'"]':'.restore-option')?.focus();
}

async function previewBackup(input){
  const request=++backupRead, file=input.files[0], profileId=current;
  const format=input.dataset.format;
  const active=()=>request===backupRead && modal.open && input.isConnected && current===profileId;
  const error=modal.querySelector('#restoreError'), status=modal.querySelector('#restoreStatus');
  error.textContent='';
  if(!file)return;
  if(status)status.textContent='Reading file…';
  try{
    const data=await readFile(file,format,profileFor(profileId));
    if(!active())return;
    const review={format,fileName:file.name,profileId};
    if(format==='json')review.backup=data;
    else {
      // Refresh local identities and duplicate checks without writing progress.
      const {ownsView}=await writeWorkspace(()=>false);
      if(!ownsView || !active())return;
      review.preview=reportImport(data,state,[...recordsById.values(),...myEvents()]);
    }
    openModal(review.backup?'Review backup':'Review import',restoreReview(review,customer),'MY PROGRESS');
    pendingRestore=review;
    modal.querySelector('.modal-header')?.insertAdjacentHTML('afterbegin',restoreBack);
    modal.querySelector('[data-action="close"].btn')?.focus();
  }catch(reason){
    if(!active())return;
    if(status)status.textContent='';
    error.textContent=reason.message || 'This file could not be read. Choose the backup again.';
    input.value='';
  }
}

async function confirmBackupRestore(){
  const review=pendingRestore;
  if(!modal.open || !review || review.busy || review.profileId!==current)return;
  const {backup,preview}=review, owner=customer;
  const selected=preview?selectedFields(modal).map(box=>box.dataset.restoreField):[];
  if(preview && !selected.length)return;
  review.busy=true;
  let result, added=0;
  try{
    result=await writeWorkspace(next=>{
      if(pendingRestore!==review || !modal.open || current!==review.profileId || owner!==customer)return false;
      if(preview){
        added=applyImport(next,preview,selected);
        return added>0;
      }
      if(backup.state.profile.id!==next.profile.id)return false;
      for(const key of Object.keys(next))delete next[key];
      Object.assign(next,structuredClone(backup.state));
      if(owner)next.profile=owner;
    },{durable:true,restore:!!owner});
  }catch{
    if(modal.open&&pendingRestore===review)modal.querySelector('#restoreError').textContent='The backup could not be saved to browser storage. Your current progress is still available.';
    return;
  }finally{review.busy=false;}
  if(!result.ownsView || pendingRestore!==review || !modal.open)return;
  pendingRestore=null;
  await navigate('progress',state);
  $('[data-action="restore"]')?.focus();
  toast(preview?(added?added+(added===1?' item added':' items added'):'No new entries to add'):'Workspace restored');
}
function jobDetail(id){const j=rankJobs(jobs,state.profile).find(j=>j.id===id);if(!j)return;const guided=view==='jobs'||hissy.enabled();const links=people.filter(p=>p.company===j.company);const body=`<div class="company-detail-brand">${companyLogo(j.company)}<strong>${esc(j.company)}</strong></div><div class="tags">${pill(j.company,'teal')}${pill('Needs recheck','amber')}</div>${archiveSummary(j,state.profile)}${guided?firstStep:dossier(j.company)}<div class="detail-grid">${[['Location',`${j.city} · ${j.workMode}`],['Salary in source',j.salary||'Not published in snapshot'],['Start timing',j.start],['Source checked',date(j.lastChecked)]].map(([k,v])=>`<div class="detail-item"><small>${k}</small><strong>${esc(v)}</strong></div>`).join('')}</div>${guided?'':networkButton(j,id)}<h3>Why this could be relevant</h3><p>${esc(j.reasons.join('. '))}. Skill overlap is a starting point, not a full eligibility assessment.</p>${customer&&!guided?coachButton('role',id):''}${archivedSkills(j,state.profile)}<h3>Requirements & gaps</h3><p>${esc(j.requirements)}</p><div class="notice amber">${icon('info')}<span>${esc(eligibility(j,state.profile))} ${esc(j.caution||'')}</span></div><h3>Work authorisation & sponsorship</h3><p>${esc(j.sponsorship)}</p>${guided?jobPath(j,sourceBtn(j.url,'Check original vacancy')+(customer?coachButton('role',id):''),id):`<h3>One useful next step</h3><p>Open the original posting and check that it is accepting applications. Compare the experience requirements with one concrete example from your work or coursework.</p>`}${links.length?`<h3>People at this employer</h3>${links.map(p=>`<div class="person-row">${avatar(p)}<div class="info"><strong>${esc(p.name)}</strong><small>Same company only · exact vacancy link unconfirmed</small></div><button class="text-button" data-action="person" data-id="${p.id}">View ${icon('arrow')}</button></div>`).join('')}`:''}<h3>Source trail</h3><p class="facts">${esc(j.provenance)}. Posting date ${j.posted?date(j.posted):'unconfirmed'}. The source was not reverified during this demo build.</p>${sourceLink(j.sourceUrl,j.source)}<div class="modal-actions">${guided?'':sourceBtn(j.url,'Check original vacancy')+shareButton({...j,archive:true},'btn outline')}<button class="btn" data-action="save-detail" data-id="${id}" data-type="job" aria-pressed="${Boolean(state.leads[id])}">${icon('bookmark')} ${state.leads[id]?'Saved to my progress':'Save to my progress'}</button></div>`;
  if(hissy.enabled()){
    if(modal.open)modal.close();
    return hissyPages.archive(j,body,view==='jobs'?'All jobs':view==='home'?'Home':'Back');
  }
  openModal(j.title,body,'JOB OPPORTUNITY');
  restoreArchiveAddress=showJobAddress(modal.querySelector('[data-share-job]'));
}
function personCue(person){
  if(!person)return null;
  const evidence=profileTopics(state.profile);
  return (networkTopic&&conversationCue(evidence,person,'',networkTopic))||conversationCue(evidence,person);
}
function personDetail(id){
  const p=findPerson(id);
  if(!p)return;
  const cue=personCue(p);
  if(p.own){openModal(p.name,contactDetail(p,{profile:state.profile,cue,draft:state.drafts[id]?.connection,saved:Boolean(state.leads[id]),helpers:{avatar,icon,pill,date}}),'YOUR CONTACT');return;}
  const draft=state.drafts[id]?.connection??connectionDraft(p,state.profile,cue);
  const follow=state.drafts[id]?.followup??followupDraft(p,state.profile,cue);
  openModal(p.name,`<div class="person-row">${avatar(p,'big')}<div class="info"><strong>${esc(p.title)}</strong><small>${esc([p.company,p.city].filter(Boolean).join(' · '))}</small></div>${pill('Potential connection','teal')}</div><div class="notice amber">${icon('info')}<span>${esc(p.caution)} No referral offer or hiring authority is confirmed.</span></div>${customer?coachButton('conversation',id):''}${cue?contactCue(cue,p):`<h3>Why connect</h3><p>Explore ${esc(p.focus.toLowerCase())} at ${esc(p.company)}. A conversation could help you understand which teams and skills to research for your ${esc(state.profile.focus.toLowerCase())} goals.</p>`}<h3>Connection note</h3><p class="facts">Based on the listed professional role and your profile. Review and personalise before sending.</p><textarea class="draft-area" id="connectionDraft" data-draft="connection" data-person="${id}" maxlength="200" aria-label="Connection note">${esc(draft)}</textarea><div class="draft-actions"><small id="draftCount">${draft.length}/200 characters · Draft, not sent</small><button class="btn outline small" data-action="copy" data-target="connectionDraft">${icon('copy')} Copy draft</button></div><h3>Follow-up after confirmed acceptance</h3><textarea class="draft-area" id="followupDraft" data-draft="followup" data-person="${id}" aria-label="Follow-up draft" maxlength="2500">${esc(follow)}</textarea><div class="draft-actions"><small>Use only after they accept · Not sent</small><button class="btn outline small" data-action="copy" data-target="followupDraft">${icon('copy')} Copy follow-up</button></div><h3>Evidence & limitations</h3><p>${esc(p.activity)} Public-source snapshot checked ${date(p.lastChecked)}. Mentorship availability and sponsorship support are unconfirmed.</p>${p.directory?directoryContactLinks(p):sourceLink(p.sourceUrl,'Public profile listed in Brian Uong’s research')}<div class="modal-actions"><button class="btn" data-action="save-detail" data-id="${id}" data-type="person" aria-pressed="${Boolean(state.leads[id])}">${icon('bookmark')} ${state.leads[id]?'Saved to my progress':'Save connection'}</button><button class="btn outline" data-action="meeting" data-id="${id}">${icon('calendar')} Plan a conversation</button></div>`,'PRIORITY CONTACT');}
function companyDetail(name){
  if(!atlas)return;
  const regional=regionalAtlas(atlas);
  // View details in My progress still opens the saved employer's own evidence.
  if(customer||!Object.hasOwn(regional.companies,name)){
    const source=Object.hasOwn(regional.companies,name)?regional:atlas;
    if(Object.hasOwn(source.companies,name))openModal(name,evidenceFor(source,name).map(renderEvidence).join(''),'Archived research');
    return;
  }
  intelCompany=name;intelTab='overview';jobTab='companies';navigate('jobs');
}
function eventDetail(id){const e=findEvent(id);if(!e)return;openModal(e.title,`<div class="detail-grid">${[['Date',date(e.date)],['Time',e.time],['Venue',[e.venue,e.city].filter(Boolean).join(', ')||'Not published'],['Admission',e.price]].map(([k,v])=>`<div class="detail-item"><small>${k}</small><strong>${esc(v)}</strong></div>`).join('')}</div><p>${esc(e.description)}</p><div class="notice amber">${icon('info')} ${esc(e.caution)}</div><h3>Make it useful for you</h3><p>Prepare a short introduction about your ${esc(state.profile.focus.toLowerCase())} interests. Ask a speaker or attendee which skill they use most in their work. Record any agreed follow-up afterwards.</p><p class="facts">${e.lastChecked?`Snapshot checked ${date(e.lastChecked)}.`:'You added this event.'} Saved does not mean registered or attended.</p>${sourceLink(e.sourceUrl,'Source supporting this event')}<div class="modal-actions"><button class="btn" data-action="event-dossier" data-id="${esc(id)}">Open dossier</button>${safeUrl(e.url)?sourceBtn(e.url,'Check organiser & availability'):''}<button class="btn outline" data-action="save-detail" data-id="${esc(id)}" data-type="event" aria-pressed="${Boolean(state.leads[id])}">${icon('bookmark')} ${state.leads[id]?'Saved to my progress':'Save event'}</button></div>`,'IN-PERSON NETWORKING');}
function meetingForm(personId='',meetingId=''){const old=state.meetings.find(m=>m.id===meetingId),p=personId?findPerson(personId):null;
  const topic=old?old.topic:personCue(p)?.question;
  openModal(old?'Edit your conversation plan':'Make room for a conversation',`<form id="meetingForm" data-id="${esc(meetingId)}"><p>A personal plan only. No invitation or calendar booking will be sent.</p><div class="form-grid"><label class="full">Who would you like to speak with?<input name="person" required maxlength="120" value="${esc(old?.person||p?.name||'')}"></label><label class="full">What would you like to learn?<textarea name="topic" required maxlength="1000">${esc(topic||'')}</textarea></label><label>Proposed date<input name="date" type="date" value="${esc(old?.date||'')}"></label><label>Plan status<select name="status">${['Idea only','Ready to ask','Invitation sent by me','Confirmed by both parties','Completed'].map(s=>`<option ${old?.status===s?'selected':''}>${s}</option>`).join('')}</select></label></div><div class="form-actions"><button class="btn" type="submit">Save conversation plan</button></div></form>`,'MEETING & MENTORSHIP');}
function about(){openModal('A clearer path, with honest context.',`<h3>A working team demo</h3><p>Maya and Jordan are fictional student profiles. Your changes are saved separately per profile in this browser. These are not authenticated accounts, and there is no cross-device or shared team database.</p><h3>Recommendations</h3><p>Suggestions use transparent skill and career-focus rules. They do not run a live AI model, analyse uploaded résumés or predict the likelihood of getting hired. Profile experience and résumé notes remain available for your own preparation.</p><h3>Research provenance</h3><p>Job and recruiter examples come from Brian Uong’s BDashh source snapshot and Zal Career Command’s dated research. The demo preserves the C05 company evidence, counterevidence and original forecasts. Current job availability and recruiter responsibilities have not been reverified for this demo.</p>${sourceLink('https://github.com/Brian-Uong/bdashh-Personal-Dashboard','Brian Uong · BDashh source repository')}<h3>You stay in control</h3><p>No applications, referrals, emails or connection requests are sent. A recruiter profile does not establish an available referral or mentor. Meeting plans are not invitations. No private Google Sheets, Outlook accounts or personal browser notes are connected.</p><h3>Team handover</h3><p>The new source retains the original Zal code outside the published assets. Brian’s repository is read-only to the current connection, so this demo is published as a separate Site.</p>`,'SOURCES & LIMITATIONS');}
async function loadAtlas(){
  atlasError=false;
  try{const r=await fetch('atlas-data.json');if(!r.ok)throw Error();atlas=await r.json();}
  catch{atlasError=true;}
  if(!current)return;
  // A late regional snapshot must not replace an open Hydra Intel brief.
  const research=view==='jobs'&&jobTab==='companies'&&$('#regional-research');
  if(research)research.innerHTML=companyResearch();
  else if(view==='home'||view==='radar'||(view==='jobs'&&jobTab==='jobs'))renderPage();
}
async function navigate(to,snapshot,fromHistory=false,place){
  if (customer && to === 'profile') { location.assign('/account/?view=workspace'); return; }
  const oldRunner=$('.deck-axis span'),trackWidth=oldRunner?.parentElement?.getBoundingClientRect().width||0;
  const trackStart=trackWidth?(oldRunner.getBoundingClientRect().left-oldRunner.parentElement.getBoundingClientRect().left)*600/trackWidth:null;
  const oldStation=navs.findIndex(n=>n[0]===view), wasDeck=document.activeElement?.classList?.contains('deck-stop');
  const id=current,version=++uiVersion;
  deferredTaskRefresh=false;
  const latest=snapshot??await workspace.read(id);
  if(current!==id||uiVersion!==version)return;
  state=latest;view=to;networkTopic='';query=place?.homeSearch||'';region='';savedOnly=false;
  const upNext=to==='tasks' && place?.taskId && customer && !hissy.enabled();
  if(upNext)taskFilter='open';
  if(to==='progress'){
    progressFilters=initialFilters();
    selectedLead=place?.savedId||'';
    openLeads=new Set(selectedLead?[selectedLead]:[]);
  }
  if(to==='jobs'&&place?.params)feedSearch.params=place.params;
  if(modal.open)modal.close();
  render(place);
  if(!fromHistory){
    recordRoute();
    if(place?.savedId)accountHistory?.remember(place);
  }
  const deck=$('.motion-deck'),slot=navs.findIndex(n=>n[0]===view),delta=oldStation-slot;
  if(wasDeck) deck?.querySelector('[aria-current="page"]')?.focus({preventScroll:true});
  if(delta && deck && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
    const runner=deck.querySelector('.deck-axis span');
    runner?.animate([{transform:`translateX(${trackStart??oldStation*100}%)`},{transform:`translateX(${slot*100}%)`}],{duration:700,easing:'cubic-bezier(.19,.78,.23,1)'});
    $('#main')?.animate?.([{opacity:.6,transform:`translateX(${delta<0?16:-16}px)`},{opacity:1,transform:'translateX(0)'}],{duration:360,easing:'ease-out'});
  }
  window.scrollTo({top:0,behavior:'instant'});
  if(upNext){
    const task=$('#todo .td-title[data-id="'+CSS.escape(place.taskId)+'"]');
    (task||$('#todo .task-filters .active'))?.focus();
  }
  if(to==='progress'&&place?.savedId)revealSaved(place.savedId);
  if(to==='jobs'&&jobTab!=='feed')returnToPosting(place);
}
let leadRemoval=null;
function confirmLeadRemoval(id,trigger){
  const item=record(id), lead=state.leads[id];
  if(!item || !lead) return;
  trigger.focus({preventScroll:true});
  openModal(`Remove ${item.name || item.title} from progress?`, `
    <p id="leadRemovalDescription">Only this item’s saved progress record will be removed, including its stage, referral status and next-step note. You can save the item again from its original section.</p>
    <p>Any linked tasks will remain, but their link to this item will disappear.</p><p id="leadRemovalStatus" role="status" tabindex="-1"></p>
    <div class="modal-actions">
      <button class="btn outline" type="button" data-action="close" autofocus>Cancel</button>
      <button class="btn" type="button" data-action="confirm-remove-lead" data-id="${esc(id)}" data-stage-name="${esc(lead.stage)}" data-saved-at="${esc(lead.savedAt)}">Remove from progress</button>
    </div>`, 'MY PROGRESS', 'leadRemovalDescription');
}
async function removeLead(button){
  if(leadRemoval) return;
  const {id,stageName,savedAt}=button.dataset;
  const request={committing:false};
  leadRemoval=request;
  const status=$('#leadRemovalStatus');
  const dismissButtons=[...modal.querySelectorAll('[data-action="close"]')];
  button.disabled=true;
  status.textContent='Waiting to remove this lead. You can still cancel.';
  modal.querySelector('.modal-actions [data-action="close"]')?.focus();
  let outcome, result;
  try{
    result=await writeWorkspace(next=>{
      // Another tab may hold the workspace lock. If the dialog was cancelled meanwhile, change nothing.
      if(!modal.open || !modal.contains(button)) return false;
      request.committing=true;
      status.textContent='Removing this lead…';
      for(const control of dismissButtons) control.disabled=true;
      status.focus();
      const lead=next.leads[id];
      if(!lead || (lead.savedAt ?? '')!==savedAt){ outcome={changed:true}; return false; }
      const stage=lead.stage;
      const ids=Object.keys(next.leads).filter(key=>record(key) && next.leads[key].stage===stage);
      const index=ids.indexOf(id);
      outcome={stage,neighbor:ids[index+1] ?? ids[index-1]};
      delete next.leads[id];
    });
  }catch{
    if(modal.open && modal.contains(button)){
      status.textContent='The lead could not be removed. Try again or cancel.';
      for(const control of dismissButtons) control.disabled=false;
      button.disabled=false;
      button.focus();
    }
    return;
  }finally{
    if(leadRemoval===request) leadRemoval=null;
  }
  if(!outcome) return; // Cancelled before the change was applied.
  if(modal.open && modal.contains(button)) modal.close();
  if(!result.ownsView) return;
  if(view==='progress' && $('#progressBoard')){
    const {stage=stageName,neighbor}=outcome;
    renderProgressBoard(neighbor);
    const target=neighbor && savedCard(neighbor);
    (target?.querySelector('h3') || $(`[data-progress-stage="${CSS.escape(stage)}"]`) || $('#progressSearch'))?.focus();
  }
  else renderPage();
  toast(result.changed?'Removed from your saved leads':'This saved lead has already changed.');
}
async function saveLead(button){
  const {action,id,type}=button.dataset;
  const detail=action==='save-detail';
  const wasSaved=button.getAttribute('aria-pressed')==='true';
  if(wasSaved&&!detail)return confirmLeadRemoval(id,button);
  const {changed,ownsView}=await writeWorkspace(next=>{
    if(!wasSaved&&!next.leads[id]){
      next.leads=updateLead(next,id,{type,stage:'Saved',savedAt:new Date().toISOString()}).leads;
    }else return false;
  });
  if(!ownsView)return;
  // Event and contact lists update in place so their filters, search and focus are kept.
  const bookmark=type==='event'&&$(`#eventResults button[data-type="event"][data-id="${CSS.escape(id)}"]`);
  if(bookmark){
    const saved=Boolean(state.leads[id]);
    bookmark.classList.toggle('saved',saved);
    bookmark.setAttribute('aria-pressed',String(saved));
    bookmark.setAttribute('aria-label',saved?'Remove saved lead':'Save lead');
  }else if(type==='person'&&$('#contactResults'))updatePriorityContacts();
  else renderPage();
  if(detail&&state.leads[id]&&(modal.contains(button)||button.closest?.(".h-original"))){
    button.setAttribute('aria-pressed','true');
    button.innerHTML=icon('check')+' Saved to my progress';
  }
  if(detail&&wasSaved&&!state.leads[id]){
    toast('This lead was removed. Reopen its details to save it again.');
  }else{
    toast(changed?'Saved to your progress':'Already saved in your progress');
  }
}

modal.addEventListener('close',()=>{
  // A queued close event can arrive after another event is opened.
  if(modal.open) return;
  if(eventDetailTrigger?.isConnected && eventDetailTrigger.closest('.event-card').hidden){
    $('#eventFilters .active')?.focus();
  }
  eventDetailTrigger = null;
  if (modal.querySelector('.coach, .coffee, #task-planner')) modal.replaceChildren();
});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,id=b.dataset.id;
 if(customer && ['request-report','report-status','report-remove','report-confirm'].includes(a)){
   const save=b.closest('li')?.querySelector('[data-action="save-posting"]');
   const starting=a==='request-report';
   if(starting && !save)return;
   const link=starting?save.dataset.id.slice(8):id;
   const owner=customer,read=readFeed;
   const action=starting?'request':a==='report-confirm'?'cancel':'status';
   if(a==='report-remove'){
     openModal('Remove this report?', '<p>Your job will stay saved. This stops the request and removes the report.</p><button class="btn" data-action="report-confirm" data-id="'+esc(link)+'">Confirm removal</button>');
     return;
   }
   b.disabled=true;
   try{
     const send=()=>read({z12:{p_url:link,p_action:action,p_listing_id:b.dataset.listing||null}},AbortSignal.timeout(7000));
     const result=starting?await requestReport(async()=>{
       const saved=await savePosting(save);
       if(!saved.ownsView || owner!==customer || !state.leads[save.dataset.id])return false;
       save.textContent='View saved job';
       return true;
     },send):await send();
     if(result && owner===customer && b.isConnected)
       openModal('My intelligence report',reportBody(result,link),'Z2.0ai');
     else if(owner===customer && b.isConnected)toast('Unable to confirm the report. Check My progress.');
   }catch{
     if(owner===customer && b.isConnected)toast('Unable to confirm the report. Check My progress and try again.');
   }finally{b.disabled=false}
   return;
 }
 if(a==='discovery-task'){
   const {name,title,company,question}=b.dataset;
   return taskForRole(title,company,'','Check '+name+'’s current role'+(question?' · '+question:' and prepare a question about '+company));
 }
 if(a==='journey-start')return studentStart(b.dataset.intent);
 if(a==='saved-brief'&&customer&&state.leads[id]?.posting){
   jobTab='saved';
   return navigate('jobs',undefined,false,{openBrief:id});
 }
 if(a==='radar-open')return navigate('radar',undefined,false,{employer:b.dataset.company});
 if(a==='plan-week')return taskForRole('This week’s applications','','','Shortlist two roles this week and tailor one example to each employer’s requirements.');
 if(a==='dismiss-goal'){
   b.closest('.sj-goal')?.remove();
   $('#main')?.focus({preventScroll:true});
   return;
 }
 if(a==='radar-company')return employerBrief(b.dataset.company);
 if(a==='radar-jobs')return browse({company:b.dataset.company,keywords:b.dataset.keywords});
 if(a==='radar-matches'){
   jobTab=customer?'live':'jobs';
   return navigate('jobs');
 }
 if(a==='radar-people'){
   const employer=b.dataset.company||'', key=normCompany(employer);
   // Imports have no public directory ID. A local dialogue preserves the
   // originating job or Radar comparison and never submits a people search.
   if(customer&&key&&linkedPeople().some(p=>normCompany(p.company)===key)){
     return showNetwork(modal,openModal,{employer,role:b.dataset.role||'',url:b.dataset.url,location:b.dataset.location},state.profile,journeyPeople(),null,view==='jobs',true);
   }
   if(id&&findPerson(id))return personDetail(id);
   networkTab='people';contactView='cards';contactsSavedOnly=false;
   return navigate('network',undefined,false,{homeSearch:b.dataset.company||''});
 }
 if(a==='radar-practise'){
   const skill=b.dataset.skill;
   return taskForRole('Practise '+skill,'','','Prepare a short example of using '+skill+' and the outcome.');
 }
 if(a==='career-task'||a==='question-task'){
   const {title,company,person,question}=b.dataset;
   const contact=person||'someone';
   const recipient=company&&(!person||!question?.includes(company))?contact+' at '+company:contact;
   return taskForRole(title,company,id,question?'Ask '+recipient+' · '+question:'');
 }
 if(a==='role-alternatives'){
   const {scope,place}=feedSearch?.params||{};
   return browse({keywords:b.dataset.keywords||'',scope,place});
 }

 if(a==='open-saved'&&id)return navigate('progress',undefined,false,{savedId:id});
 if(a==='save-posting'&&customer&&id.startsWith('posting:')){
   if(state.leads[id]){
     accountHistory?.remember({postingId:id,top:window.scrollY,params:feedSearch?.params});
     return navigate('progress',undefined,false,{savedId:id});
   }
   const result=await savePosting(b);
   if(result.ownsView){b.textContent='View saved job';toast('Saved to My progress');}
   return;
 }
 if(a==='account-logout')document.getElementById('logout').click();
 if(a==='coach' && customer){
   const tool=b.dataset.tool;
   if(tool==='plan'){
     return openPlanner(b);
   }
   const job=jobs.find(item=>item.id===id)||careerIndex?.jobs.find(item=>item.id===id);
   const person=directory.find(item=>item.id===id);
   if(tool==='contacts'){
     const list=suggestPeople().filter(p=>p.priority.points>0).slice(0,8);
     openModal('Find relevant contacts',list.length?list.map(p=>
       `<div class="panel"><strong>${esc(p.name)} · ${esc(p.company)}</strong><p>${esc(p.title)}</p><p>${p.priority.reasons.map(esc).join('<br>')}</p><button class="text-button" data-action="person" data-id="${esc(p.id)}">Contact details</button></div>`
     ).join(''):'<p>No direct matches yet. Save a job, add target roles to your profile or refresh live matches.</p>','PERSONALISED NETWORKING');
     return;
   }
   if(tool==='role' && (!job || (job.checked && Date.now()-Date.parse(job.checked)>=86400000))){
     toast('Refresh matches to check this posting again.');return;
   }
   if(tool==='conversation' && !person)return;
   await openCoach(tool,{profile:customer,state,record,people,person,cue:tool==='conversation'?personCue(person):null,job,jobs,atlas,careerIndex},openModal,modal);
   return;
 }
 if(a==='coach-task' && customer && modal.open && modal.contains(b)){
   const source=modal.querySelector('.cr-back')?.dataset.id;
   openModal('Review suggested task',leadTaskForm('Edit the suggestion before saving.',b.dataset.title,source),'CAREER WORKSPACE');
   modal.querySelector('#leadTaskForm').dataset.origin='coach';
   return;
 }
 if(a==='refresh-careers' && customer && !activeSearch){
   if(view==='network')b.disabled=true;
   try { await refreshResearch(); }
   finally { if(b.isConnected)b.disabled=false; }
   return;
 }
 if(a==='choose'){
   if(customer||!profiles.some(profile=>profile.id===id))return;
   const version=++uiVersion,latest=await workspace.read(id);
   if(uiVersion!==version)return;
   current=id;state=latest;view='home';networkTopic='';query='';taskFilter='open';eventFilter='all';contactsSavedOnly=false;meetingFilter='all';render();window.scrollTo(0,0);
 }
 if(a==='switch')requestProfileSwitch(b);
 if(a==='discard-profile-edits'&&modal.open&&pendingProfileSwitch?.profileId===current&&pendingProfileSwitch.form===$('#profileForm'))switchProfile();
 if(a==='task-filter'){taskFilter=b.dataset.filter;renderPage();$('.task-filters .active')?.focus();}
 if(a==='edit-task'){
   const task=state.tasks.find(t=>t.id===id);
   if(task)openModal('Edit task',taskEditForm(task,savedTaskSources(Object.keys(state.leads),record)),'TO-DO');
 }
 if(a==='delete-task'){const task=state.tasks.find(t=>t.id===id);if(task)openModal('Delete this task?',`<p>${esc(task.title)}</p><p>This removes the task. Any linked item stays in Progress.</p><div class="modal-actions"><button class="btn outline" data-action="close">Keep task</button><button class="btn" data-action="confirm-delete-task" data-id="${esc(id)}">Delete task</button></div>`,'MY TO-DO LIST');}
 if(a==='confirm-delete-task'){
   const {changed,ownsView}=await writeWorkspace(next=>{
     if(!next.tasks.some(task=>task.id===id))return false;
     next.tasks=deleteTask(next.tasks,id);
   });
   if(ownsView&&modal.open){modal.close();renderPage();$('#taskForm input[name="title"]')?.focus();toast(changed?'Task deleted':'This task is no longer available.');}
 }
 if(a==='nav'){
   if(b.dataset.view==='tasks' && standardHome()){
     const taskId=b.closest('.task-widget')?.querySelector('[data-task-toggle]')?.dataset.taskToggle;
     if(taskId)return navigate('tasks',undefined,false,{taskId});
   }
   if(b.dataset.view==='jobs'){
     if(customer)jobTab=['jobs','feed'].includes(b.dataset.tab) ? b.dataset.tab : hissy.enabled() && b.closest('.motion-deck')?'feed':'live';
     else if(['jobs','feed'].includes(b.dataset.tab))jobTab='jobs';
   }
   if(b.dataset.view==='network' && b.dataset.tab==='people') networkTab='people';
   if(b.dataset.view==='network' && b.dataset.tab==='events'){
     networkTab='events';dossierId=null;eventFilter='all';
   }
   navigate(b.dataset.view);
 }
 if(a==='close'&&!modal.querySelector('#leadTaskForm[data-saving]')&&!leadRemoval?.committing){uiVersion++;modal.close();}
 if(a==='remove-lead')confirmLeadRemoval(id,b);
 if(a==='confirm-remove-lead'&&modal.open&&modal.contains(b))await removeLead(b);
 if(a==='about')about();
 if(a.startsWith('style-')&&state){
   const saved=styleState()||{about:null,answers:{},completedAt:''},total=styleQuestions.length,index=Number(b.dataset.index);
   if(a==='style-open'){openModal('Career style',styleIntro(state.profile.name.split(' ')[0],{resume:Object.keys(saved.answers).length}),'CAREER STYLE');return;}
   if(a==='style-start'){
     quiz={about:saved.about,answers:{...saved.answers}};
     quiz.step=firstUnanswered(quiz.answers)<0?'results':firstUnanswered(quiz.answers);
     styleShow();return;
   }
   if(a==='style-results'&&saved.completedAt){quiz={about:saved.about,answers:{...saved.answers},step:'results'};styleShow();return;}
   if(a==='style-about'&&saved.about){quiz={about:saved.about,answers:{...saved.answers},step:'about'};styleShow();return;}
   if(a==='style-skip'){
     const {ownsView}=await saveStyle(style=>{style.skippedAt=new Date().toISOString();});
     if(ownsView){modal.close();toast('No problem. It is on your home page whenever you want it.');}
     return;
   }
   if(!quiz)return;
   if(a==='style-answer'){
     const question=styleQuestions.find(item=>item.id===b.dataset.question);
     if(!question||!question.options.some(option=>option.key===b.dataset.key))return;
     quiz.answers[question.id]=b.dataset.key;
     const at=styleQuestions.indexOf(question);
     const {ownsView}=await saveStyle(style=>{
       style.answers[question.id]=b.dataset.key;
       if(Object.keys(style.answers).length===total&&!style.completedAt)style.completedAt=new Date().toISOString();
     });
     if(!ownsView||!quiz)return;
     quiz.step=at+1<total?at+1:firstUnanswered(quiz.answers)<0?'results':firstUnanswered(quiz.answers);
     styleShow();
     // Keep the home card behind the dialog in step, so closing part-way shows the right count.
     if(view==='home')renderPage();
     if(quiz.step==='results')pushStyle();
     return;
   }
   if(a==='style-next'){quiz.step=index+1<total?index+1:firstUnanswered(quiz.answers)<0?'results':firstUnanswered(quiz.answers);styleShow();return;}
   if(a==='style-back'){quiz.step=Math.max(index-1,0);styleShow();return;}
   if(a==='style-retake'){
     const {ownsView}=await saveStyle(style=>{style.answers={};style.completedAt='';});
     if(ownsView){quiz={about:saved.about,answers:{},step:0};styleShow();if(view==='home')renderPage();}
     return;
   }
   if(a==='style-task'){
     const family=jobFamilies.find(item=>item.id===b.dataset.family);
     if(!family)return;
     const title=`Talk to someone who works in ${family.name.toLowerCase()} about their week`;
     const {changed,ownsView}=await writeWorkspace(next=>{
       if(next.tasks.some(task=>task.title===title))return false;
       next.tasks=saveTask(next.tasks,{title,due:'',priority:'Medium'},crypto.randomUUID());
     });
     if(ownsView)toast(changed?'Added to your To-do list':'That step is already on your To-do list');
     return;
   }
 }
 if(a==='job-network' && state){
   showNetwork(modal,openModal,b.dataset,state.profile,customer?journeyPeople():people,customer ? searchPeople : null,view==='jobs');
   return;
 }
 if(a==='job')jobDetail(id);
 if(a==='person')personDetail(id);
 if(a==='company'){if(customer)return employerBrief(id);companyDetail(id);}
 if(a==='intel-tab'){intelTab=b.dataset.tab;renderPage();document.querySelector('.regional-more')?.setAttribute('open','');document.getElementById('intel-tab-'+intelTab)?.focus({preventScroll:true});}
 if(a==='intel-evidence'){const evidence=b.listingEvidence||atlas?.evidence.find(e=>e.id===id)||regionalEvidence.find(e=>e.id===id);if(evidence)openModal('Source briefing',renderEvidence(evidence),view==='jobs'?'Z2.0ai · Evidence':'Hydra Intel · Evidence');}
 if(a==='intel-latest'){
   const track=b.closest('.intel-story')?.querySelector('.intel-timeline');
   if(track)track.scrollTo({left:track.scrollWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 if(a==='intel-scroll')b.closest('.intel-story')?.querySelector('.intel-timeline')?.scrollBy({left:Number(b.dataset.direction)*320,behavior:'smooth'});
 if(a==='event-dossier'){openDossier(id);return;}
 if(a==='dossier-close'){const closed=dossierId;dossierId=null;renderPage();recordRoute(true);$(`#eventResults [data-action="event-dossier"][data-id="${CSS.escape(closed||'')}"]`)?.focus();return;}
 if(a==='dossier-print'){window.print();return;}
 if(a==='network-plan' && state){
   const event=findEvent(dossierId);
   if(event)showPlan(buildDossier(event,state.profile,{today:localDay()}),state.profile,planRequest);
   return;
 }
 if(a==='dossier-copy'){try{await navigator.clipboard.writeText(b.dataset.text);toast('Copied. Put it in your own words before you use it.');}catch{toast('Copying is unavailable here. Select the text to copy it.');}return;}
 if(a==='dossier-paste'&&state){openModal('Add an event',pasteForm(pastedEvent?.source),'EVENT DOSSIER');$('#eventSource')?.focus();return;}
 if(a==='dossier-tasks'&&state){
   const open=findEvent(dossierId);
   if(!open)return;
   const prep=buildDossier(open,state.profile,{today:localDay()}).tasks;
   let added;
   const {ownsView}=await writeWorkspace(next=>{
     added=0;
     for(const task of prep){
       if(next.tasks.some(item=>item.title===task.title))continue;
       next.tasks=saveTask(next.tasks,task,crypto.randomUUID());
       added++;
     }
     if(!added)return false;
   });
   if(ownsView)toast(added?`${added} prep ${added===1?'task':'tasks'} added to your To-do list`:'These prep tasks are already on your To-do list');
   return;
 }
 if(a==='dossier-remove'&&myEvents().some(event=>event.id===id)){
   openModal('Remove this event?',`<p>${esc(findEvent(id).title)}</p><p>This deletes the details you added and takes the event out of My progress.</p><div class="modal-actions"><button class="btn outline" data-action="close">Keep event</button><button class="btn" data-action="confirm-dossier-remove" data-id="${esc(id)}">Remove event</button></div>`,'EVENT DOSSIER');
   return;
 }
 if(a==='confirm-dossier-remove'&&modal.open&&modal.contains(b)){
   const {ownsView}=await writeWorkspace(next=>{
     const kept=normalizeCustomEvents(next.customEvents).filter(event=>event.id!==id);
     if(kept.length===normalizeCustomEvents(next.customEvents).length)return false;
     next.customEvents=kept;
     delete next.leads[id];
   });
   if(ownsView){if(dossierId===id)dossierId=null;modal.close();renderPage();toast('Event removed');}
   return;
 }
 if(a==='dossier-met'&&state){
   const open=findEvent(dossierId);
   if(!open)return;
   openModal('Add someone you met',contactForm(null,[...new Set(contactList().map(person=>person.industry).filter(Boolean))],
     {relationship:'Met at an event',notes:`Met at ${open.title}, ${date(open.date)}.`.slice(0,500),eventId:open.id,eventTitle:open.title}),'EVENT FOLLOW-UP');
   $('#contactForm input[name="name"]')?.focus();
   return;
 }
 if(a==='dossier-thanks'&&state){
   const person=myContacts().find(item=>item.id===id);
   if(!person)return;
   const due=new Date();due.setDate(due.getDate()+2);
   const title=`Send a thank-you note to ${person.name}${person.eventTitle?` (met at ${person.eventTitle})`:''}`.slice(0,160);
   const {changed,ownsView}=await writeWorkspace(next=>{
     if(next.tasks.some(task=>task.title===title))return false;
     next.tasks=saveTask(next.tasks,{title,due:localDay(due),priority:'High'},crypto.randomUUID());
   });
   if(ownsView)toast(changed?'Thank-you added to your To-do list, due in two days':'That thank-you is already on your To-do list');
   return;
 }
 if(a==='networktab'){dossierId=null;networkTopic='';}
 if(a==='event'){
   eventDetailTrigger=b.closest('#eventResults')?b:null;
   eventDetail(id);
 }
 if(a==='save'||a==='save-detail')saveLead(b);
 if(a==='jobtab' && jobTab!==b.dataset.tab){
   if(customer && jobTab==='companies' && b.dataset.tab==='feed' && b.hasAttribute('data-company-jobs')){
     feedSearch.params={keywords:'',company:intelCompany,place:'',scope:'',h1b:'',page_number:1};
   }
   jobTab=b.dataset.tab;
   query='';
   renderPage();recordRoute();
   $('.job-tabs .active')?.focus({preventScroll:true});
 }
 if(a==='atlas')return employerBrief('');
 if(a==='contact-view'){contactView=b.dataset.view;mapExpanded=null;const results=$('#contactResults');if(results){const map=$('#contactMap');if(contactView!=='cards'&&!map)results.insertAdjacentHTML('beforebegin',networkMap());if(contactView==='cards')map?.remove();results.hidden=contactView!=='cards';for(const t of document.querySelectorAll('[data-action="contact-view"]')){const on=t.dataset.view===contactView;t.classList.toggle('active',on);t.setAttribute('aria-pressed',String(on));}updatePriorityContacts();}return;}
 if(a==='map-person'){mapExpanded=mapExpanded===id?null:id;refreshNetworkMap();if(!mapExpanded)$(`#contactMap .netmap-person[data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});return;}
 if(a==='map-branch'){const industry=b.dataset.industry,opening=b.getAttribute('aria-expanded')!=='true';if(opening){mapOpened.add(industry);mapClosed.delete(industry);}else{mapOpened.delete(industry);mapClosed.add(industry);if(mapExpanded&&industryOf(findPerson(mapExpanded)||{})===industry)mapExpanded=null;}refreshNetworkMap();if(opening)mapMotion.open?.(industry);return;}
 if(a==='networktab'){discoveryShortcut=undefined;networkTab=b.dataset.tab;query='';renderPage();recordRoute();$('.tabs [data-action="networktab"].active')?.focus({preventScroll:true});}
 if(a==='capital-demo'){clearCapital();const raw=demoConnections();capital={owner:current,raw,net:capitalNet(raw),error:'',ui:{industry:'',company:'',demo:true}};renderPage();}
 if(a==='capital-clear'){clearCapital();renderPage();}
 if(a==='capital-industry'){capital.ui={...capital.ui,industry:b.dataset.name,company:''};renderPage();}
 if(a==='lens'){lensUi={...lensUi,lens:b.dataset.lens,group:''};refreshLenses(`[data-action="lens"][data-lens="${CSS.escape(b.dataset.lens)}"]`);return;}
 if(a==='lens-group'){
   const key=b.dataset.key;
   lensUi={...lensUi,group:lensUi.group===key?'':key};
   refreshLenses(lensUi.group?'#lensGroupTitle':`[data-action="lens-group"][data-key="${CSS.escape(key)}"]`);
   return;
 }
 if(a==='lens-toggle'){const flag=b.dataset.flag;if(!['hiring','recent'].includes(flag))return;lensUi={...lensUi,[flag]:!lensUi[flag]};refreshLenses(`[data-action="lens-toggle"][data-flag="${flag}"]`);return;}
 if(a==='lens-edit'&&state){
   const person=detailedNet()?.people.find(item=>detailKey(item)===b.dataset.key);
   if(person){openModal('Add what you know',detailsForm(person),'NETWORK MAPS');$('#lensDetailsForm input[name="company"]')?.focus();}
   return;
 }
 if(a==='lens-paste'&&state&&capital.net){openModal('Paste a list of details',pasteDetailsForm(),'NETWORK MAPS');$('#lensPasteText')?.focus();return;}
 if(a==='discover-shortcut'&&customer&&hissy.enabled()){
   discoveryShortcut=b.dataset.filter==='peer'?'peer':'direct';
   networkTab='discover';query='';renderPage();recordRoute();
   $('.network-tabs [data-tab="discover"]')?.focus();return;
 }
 if(a==='more-contacts'){
   const before=$('#contactResults').querySelectorAll('.contact-card').length;
   updatePriorityContacts(true);
   const first=$('#contactResults').querySelectorAll('.contact-card')[before];
   if(first){first.tabIndex=-1;first.focus({preventScroll:true});first.scrollIntoView({block:'nearest'});}
   return;
 }
 if(a==='network-topic'){
   networkTopic=b.dataset.topic===networkTopic?'':b.dataset.topic;
   for(const button of document.querySelectorAll('[data-action="network-topic"]'))
     button.setAttribute('aria-pressed',String(button.dataset.topic===networkTopic));
   mapExpanded=null;
   updatePriorityContacts();
   return;
 }
 if(a==='contact-saved-only'){contactsSavedOnly=!contactsSavedOnly;updatePriorityContacts();}
 if((a==='contact-add'||a==='contact-edit')&&state){
   const editing=a==='contact-edit'?myContacts().find(person=>person.id===id):null;
   if(a==='contact-edit'&&!editing)return;
   openModal(editing?'Edit contact':'Add a contact',contactForm(editing,[...new Set(contactList().map(person=>person.industry).filter(Boolean))]),'MY NETWORK');
   $('#contactForm input[name="name"]')?.focus();
   return;
 }
 if(a==='contact-meeting'&&findPerson(id)){meetingForm(id);return;}
 if(a==='contact-remove'&&myContacts().some(person=>person.id===id)){
   openModal('Remove this contact?',`<p>${esc(findPerson(id).name)}</p><p>This removes them from your contacts, your mind map and My progress. Conversation plans you wrote stay.</p><div class="modal-actions"><button class="btn outline" data-action="close">Keep contact</button><button class="btn" data-action="confirm-contact-remove" data-id="${esc(id)}">Remove contact</button></div>`,'MY NETWORK');
   return;
 }
 if(a==='confirm-contact-remove'&&modal.open&&modal.contains(b)){
   const {changed,ownsView}=await writeWorkspace(next=>{
     if(!normalizeContacts(next.contacts).some(person=>person.id===id))return false;
     next.contacts=removeContact(next.contacts,id);
     delete next.leads[id];
     delete next.drafts[id];
   });
   if(ownsView){modal.close();if(mapExpanded===id)mapExpanded=null;contactsChanged(null);toast(changed?'Contact removed':'This contact was already removed.');}
   return;
 }
 if(a==='capital-company'){capital.ui={...capital.ui,company:b.dataset.key};renderPage();}
 if(a==='event-filter'){
   eventFilter=b.dataset.filter;
   updateEventList();
 }
 if(a==='saved-filter'){savedOnly=!savedOnly;renderPage();}
 if(a==='clear'){query='';region='';savedOnly=false;renderPage();}
 if(a==='clear-progress'){
   query='';progressFilters={...initialFilters(),layout:progressFilters.layout,showFilters:progressFilters.showFilters};
   const input=$('#progressSearch');input.value='';renderProgressBoard();input.focus();
 }
 if(a==='progress-filters'){
   progressFilters.showFilters=!progressFilters.showFilters;
   $('#pgFilters').hidden=!progressFilters.showFilters;
   b.setAttribute('aria-expanded',String(progressFilters.showFilters));
 }
 if(a==='progress-layout'){
   progressFilters.layout=b.dataset.layout;
   if(b.dataset.layout==='board')progressFilters.stage='';
   renderProgressBoard();
 }
 if(a==='progress-browse'){jobTab=customer?'feed':'jobs';return navigate('jobs');}
 if(a==='connected-role'&&customer&&view==='progress')return openConnectedRole(id,b.dataset.pane);
 if(a==='progress-manage'){
   const card=savedCard(id);
   const editor=card.querySelector('.pg-editor');
   if(editor){
     openLeads.delete(id);
     editor.remove();
   }else{
     openLeads.add(id);
     const entry=progressCard({id,item:record(id),lead:state.leads[id]});
     card.insertAdjacentHTML('beforeend',progressEditor(entry,customer,icon,cardTasks(id)));
   }
   b.setAttribute('aria-expanded',String(!editor));
 }
 if(a==='move-progress'){
   const destination=b.dataset.destination;
   const result=await writeWorkspace(next=>{
     const lead=next.leads[id];
     if(!lead||!destination||suggestedStage(lead)!==destination)return false;
     lead.stage=destination;
   });
   if(result.ownsView){
     refreshLead(id,'[data-application]');
     if(!result.changed)toast('This saved job has changed. Check its current stage.');
   }
 }
 if(a==='progress-sync'){
   b.setAttribute('aria-expanded',String(b.getAttribute('aria-expanded')!=='true'));
 }
 if(a==='meeting')meetingForm(id);
 if(a==='edit-meeting')meetingForm('',id);
 if(a==='meeting-filter'){
   meetingFilter=b.dataset.filter;
   renderMeetingPlans();
 }
 if(a==='reload-atlas')loadAtlas();
 if(a==='copy'){const el=$('#'+b.dataset.target);try{await navigator.clipboard.writeText(el.value);toast('Draft copied. Review before sending.');}catch{el.select();toast('Select and copy this draft using your keyboard.');}}
 if(a==='lead-to-task'&&view==='progress'&&(!modal.open||modal.contains(b)&&b.closest('.cr-role'))){
   const item=record(id), lead=state.leads[id];
   if(item && lead){
     const identity=item.name||item.title;
     b.focus({preventScroll:true});
     const schedule=b.matches('.cr-primary') && lead.application==='Applied';
     openModal(schedule?'Schedule follow-up':'Add to To-do',leadTaskForm(identity,followUpTitle(item,schedule?'':lead.notes),id),'MY PROGRESS');
   }
 }
 if(a==='lead-notes'){
   const r=record(id);
   const fromRole=!!b.closest('.cr-role');
   openModal(state.leads[id].notes?'Edit note':'Add note',`<form id="notesForm" data-id="${esc(id)}"${fromRole?' data-from-role':''}>
     <label for="leadNotes">${esc(r.name||r.title)}</label>
     <textarea id="leadNotes" name="notes" class="draft-area" maxlength="2000">${esc(state.leads[id].notes||'')}</textarea>
     <div class="form-actions"><button class="btn">Save note</button></div></form>`,'MY PROGRESS');
 }
 if(a==='export')openModal('Export progress',exportOptions(),'MY PROGRESS');
 if(a==='export-format')await exportProgress(b);
 if(a==='restore')openBackupPicker();
 if(a==='restore-format'){
   backupRead++;
   const status=modal.querySelector('#restoreStatus');
   if(status)status.textContent='';
   chooseFile(modal,b.dataset.format);
 }
 if(a==='confirm-restore')await confirmBackupRestore();
 if(a==='reset')openModal('Reset this demo profile?',`<p>This clears ${esc(state.profile.name)}’s local edits, saved leads, drafts, tasks and meeting plans. This only affects the selected profile.</p><div class="modal-actions"><button class="btn outline" data-action="close">Keep my progress</button><button class="btn" data-action="confirm-reset">Reset this profile</button></div>`);
 if(a==='confirm-reset'){
   const {ownsView}=await writeWorkspace(next=>Object.assign(next,initialState(profiles.find(p=>p.id===next.profile.id))));
   if(ownsView&&modal.open){modal.close();navigate('profile',state);toast('This profile has been reset');}
 }
});
document.addEventListener('change',e=>{
  if(e.target.dataset?.restoreField)return updateReview(modal);
  if(e.target.id==='backupFile')return previewBackup(e.target);
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('.user-small'))navigate('profile');});
// Keep edits to existing About you records available without requesting new ones.
document.addEventListener('submit',async e=>{
 const form=e.target;
 if(form.id!=='styleAboutForm'||!state||!quiz||!modal.contains(form))return;
 e.preventDefault();
 const pause=e.submitter?.name==='pause';
 const data=new FormData(form),note=$('#styleAboutError');
 let about;
 try{about=aboutFrom({...Object.fromEntries(data),industries:data.getAll('industries')});}
 catch(error){note.textContent=error.message;note.hidden=false;note.scrollIntoView({block:'nearest'});return;}
 let result;
 try{result=await saveStyle(style=>{style.about=about;style.skippedAt='';});}
 catch{note.textContent='Your changes could not be saved. Please try again.';note.hidden=false;return;}
 const {ownsView}=result;
 if(ownsView&&pause){pushStyle();modal.close();toast('Saved for later. Continue from Career Styles on Home.');return;}
 if(!ownsView||!quiz)return;
 quiz.about=about;
 quiz.step=firstUnanswered(quiz.answers)<0?'results':firstUnanswered(quiz.answers);
 styleShow();
 if(view==='home')renderPage();
 pushStyle();
});
document.addEventListener('input',e=>{if(e.target.id==='progressSearch'){query=e.target.value;renderProgressBoard();return;}
 if(e.target.dataset.search==='people'){
   query=e.target.value;
   updatePriorityContacts();
   return;
 }
 if(e.target.dataset.search==='tasks'){
   query=e.target.value;
   if(refreshTaskRows(true))return;
 }
 if(e.target.dataset.search){const cursor=e.target.selectionStart,key=e.target.dataset.search;query=e.target.value;renderPage();const field=document.querySelector(`[data-search="${key}"]`);field.focus();field.setSelectionRange(cursor,cursor);}if(e.target.dataset.draft){const id=e.target.dataset.person,kind=e.target.dataset.draft;const value=e.target.value;void writeWorkspace(next=>{next.drafts[id]={...next.drafts[id],[kind]:value};});if(kind==='connection')$('#draftCount').textContent=`${e.target.value.length}/200 characters · Draft, not sent`;}});
document.addEventListener('change',async e=>{
 if(e.target.dataset?.progressFilter){
   const key=e.target.dataset.progressFilter;
   progressFilters[key]=e.target.value;
   if(key==='status'&&progressFilters.status)progressFilters.kind='job';
   if(key==='kind'&&progressFilters.kind!=='job')progressFilters.status='';
   renderProgressBoard();
   return;
 }
 if(e.target.id==='intelCompany'){intelCompany=e.target.value;intelTab='overview';renderPage();document.getElementById('intelCompany')?.focus({preventScroll:true});}if(e.target.id==='region'){region=e.target.value;renderPage();}if(customer&&e.target.dataset.application){
   const id=e.target.dataset.application,value=e.target.value;
   if(!applicationStages.includes(value))return;
   const {ownsView}=await writeWorkspace(next=>{
     if(next.leads[id]?.type!=='job')return false;
     next.leads[id].application=value;
   });
   if(ownsView){
     if($('#progressBoard'))refreshLead(id,'[data-application]');
     else renderPage();
   }
   return;
 }
 if(e.target.dataset.stage||e.target.dataset.referral){
 const {stage,referral}=e.target.dataset,id=stage||referral,value=e.target.value;
 if(stage&&!progressStages.includes(value))return;
 const {changed,ownsView}=await writeWorkspace(next=>{
   if(!next.leads[id])return false;
   next.leads[id][stage?'stage':'referral']=value;
 });
 if(ownsView){
   if(stage||!changed){
     // My progress redraws only its board so the search and the focused stage menu are kept.
     if($('#progressBoard'))refreshLead(id,stage?'[data-stage]':'[data-referral]');
     else renderPage();
   }
   toast(!changed?'This lead is no longer saved.':stage?'Progress updated by you':'Referral status recorded by you');
 }
}if(e.target.id==='resumeFile'){const f=e.target.files[0];if(!f)return;if(f.size>100000||!f.name.toLowerCase().endsWith('.txt')){toast('Choose a plain-text .txt file under 100 KB.');e.target.value='';return;}const form=e.target.closest('form'),profileId=current;
 const revision=++profileImportRevision;
 const sameProfile=()=>revision===profileImportRevision && current===profileId && form.isConnected && form===$('#profileForm');
 try{
   const sameFile=()=>sameProfile() && e.target.files[0]===f;
   const permitted=await approveImport(sameFile);
   if(!sameFile())return;
   e.target.value='';
   if(!permitted)return;
   const text=await f.text();
   if(!sameProfile())return;
   form.elements.resume.value=text.slice(0,15000);
   toast('Text imported. Save your profile to keep it.');
 }catch{
   if(sameProfile())toast('The file could not be read. Try importing it again.');
 }}});
document.addEventListener('submit',async e=>{
 const form=e.target;
 if(!['profileForm','meetingForm','notesForm'].includes(form.id))return;
 e.preventDefault();
 const values=Object.fromEntries(new FormData(form)),editingId=form.dataset.id;
 if(form.id==='profileForm'){
   const skills=values.skills.split(',').map(s=>s.trim()).filter(Boolean).slice(0,20);
   const {ownsView}=await writeWorkspace(next=>{
     const name=values.name.trim()||next.profile.name;
     next.profile={...next.profile,...values,name,skills,initials:name.split(/\s+/).map(s=>s[0]).slice(0,2).join('')};
     next.onboarded=true;
   });
   if(ownsView){navigate('home',state);toast('Profile saved. Your recommendations are ready.');}
 }else if(form.id==='meetingForm'){
   await saveMeetingPlan(form,values);
 }else{
   const {changed,ownsView}=await writeWorkspace(next=>{
     if(!next.leads[editingId])return false;
     next.leads[editingId].notes=values.notes;
   });
   if(ownsView&&modal.contains(form)&&modal.open){
     if(changed && form.hasAttribute('data-from-role') && view==='progress'){
       refreshConnectedRole(editingId);
       modal.querySelector('[data-action=lead-notes]')?.focus();
       return;
     }
     modal.close();
     if($('#progressBoard')){
       renderProgressBoard();
       ($(`[data-action="lead-notes"][data-id="${CSS.escape(editingId)}"]`)||$('#progressSearch'))?.focus();
     }else renderPage();
     toast(changed?'Note saved':'This lead is no longer saved.');
   }
 }
});
document.addEventListener('change',async e=>{
 if(!e.target.matches('[data-task-toggle]'))return;
 const id=e.target.dataset.taskToggle,completed=e.target.checked;
 const role=e.target.closest('.cr-role');
 const homeLeads=standardHome() && e.target.closest('.task-widget') ? state.leads : null;
 let found,taskOnly=false;
 const {changed,ownsView}=await writeWorkspace(next=>{
   if(role&&!next.tasks.some(task=>task.id===id&&task.sourceLeadId===role.dataset.id))return false;
   const tasks=setTaskCompleted(next.tasks,id,completed);
   found=tasks!==null;
   if(!found||tasks===next.tasks)return false;
   // A write may also pick up changes made in another tab. Rebuild the board in that case.
   const shown=role&&renderedProgress.get($('#progressBoard'));
   if(shown)taskOnly=['leads','tasks','customEvents','contacts'].every(key=>JSON.stringify(next[key])===JSON.stringify(shown[key]));
   next.tasks=tasks;
 });
 if(!ownsView)return;
 if(role && view==='progress'){
   refreshConnectedRole(role.dataset.id,taskOnly);
   const next=modal.querySelector('.cr-follow>.cr-entry input, .cr-follow summary');
   (next??modal.querySelector('.cr-head button'))?.focus();
   return;
 }
 if(homeLeads && standardHome())refreshUpNext(differs(homeLeads,state.leads));
 else{
   renderPage();
   const checkbox=[...document.querySelectorAll('[data-task-toggle]')].find(el=>el.dataset.taskToggle===id);
   (checkbox||$('.task-filters .active')||$('[data-view="tasks"]'))?.focus();
 }
 if(!found)toast('This task is no longer available.');
 else if(!changed)toast(completed?'Task already complete':'Task already open');
 else toast(completed?'Task completed':'Task reopened');
});
modal.addEventListener('cancel',e=>{
 const planner=modal.querySelector('#task-planner');
 if(planner){
   const back=planner.querySelector('[data-plan="cancel"]')||
     (planner.querySelector('.hs-search')&&planner.querySelector('[data-plan="browse"]'));
   if(planner.dataset.saving||back){
     e.preventDefault();
     if(!planner.dataset.saving)back.click();
     return;
   }
 }
 if(modal.querySelector('#leadTaskForm[data-saving]')||leadRemoval?.committing)e.preventDefault();
 else uiVersion++;
});
// Add or edit one of the student's own contacts, then redraw the cards and mind map.
document.addEventListener('submit',async e=>{
 const form=e.target;
 if(form.id!=='contactForm'||!state||!modal.contains(form)||form.dataset.saving)return;
 e.preventDefault();
 const values=Object.fromEntries(new FormData(form)),id=form.dataset.id||'my-contact-'+crypto.randomUUID();
 const note=$('#contactFormError');
 form.dataset.saving='true';
 let result;
 try{
   result=await writeWorkspace(next=>{next.contacts=saveContact(next.contacts,values,id);});
 }catch(error){
   note.textContent=error.message;note.hidden=false;note.scrollIntoView({block:'nearest'});
 }finally{delete form.dataset.saving;}
 if(!result?.ownsView)return;
 modal.close();
 contactsChanged(id);
 toast(form.dataset.id?'Contact updated':'Added to your network');
});
document.addEventListener('submit',async e=>{
 const form=e.target;
 if(!['taskForm','editTaskForm','leadTaskForm'].includes(form.id))return;
 e.preventDefault();
 if(form.dataset.saving || !form.isConnected)return;
 const fromLead=form.id==='leadTaskForm';
 if(fromLead && ((view!=='progress' && !['hissy','journey'].includes(form.dataset.origin) && !(customer && form.dataset.origin==='coach')) || !modal.open || !modal.contains(form)))return;
 const editing=form.id==='editTaskForm',id=editing?form.dataset.id:crypto.randomUUID();
 const values=Object.fromEntries(new FormData(form));
 const errorNotice=fromLead&&$('#leadTaskError');
 const buttons=fromLead?[...modal.querySelectorAll('button'),...form.querySelectorAll('input,select')]:[];
 form.dataset.saving='true';
 pendingTaskForms++;
 if(fromLead){
   errorNotice.textContent='Saving task…';
   errorNotice.tabIndex=-1;
   errorNotice.focus({preventScroll:true});
   for(const control of buttons)control.disabled=true;
 }
 let result;
 try{
   result=await writeWorkspace(next=>{
     if(editing&&!next.tasks.some(task=>task.id===id))return false;
     let sourceId=fromLead ? form.dataset.sourceLeadId : values.sourceLeadId;
     if(fromLead && form.dataset.pendingPosting && values.saveWithTask){
       const posting=JSON.parse(form.dataset.pendingPosting);
       sourceId='posting:'+posting.url;
       next.leads[sourceId]??={type:'job',savedAt:new Date().toISOString(),stage:'Saved',posting};
     }
     if(sourceId){
       if(!Object.hasOwn(next.leads,sourceId))throw Error('This item is no longer saved. Choose another item or add a task without a link.');
       values.sourceLeadId=sourceId;
     }
     next.tasks=saveTask(next.tasks,values,id);
   });
 }catch(error){
   if(fromLead)errorNotice.textContent=error.message;
   else if(form.isConnected)toast(error.message);
 }finally{
   delete form.dataset.saving;
   pendingTaskForms--;
   for(const control of buttons)control.disabled=false;
 }
 if(!result){
   if(fromLead)form.elements.title.focus();
   return;
 }
 if(!result.ownsView)return;
 if(fromLead){
   taskFilter='open';
   await navigate('tasks',state);
   document.querySelector('[data-action="edit-task"][data-id="'+CSS.escape(id)+'"]')?.focus();
   toast('Task added to your To-do list');
   refreshSharedTasks();
   return;
 }
 if(editing){
   if(!modal.contains(form)||!modal.open)return;
   modal.close();
 }else{
   form.reset();taskFilter='open';query='';
 }
 renderPage();
 if(deferredTaskRefresh)refreshSharedTasks();
 if(editing){
   const button=[...document.querySelectorAll('[data-action="edit-task"]')].find(el=>el.dataset.id===id);
   (button||$('#taskForm input[name="title"]'))?.focus();
 }else $('#taskForm input[name="title"]')?.focus();
 toast(!result.changed?'This task is no longer available.':editing?'Task updated':'Task added');
});
// Event dossier: read pasted details, let the student correct them, then save the event.
document.addEventListener('submit',async e=>{
 const form=e.target;
 if(!['eventPasteForm','eventReviewForm'].includes(form.id)||!state||!modal.contains(form))return;
 e.preventDefault();
 const values=Object.fromEntries(new FormData(form));
 if(form.id==='eventPasteForm'){
   pastedEvent={source:values.source,...parseEventText(values.source)};
   openModal('Check the details',reviewForm(pastedEvent),'EVENT DOSSIER');
   return;
 }
 let added;
 try{added=customEvent(values,'my-event-'+crypto.randomUUID());}
 catch(error){const note=$('#eventReviewError');note.textContent=error.message;note.hidden=false;note.scrollIntoView({block:'nearest'});return;}
 const {ownsView}=await writeWorkspace(next=>{next.customEvents=[added,...normalizeCustomEvents(next.customEvents)].slice(0,20);});
 if(!ownsView)return;
 pastedEvent=null;
 openDossier(added.id);
 toast('Dossier ready. Check the details against the organiser’s page.');
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateEventList();});
export async function mountCustomer(id, values, showJobs=false, fetchJobs, lookupPeople, readHistory, readTitles, styleStore, syncRequest, resumeRequest, requestPlan, readWaves, readActivity, readIntel, readCareerHistory, approveFile) {
  const version = ++uiVersion;
  clearResearch();
  configureHistory(readHistory);
  readMatchHistory=readCareerHistory;
  planRequest = networkAIEnabled ? requestPlan : undefined;
  readFeed = fetchJobs;
  searchPeople = lookupPeople;
  feedSearch = {};
  customer = customerProfile(id, values);
  approveCompanyFile = approveFile;
  configureOutlook(customer,readTitles);
  configureWaves(readWaves);
  configureJobContext(readActivity);
  configureHydraIntel(readIntel,employerPreferences(customer));
  configureRoleJourney({profile:customer,resume:()=>state?.resumeText||'',prepare:prepareCollectedJob,
    contacts:job=>conversationStep(job,customer,journeyPeople())});
  configureMarket({readActivity,readIntel,readWaves,readFeed:fetchJobs});
  current = customer.id;
  const latest = await workspace.read(current);
  if (version !== uiVersion) return;
  state = {...latest, profile: customer};
  if(syncRequest){
    const owner=customer;
    cloud=progressSync({id:current,store:workspace,request:syncRequest,
      active:()=>customer===owner&&current===owner.id,
      refresh:()=>{
        state={...workspace.snapshot(current),profile:customer};
        syncOwnRecords();syncDeck();
        if(!modal.open && !document.activeElement?.matches('input,textarea,select,[contenteditable]'))renderPage();
      }
    });
  }
  if(resumeRequest){
    const owner=customer;
    resumeVault=createCareerVault({id:current,store:workspace,request:resumeRequest,
      active:()=>customer===owner&&current===owner.id,
      refresh:()=>{
        state={...workspace.snapshot(current),profile:customer};
        if(!modal.open&&!document.activeElement?.matches('input,textarea,select,[contenteditable]'))renderPage();
      }
    });
  }
  jobTab = hissy.enabled()?'feed':'live';
  networkTab='people';dossierId=null;
  view = showJobs ? 'jobs' : 'home';
  accountHistory=dashboardHistory(window.history,crypto.randomUUID());
  recordRoute(true);
  shell();
  loadAtlas();
  styleRemote = styleStore || null;
  // New customers are invited to the questionnaire once; returning ones get their saved answers.
  if(resumeVault){
    const owner=current,vault=resumeVault;
    const initialProgress=cloud;
    void (async()=>{
      // Avoid simultaneous first-use metadata checkpoints on the same IndexedDB record.
      await initialProgress?.resume();
      if(owner!==current||vault!==resumeVault)return;
      await vault.resume();
      // Keep the first result visible. The questionnaire is opt-in.
    })();
  }else{
    void cloud?.resume();
    if(!showJobs)adoptRemoteStyle();
  }
}
// Only restore entries from this account dashboard mount; a genuine Back from
// the root can still leave the page. Never trap navigation with push-on-pop.
window.addEventListener('popstate',event=>{
  if(!customer||!accountHistory)return;
  const route=accountHistory.read(event.state);
  if(!route)return;
  jobTab=route.jobTab;networkTab=route.networkTab;
  dossierId=route.dossierId&&findEvent(route.dossierId)?route.dossierId:null;
  void navigate(route.view,undefined,true,accountHistory.recall(event.state));
});
if (!$('#account-panel')) {
  landing();
  loadAtlas();
}



document.addEventListener('keydown',e=>{if(!e.target.matches('[data-action="intel-tab"]')||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const i=intelTabs.indexOf(intelTab);intelTab=e.key==='Home'?intelTabs[0]:e.key==='End'?intelTabs.at(-1):intelTabs[(i+(e.key==='ArrowRight'?1:-1)+intelTabs.length)%intelTabs.length];renderPage();document.querySelector('.regional-more')?.setAttribute('open','');document.getElementById('intel-tab-'+intelTab)?.focus({preventScroll:true});});
document.addEventListener('change',async e=>{
 if(e.target.id!=='capitalFile'||!e.target.files.length)return;
 const owner=current, ticket=++importGeneration;
 try{
  const files=await Promise.all([...e.target.files].map(async f=>({name:f.name,bytes:new Uint8Array(await f.arrayBuffer())})));
  const read=await readAny(files);
  let raw=null,lastError=null;
  // Every connections file in the selection is read and combined, so an older export that still
  // has company and job title can fill in a newer one that does not.
  for(const f of read.files){try{raw=mergeConnections(raw||[],readConnections(f.text));}catch(err){lastError=err;}}
  if(!raw)throw lastError||new Error('No Connections.csv found in those files.');
  if(current!==owner||ticket!==importGeneration)return;
  capital={owner,raw,net:capitalNet(raw),error:'',ui:{industry:'',company:'',demo:false}};
  renderPage();toast(`${raw.length} connections read on this device`);
 }catch(err){if(owner!==current||ticket!==importGeneration)return;capital={...capital,error:err.message||'Could not read that file.'};renderPage();}
});
// Mind map startup sequence, drag-to-pan and its corner controls.
const mapMotion=installNetworkMapMotion({document,window:globalThis.window,rerender:()=>{
  // Replay / Reset: draw the map from scratch so it comes back whole and plays its intro.
  const map=$('#contactMap');
  if(!map)return;
  mapExpanded=null;
  const holder=document.createElement('div');
  map.replaceWith(holder);
  holder.outerHTML=networkMap();
}});
// Network maps: search as you type, and save company or job title the student adds.
document.addEventListener('input',e=>{
  if(e.target.id!=='lensSearch'||!state)return;
  lensUi={...lensUi,query:e.target.value};
  const body=$('#lensBody'),net=detailedNet();
  if(body&&net)body.innerHTML=lensBody(buildLens(net,lensUi.lens,lensUi),lensUi,net.now);
});
document.addEventListener('submit',async e=>{
  const form=e.target;
  if(!['lensDetailsForm','lensPasteForm'].includes(form.id)||!state||!capital.net||!modal.contains(form))return;
  e.preventDefault();
  const values=Object.fromEntries(new FormData(form));
  let updates,report='';
  if(form.id==='lensDetailsForm'){
    updates={[form.dataset.key]:{company:values.company,title:values.title}};
  }else{
    const read=parseDetailLines(values.lines,detailedNet().people);
    updates=read.updates;
    const missed=[...read.unmatched,...read.ambiguous];
    if(missed.length)report=`${missed.length} ${missed.length===1?'line was':'lines were'} not matched to one connection: ${missed.slice(0,5).join(', ')}${missed.length>5?'…':''}.`;
    if(!Object.keys(updates).length){openModal('Paste a list of details',pasteDetailsForm(values.lines,report||'No details were found. Use one line per person: name, company, job title.'),'NETWORK MAPS');return;}
  }
  const {ownsView}=await writeWorkspace(next=>{
    const details=normalizeDetails(next.connectionDetails);
    for(const [key,entry] of Object.entries(updates)){
      if(String(entry.company||'').trim()||String(entry.title||'').trim())details[key]=entry;
      else delete details[key];
    }
    next.connectionDetails=normalizeDetails(details);
  });
  if(!ownsView)return;
  modal.close();
  renderPage();
  const count=Object.keys(updates).length;
  toast(`${count===1?'Details saved':`Details saved for ${count} people`}.${report?' '+report:''}`);
});
