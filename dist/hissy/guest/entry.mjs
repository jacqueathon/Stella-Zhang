// Both public themes use the same guest navigation. Keep the static header
// and links usable if the workspace script or its stylesheet fails to load.
const standardTitle = document.title;
const landing = document.querySelector('main.wrap');
const footer = document.querySelector('footer.wrap');

async function start() {
  const {mount} = await import('./workspace.mjs');
  const guest = await mount(landing, show => {
    landing.hidden = footer.hidden = !show;
    if (show) document.title = standardTitle;
  });
  guest.show();
  document.querySelector('header.wrap').hidden = true;
  document.querySelector('body > .skip-link').hidden = true;
  document.addEventListener('hs-appearance', () => {
    guest.show();
    window.scrollTo({top:0, behavior:'instant'});
    guest.picker.shadowRoot?.querySelector('.toggle')?.focus({preventScroll:true});
  });
}

start().catch(error => console.warn('Guest workspace unavailable. Keeping the public landing page.', error));
