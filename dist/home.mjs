import {alexGuide} from './student-start.mjs';

// The worked example and demo link are ordinary HTML even without JavaScript.
// Enhance the link with a short walkthrough. No account or search is loaded.
const sample = document.getElementById('how-it-works');
const guide = sample?.querySelector('[data-guide]');
if (guide) {
  guide.innerHTML = alexGuide({publicPage:true,expanded:false});
  const walkthrough = guide.querySelector('details');
  const show = () => { walkthrough.open = true; };
  document.querySelector('a[href="#how-it-works"]')?.addEventListener('click',show);
  if (location.hash === '#how-it-works') show();
}
