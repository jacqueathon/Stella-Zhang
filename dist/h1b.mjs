// One lazy, shared request per dashboard. No job, profile or search-credit data is sent.
import {escapeHtml} from './core.mjs';
let session;

export function configureHistory(read) {
  session = read ? {read} : undefined;
  if (!read || customElements.get('atlas-h1b')) return;
  customElements.define('atlas-h1b', class extends HTMLElement {
    async connectedCallback() {
      const owner = session;
      if (!owner) return;
      const now = Date.now();
      if (!owner.pending || now >= owner.expires) {
        owner.expires = now + 4 * 3600000;
        owner.pending = Promise.resolve().then(owner.read).then(indexHistory).catch(() => {
          owner.expires = 0;
          return null;
        });
      }
      const index = await owner.pending;
      if (owner !== session || !this.isConnected) return;
      this.innerHTML = historyContent(index, this.dataset.employer);
    }
  });
}

export function historyBadge(company) {
  if (!session) return '';
  return `<atlas-h1b data-employer="${escapeHtml(company)}">Checking H-1B history…</atlas-h1b>`;
}

const normalise = value => value.trim().toLowerCase();
export function indexHistory({data,error}) {
  if (error || !Array.isArray(data) || !data.length) throw Error('History unavailable');
  const map = new Map();
  for (const row of data) {
    const {employer,fy,approvals,new_employment} = row;
    if (!employer || ![fy,approvals,new_employment].every(Number.isSafeInteger) ||
        fy < 2024 || fy > 2026 || new_employment < 0 || approvals < new_employment) throw Error('Invalid history');
    const key = normalise(employer);
    const years = map.get(key) || [];
    if (years.some(y => y.fy === fy)) throw Error('Duplicate year');
    years.push(row);
    map.set(key,years);
  }
  return map;
}

export function historyContent(index, company) {
  if (!index) return '<div class="h1b-offline">H-1B history unavailable</div>';
  const years = index.get(normalise(company)) || [];
  const total = years.reduce((n,y) => n+y.approvals,0);
  const initial = years.reduce((n,y) => n+y.new_employment,0);
  const count = n => n + (n === 1 ? ' approval' : ' approvals');
  const label = !years.length ? 'No regional match' : count(total) + ' · '+initial+' for new employment';
  const breakdown = years.map(y => `<li>FY${y.fy} · ${count(y.approvals)}, ${y.new_employment} for new employment</li>`).join('');
  return `<details class="h1b-history ${initial ? 'h1b-new' : total ? 'h1b-other' : ''}">
    <summary>H-1B history · ${label}</summary>
    <div class="h1b-info">
      <strong>${escapeHtml(company)} · FY2024–2026</strong>
      ${years.length ? `<ul>${breakdown}</ul>New employment is included in the total. Other approvals can include extensions and transfers.`
        : 'No matching petitioner was found in our regional records. This employer may still offer sponsorship.'}
      <div>Source: USCIS H-1B Employer Data Hub mirror. Coverage is partial and based on petitioner addresses in Orange and Los Angeles counties. Job locations may differ.</div>
      <div>Past approvals do not confirm sponsorship for this role. Check the posting or ask the employer.</div>
    </div>
  </details>`;
}
