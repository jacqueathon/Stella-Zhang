// Only this public document opts in. Account pages, the existing demo and
// Standard visitors never import the guest application.
const root = document.documentElement;
const standardTitle = document.title;
const standard = [...document.querySelectorAll('body > :is(.wrap,.skip-link)')];
let pending;
let guest;
let revision = 0;
async function sync() {
  const current = ++revision;
  const enabled = root.dataset.hsTheme === 'hissy';
  if (!enabled && !guest) return;
  if (enabled && !guest) {
    try {
      pending ??= import('./workspace.mjs').then(m => m.mount());
      guest = await pending;
    } catch (error) {
      pending = null;
      console.warn('Guest workspace unavailable. Keeping the public landing page.', error);
      return;
    }
  }
  if (revision !== current) return;
  // Keep the public fallback available until the guest view renders.
  guest.show(enabled);
  for (const element of standard) element.hidden = enabled;
  if (!enabled) document.title = standardTitle;
  if (current > 1) {
    window.scrollTo({top:0, behavior:'instant'});
    (enabled ? guest.picker : document.querySelector('header.wrap hs-theme'))?.shadowRoot?.querySelector('.toggle')?.focus({preventScroll:true});
  }
}
document.addEventListener('hs-appearance', sync);
sync();
