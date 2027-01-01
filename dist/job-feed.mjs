import {mountBeta} from './job-beta.mjs';
import {v11Enabled} from './job-reading.mjs';
import {firstStep,jobPath} from './job-path.mjs';
import {historyBadge} from './h1b.mjs';

import {rememberBrief} from './connected-role.mjs';
import {installDetails} from './job-detail.mjs';
import {escapeHtml as esc} from './core.mjs';
import {companyLogo} from './company-logos.mjs';

export const refreshMs = 4 * 60 * 60 * 1000;
const pageSize = 20;
const boards = new Set(['boards.greenhouse.io','job-boards.greenhouse.io','jobs.lever.co','jobs.ashbyhq.com']);
const date = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const when = value => value && Number.isFinite(Date.parse(value)) ? date.format(new Date(value)) : 'Unavailable';

function listingUrl(job) {
  let url;
  try { url = new URL(job?.url); } catch { return ''; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return '';
  const smart = url.host === 'jobs.smartrecruiters.com' && /^\/[\w-]+\/\d+(-[^/]+)?$/.test(url.pathname);
  const workday = /^[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com$/.test(url.host) &&
    /^\/(en-US\/)?[\w-]+\/job\/.+$/.test(url.pathname);
  if (!boards.has(url.host) && !(smart || workday)) return '';
  return url.href;
}

function savedBoardUrl(value){
  try{
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)return '';
    if(['sofi.com','www.sofi.com'].includes(u.host)&&/^\/careers\/job\/\d+\/?$/.test(u.pathname))return u.href;
    if(u.host==='careers.airbnb.com'&&/^\/positions\/\d+\/?$/.test(u.pathname))return u.href;
  }catch{}
  return '';
}

// Both job sources share the same card, but keep their own dates and brief controls.
export function listingHeader(job,bookmark,stamp='Last seen '+when(job.observed)){
  return `${companyLogo(job.employer, job.domain)}
    <div class="feed-copy">
      <span>${esc(job.employer)}</span>
      <h3><button type="button" class="atlas-title">${esc(job.title)}</button></h3>
      <p>${esc(job.location || 'Location not listed')}</p>
      ${historyBadge(job.employer)}
      <small>${esc(stamp)}</small>
    </div>
    <div class="feed-actions">
      ${typeof bookmark==='function'?bookmark(job):''}
    </div>`;
}

// Saved records carry a URL and title, never a trusted catalogue ID.
export function savedListing(job,bookmark) {
  const employer=job.employer||job.company;
  return listing({...job,id:null,employer},bookmark,true);
}

export function listing(job, bookmark, saved=false) {
  const url=listingUrl(job)||(saved?savedBoardUrl(job.url):'');
  if (!url) return '';
  return `<li>${listingHeader(job,bookmark,saved?'Saved job · recheck availability':undefined)}
    <details data-posting="${esc(job.url)}" ${saved?'data-saved-role':''} ${job.id?'data-job="'+esc(job.id)+'"':'class="feed-no-id"'}>
      <summary>Job brief</summary>
      <section class="atlas-job-pair">
        <section class="role-read-status" data-role-state role="status"></section>
        <section data-role-summary></section>
        ${firstStep}
        <div data-role-body>${job.id?'':job.remoteText?'<details><summary>Employer description</summary>'+esc(job.remoteText).replaceAll('\n','<br>')+'</details>':esc(job.title)+' · '+esc(job.location||'Location not listed')}</div>
        ${jobPath(job,`<a class="feed-view" href="${esc(url)}" target="_blank" rel="noopener noreferrer"
          aria-label="${saved?'Check posting':'Apply now'} for ${esc(job.title)} at ${esc(job.employer)} (opens in new tab)">${saved?'Check posting':'Apply now'} ↗</a>`,'',job.id && typeof bookmark==='function')}
      </section>
    </details>
  </li>`;
}

// The account supplies a fresh in-memory search object on every sign-in.
// Only submitted filters and pagination survive navigation between tabs.
export function mountFeed(root, read, searchState = {}, prepareJob, bookmark, onFirstResults) {
  root.innerHTML = `
    <p class="subtitle">Browse collected jobs by location and employer, newest first. For a personalised shortlist, try My matches.</p>
    <form role="search" aria-label="Search collected jobs">
      <label>Role or company<input name="keywords" type="search" maxlength="100" placeholder="e.g. Analyst"></label>
      <label>Area<select name="scope">
        <option value="">Orange County &amp; Los Angeles</option>
        <option value="us">US remote · includes state restrictions</option>
        <option value="ca">Remote · California specified</option>
      </select></label>
      <details class="z-filters"><summary>More filters</summary><div>
      <label>Location<input name="place" type="search" maxlength="80" placeholder="e.g. Irvine"></label>
      <label>Employer<select name="company"><option value="">All employers</option></select></label>
      <label class="feed-history">H-1B history
        <select name="h1b" aria-describedby="history-help">
          <option value="">No restriction</option>
          <option value="new">New employment approvals</option>
          <option value="any">Any H-1B approvals</option>
        </select>
      </label>
      </div><p id="history-help">OC &amp; LA approvals, FY2024–26. Past approvals don’t guarantee sponsorship.</p></details>
      <button type="submit" class="btn">Search</button>
      <button type="reset" class="btn outline">Clear</button>
    </form>

    <div class="feed-bar"><div><strong role="status" tabindex="-1"></strong><p></p></div>
      <button type="button" class="btn outline">Refresh</button></div>
    <ul></ul>
    <div class="feed-pages" hidden><button class="btn outline">Previous</button>
      <span></span><button class="btn outline">Next</button></div>`;
  const form = root.querySelector('form');
  const select = form.elements.company;
  const status = root.querySelector('[role=status]');
  const note = root.querySelector('.feed-bar p');
  const results = root.querySelector('ul');
  function openDossier(event){
    const panel=event.target.closest('.atlas-title')?.closest('li')?.querySelector('details[data-job],details.feed-no-id');
    if(!panel)return;
    panel.open=true;
    panel.querySelector('summary').focus({preventScroll:true});
    panel.querySelector('summary').scrollIntoView({block:'center'});
  }
  results.addEventListener('click',openDossier);
  const pages = root.querySelector('.feed-pages');
  const [prev,next] = pages.querySelectorAll('button');
  let params = searchState.params ?? {keywords:'',place:'',company:'',page_number:1};
  form.elements.scope.value = params.scope || '';
  form.elements.keywords.value = params.keywords;
  form.elements.place.value = params.place;
  form.elements.h1b.value = params.h1b || '';
  const filters=form.querySelector(".z-filters");
  filters.open=!!(params.company||params.place||params.h1b);
  if (params.company) select.add(new Option(params.company,params.company,false,true));
  let stopDetails;
  let request, timer, last = 0, pageCount = 1, disposed = false, loading = false;

  async function update(clear = false, readingId) {
    if (disposed) return;
    request?.abort();
    const controller = request = new AbortController();
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]);
    searchState.params = params;
    loading = true;
    results.setAttribute('aria-busy','true');
    prev.disabled = next.disabled = true;
    clearTimeout(timer);
    if (clear) {
      stopDetails?.();
      stopDetails = undefined;
      results.replaceChildren();
      note.textContent = '';
      pages.hidden = true;
    }
    status.textContent = 'Checking listings…';
    try {
      const {data,error} = await read(params, signal);
      if (controller.signal.aborted) return;
      if (signal.aborted || error || !Array.isArray(data?.rows) || !Array.isArray(data.employers)
          || !Number.isSafeInteger(data.total) || data.total<0) throw Error();
      const {rows,employers,total,updated} = data;
      const count = Math.max(1,Math.ceil(total/pageSize));
      if (params.page_number > count) {
        params = {...params,page_number:count};
        return update(true);
      }
      const selected = select.value;
      select.length = 1;
      for (const name of new Set([...employers,selected].filter(Boolean))) select.add(new Option(name,name));
      select.value = selected;
      const expanded=new Set(Array.from(results.querySelectorAll('details[data-job][open]'),item=>item.dataset.job));
      const focused=document.activeElement?.closest('#job-feed details[data-job]')?.dataset.job;
      stopDetails?.();
      results.innerHTML = rows.map(row=>listing(row,bookmark)).join('');
      const withListing=use=>(id,description)=>{
        // Only rendered listings have passed the employer link allowlist.
        const row=rows.find(job=>String(job?.id)===id);
        const url=listingUrl(row);
        if (!disposed && url) use({
          title:row.title,company:row.employer,url,excerpt:description,
          collected:true,observedLabel:when(row.observed)
        });
      };
      const remember=withListing(job=>rememberBrief(searchState,job));
      // Reuse the detail read for this listing only, never a later overview or a cancelled search.
      const readDetails=async(params,signal)=>{
        const result=await read(params,signal);
        const description=result?.data?.description;
        if(params.listing_id&&!signal.aborted&&!result?.error&&typeof description==='string'&&description.trim()){
          remember(String(params.listing_id),description);
        }
        return result;
      };
      stopDetails=installDetails(results,readDetails,prepareJob&&withListing(prepareJob));
      for (const panel of results.querySelectorAll('details[data-job]')) {
        if (panel.dataset.job===readingId || expanded.has(panel.dataset.job)) panel.open=true;
        if (focused===panel.dataset.job) panel.querySelector('summary').focus({preventScroll:true});
      }
      status.textContent = total ? total.toLocaleString('en-US')+' '+(total===1?'job':'jobs')+' · Newest first' : 'No jobs found. Try clearing the filters.';
      const filtersApplied=[params.company,params.place].filter(Boolean);
      if(filtersApplied.length)status.textContent+=' · '+filtersApplied.join(' · ');
      const applied = params.h1b === 'new' ? 'New employment approvals' : params.h1b === 'any' ? 'Any H-1B approvals' : '';
      if (applied) status.textContent += ' · '+applied;
      note.textContent = (updated ? 'Updated '+when(updated)+' · ' : '')+(params.scope?'Remote listings may have state or time zone restrictions. Check eligibility with the employer.':'Refreshes every 4 hours.');
      pages.hidden = count === 1;
      pageCount = count;
      pages.querySelector('span').textContent = 'Page '+params.page_number+' of '+count;
      onFirstResults?.();
      onFirstResults=undefined;
    } catch {
      if (controller.signal.aborted) return;
      status.textContent = results.children.length ? 'Refresh failed. Showing previous results.' : 'Could not load jobs. Select Refresh to retry.';
    } finally {
      if (!controller.signal.aborted) {
        last = Date.now();
        loading = false;
        results.setAttribute('aria-busy','false');
        prev.disabled = params.page_number === 1;
        next.disabled = params.page_number >= pageCount;
        timer = setTimeout(() => {
          if (!document.hidden) update();
        },refreshMs);
      }
    }
  }
  function search(readingId) {
    params = {...Object.fromEntries(new FormData(form)),page_number:1};
    update(true,readingId);
  }
  if(v11Enabled)read({v11Controls:true}).then(beta=>mountBeta(root,beta,role=>{
    if(!Array.from(select.options).some(o=>o.value===role.employer))
      select.add(new Option(role.employer,role.employer));
    select.value=role.employer;
    form.elements.keywords.value=role.title;
    form.elements.scope.value=form.elements.place.value=form.elements.h1b.value='';
    filters.open=true;
    search(role.id);
  },()=>disposed)).catch(()=>{});
  form.onsubmit = event => { event.preventDefault(); search(); };
  form.onreset = event => {
    event.preventDefault();
    filters.open=false;
    form.elements.scope.value = form.elements.keywords.value = form.elements.place.value = form.elements.h1b.value = select.value = '';
    search();
  };
  root.querySelector('.feed-bar button').onclick = () => update();
  function page(delta) {
    params = {...params,page_number:params.page_number+delta};
    update(true);
    status.focus({preventScroll:true});
    status.scrollIntoView({block:'center'});
  }
  prev.onclick = () => page(-1);
  next.onclick = () => page(1);
  const resume = () => { if (!loading && !document.hidden && Date.now()-last >= refreshMs) update(); };
  document.addEventListener('visibilitychange', resume);
  update();
  return () => {
    results.removeEventListener('click',openDossier);
    disposed = true;
    stopDetails?.();
    request?.abort();
    clearTimeout(timer);
    document.removeEventListener('visibilitychange',resume);
  };
}
