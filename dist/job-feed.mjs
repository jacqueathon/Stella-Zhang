import {installDetails} from './job-detail.mjs';
import {escapeHtml as esc} from './core.mjs';
import {companyLogo} from './company-logos.mjs';

export const refreshMs = 4 * 60 * 60 * 1000;
const pageSize = 20;
const boards = new Set(['boards.greenhouse.io','job-boards.greenhouse.io','jobs.lever.co','jobs.ashbyhq.com']);
const date = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const when = value => value && Number.isFinite(Date.parse(value)) ? date.format(new Date(value)) : 'Unavailable';

export function listing(job) {
  let url;
  try { url = new URL(job.url); } catch { return ''; }
  if (url.protocol !== 'https:' || url.username || url.password || !boards.has(url.host)) return '';
  return `<li>${companyLogo(job.employer, job.domain)}
    <div class="feed-copy">
      <span>${esc(job.employer)}</span>
      <h3>${esc(job.title)}</h3>
      <p>${esc(job.location || 'Location not listed')}</p>
      <small>Last seen ${when(job.observed)}</small>
    </div>
    <a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer"
      aria-label="View ${esc(job.title)} at ${esc(job.employer)} (opens in new tab)">View job ↗</a>
    ${job.id ? `<details data-job="${esc(job.id)}"><summary>Job details <span class="detail-hint">· Skills, pay and description</span></summary><div></div></details>` : ''}
  </li>`;
}

export function mountFeed(root, read) {
  root.innerHTML = `
    <form role="search" aria-label="Search collected jobs">
      <label>Role or company<input name="keywords" type="search" maxlength="100" placeholder="e.g. Analyst"></label>
      <label>Location<input name="place" type="search" maxlength="80" placeholder="e.g. Irvine"></label>
      <label>Employer<select name="company"><option value="">All employers</option></select></label>
      <button type="submit" class="btn">Search</button>
      <button type="reset" class="btn outline">Clear</button>
    </form>
    <div class="feed-bar"><div><strong role="status"></strong><p></p></div>
      <button type="button" class="btn outline">Refresh</button></div>
    <ul></ul>
    <div class="feed-pages" hidden><button class="btn outline">Previous</button>
      <span></span><button class="btn outline">Next</button></div>`;
  const form = root.querySelector('form');
  const select = form.elements.company;
  const status = root.querySelector('[role=status]');
  const note = root.querySelector('.feed-bar p');
  const results = root.querySelector('ul');
  const pages = root.querySelector('.feed-pages');
  const [prev,next] = pages.querySelectorAll('button');
  let params = {keywords:'',place:'',company:'',page_number:1};
  let stopDetails;
  let request, timer, last = 0, disposed = false;

  async function update(clear = false) {
    if (disposed) return;
    request?.abort();
    const controller = request = new AbortController();
    clearTimeout(timer);
    if (clear) {
      results.replaceChildren();
      note.textContent = '';
      pages.hidden = true;
    }
    status.textContent = 'Checking listings…';
    try {
      const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]);
      const {data,error} = await read(params, signal);
      if (controller.signal.aborted) return;
      if (error || !Array.isArray(data?.rows)) throw Error();
      const {rows,employers,total,updated} = data;
      const count = Math.max(1,Math.ceil(total/pageSize));
      if (params.page_number > count) {
        params.page_number = count;
        return update(true);
      }
      const selected = select.value;
      select.length = 1;
      for (const name of new Set([...employers,selected].filter(Boolean))) select.add(new Option(name,name));
      select.value = selected;
      stopDetails?.();
      stopDetails=installDetails(results,read);
      results.innerHTML = rows.map(listing).join('');
      status.textContent = total ? total.toLocaleString('en-US')+' '+(total===1?'job':'jobs')+' · Newest first' : 'No jobs found. Try clearing the filters.';
      note.textContent = 'Latest observation: '+when(updated)+' · Refreshes every 4 hours. Check availability with the employer.';
      pages.hidden = count === 1;
      prev.disabled = params.page_number === 1;
      next.disabled = params.page_number === count;
      pages.querySelector('span').textContent = 'Page '+params.page_number+' of '+count;
      last = Date.now();
    } catch {
      if (controller.signal.aborted) return;
      status.textContent = results.children.length ? 'Refresh failed. Showing previous results.' : 'Could not load jobs. Select Refresh to retry.';
    } finally {
      if (!controller.signal.aborted) timer = setTimeout(() => {
        if (!document.hidden) update();
      },refreshMs);
    }
  }
  function search() {
    params = {...Object.fromEntries(new FormData(form)),page_number:1};
    update(true);
  }
  form.onsubmit = event => { event.preventDefault(); search(); };
  form.onreset = () => setTimeout(search, 0);
  root.querySelector('.feed-bar button').onclick = () => update();
  function page(delta) {
    params = {...params,page_number:params.page_number+delta};
    update(true);
    root.scrollIntoView({block:'start'});
  }
  prev.onclick = () => page(-1);
  next.onclick = () => page(1);
  const resume = () => { if (!document.hidden && Date.now()-last >= refreshMs) update(); };
  document.addEventListener('visibilitychange', resume);
  update();
  return () => {
    disposed = true;
    stopDetails?.();
    request?.abort();
    clearTimeout(timer);
    document.removeEventListener('visibilitychange',resume);
  };
}
