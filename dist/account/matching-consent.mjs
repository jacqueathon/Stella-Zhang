// Bump together with the published notice and database checks.
export const matchingNoticeVersion = '2027-01-01.2';

// No file or file metadata is passed to this dialog or to the receipt writer.
export function askResumePermission({demo = false, record, current}) {
  if (!current() || (!demo && !record)) return false;
  const dialog = document.createElement('dialog');
  dialog.id = 'resume-consent';
  dialog.setAttribute('aria-labelledby', 'resume-question');
  dialog.setAttribute('aria-describedby', 'resume-purpose');
  dialog.innerHTML = `
    <div class="permission-hero">
      <img src="/hissy/profile.svg" alt="Hissy holding a résumé" width="208" height="95">
      <p>Let me know if it’s OK</p>
    </div>
    <div class="permission-body">
      <h2 id="resume-question">Consent to résumé processing</h2>
      <p id="resume-purpose">With your consent, HydraStack will extract the text on this device for your review. ${demo
        ? 'The demo stores information in this browser. Please use a sample résumé.'
        : 'The original file remains on your device. Saved text syncs to your account unless you pause private career sync.'}</p>
      <label class="permission-line"><input type="checkbox" id="resume-permission" autocomplete="off" required autofocus>
        <span>I consent to HydraStack using my résumé information and questionnaire responses to match me with relevant job opportunities.</span>
      </label>
      <p class="permission-note">${demo ? '' : 'We record your consent even if you choose not to save the text. '}<a href="/terms/#matching" target="_blank" rel="noopener">How we use your information</a></p>
      <p role="alert" hidden></p>
      <div class="permission-actions">
        <button type="button" id="resume-cancel">Cancel</button>
        <button type="button" id="resume-continue" disabled>Continue</button>
      </div>
    </div>`;
  const checkbox = dialog.querySelector('#resume-permission');
  const next = dialog.querySelector('#resume-continue');
  const error = dialog.querySelector('[role="alert"]');
  let approved = false;
  return new Promise(resolve => {
    dialog.onclose = () => {
      dialog.remove();
      resolve(approved && current());
    };
    dialog.querySelector('#resume-cancel').onclick = () => dialog.close();
    dialog.onclick = event => {
      if (event.target !== dialog) return;
      const {left, right, top, bottom} = dialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
    };
    checkbox.onchange = () => { next.disabled = !checkbox.checked; };
    next.onclick = async () => {
      if (!dialog.open || !checkbox.checked || checkbox.disabled) return;
      if (!current()) return dialog.close();
      error.hidden = true;
      checkbox.disabled = next.disabled = true;
      next.textContent = 'Please wait…';
      try {
        if (!demo) await record();
        if (!dialog.open) return;
        approved = current();
        dialog.close();
      } catch {
        if (!dialog.open || !current()) return dialog.close();
        error.textContent = 'HydraStack could not confirm your consent. Your file remains unread. Please try again or cancel.';
        error.hidden = false;
        checkbox.disabled = next.disabled = false;
        next.textContent = 'Try again';
        next.focus();
      }
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}
