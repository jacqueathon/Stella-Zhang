import {escapeHtml as esc} from './core.mjs';
import {artwork} from './hydra-intel-art.mjs';

// Use the existing Private Eye pose. No employer data is fetched for the guide.
function insightsGuide(){
  return `<div class="insights-guide" role="note">
    <span class="insights-mascot" aria-hidden="true">${artwork('Rocket Lab','noir')}</span>
    <p class="insights-copy"><strong>Psst. Every job ad leaves a trail.</strong>
      Pick a company. I’ll follow the money, check the hiring patterns and find a question worth asking.</p>
  </div>`;
}

// Preserve the existing route keys, including bookmarked secondary views.
export function jobsNav(active, options={}) {
  const tab=([key,label])=>`<button type="button" data-action="jobtab" data-tab="${key}"
    class="${active===key?'active':''}" aria-pressed="${active===key}">${label}</button>`;
  return `<header class="z-jobs">
    <span class="z-mobile">Z2.0ai</span><h1>Jobs &amp; companies</h1>
    <nav class="job-tabs" aria-label="Jobs and research">
      <div>${[['live','My matches'],['feed','Explore jobs'],['companies','Company insights']].map(tab).join('')}</div>
      <div>${options.saved?tab(['saved','Saved jobs']):''}${tab(['jobs','Archive'])}</div>
    </nav>
  </header>${active==='companies'?insightsGuide()+`<hydra-intel-directory hidden${options.company?' employer="'+esc(options.company)+'"':''}></hydra-intel-directory>${options.saved?'<section id="sj-company-actions"></section>':''}`:''}`;
}
