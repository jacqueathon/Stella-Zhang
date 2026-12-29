// Preserve the existing route keys, including bookmarked secondary views.
export function jobsNav(active) {
  const tab=([key,label])=>`<button type="button" data-action="jobtab" data-tab="${key}"
    class="${active===key?'active':''}" aria-pressed="${active===key}">${label}</button>`;
  return `<header class="z-jobs">
    <span class="z-mobile">Z2.0ai</span><h1>Jobs &amp; companies</h1>
    <nav class="job-tabs" aria-label="Jobs and research">
      <div>${[['live','My matches'],['feed','Explore jobs'],['companies','Company insights']].map(tab).join('')}</div>
      <div>${[['package','Target a company'],['jobs','Archive']].map(tab).join('')}</div>
    </nav>
  </header>${active==='companies'?'<hydra-intel-directory hidden></hydra-intel-directory>':''}`;
}
