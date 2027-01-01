import {accountResumeExists, deviceResume, describeResume, readAccountResume} from '../account/profile-resume.mjs';
import {saveMainResume} from '../account/save-main-resume.mjs';
import {resumeLimit} from '../company-package.mjs';

const byId = id => document.getElementById(id);
const button = (label, run) => {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.onclick = run;
  return element;
};

// One form, one file input and the same opt-in review as the regular workspace.
export function mountProfile({form, owner, client, active, available}) {
  const welcome = byId('profile-welcome'), card = byId('profile-resume');
  const actions = byId('resume-actions'), review = byId('saved-review');
  const start = byId('resume-start'), label = start.querySelector('span');
  const original = label.textContent, invite = start.parentNode;
  const tools = byId('school-tools'), result = byId('review-result'), helpLine = byId('review-help');
  const home = tools.parentNode, after = result.nextSibling, oldHelp = helpLine.textContent;
  const prompt = byId('main-resume'), editor = byId('main-resume-text'), receipt = byId('resume-receipt');
  const save = byId('save-main-resume'), discard = byId('discard-resume'), fileInput = byId('school-file');
  const title = welcome.querySelector('h1'), state = byId('resume-state'), help = byId('resume-explanation');
  const first = form.elements.display_name.value.trim().split(/\s+/)[0];
  title.textContent = first ? 'Hi, ' + first + '!' : 'Let’s get to know you';
  welcome.hidden = false;
  const panel = byId('account-panel');
  panel.classList.add('hissy-profile');
  let current = 0, closed = false, busy = false, deviceOnly = false, parsing = false;
  let summary = [];
  const valid = ticket => !closed && ticket === current && active();

  function showStatus() {
    [state.textContent, help.textContent] = prompt.hidden ? summary : [
      'Your résumé is ready to review',
      'I’ve read the file on this device. Your saved details haven’t changed.'
    ];
    actions.hidden = !prompt.hidden;
  }

  function closeReview() {
    if (!review.hidden) current++;
    review.hidden = true;
    review.replaceChildren();
  }
  async function showSaved(source, trigger) {
    closeReview();
    const ticket = ++current;
    review.hidden = false;
    review.textContent = 'Looking for education and projects…';
    review.focus();
    try {
      const [reader, text] = await Promise.all([
        import('../account/resume-review.mjs'),
        source === 'device' ? deviceResume(owner).then(copy => copy.text) : readAccountResume(client, owner)
      ]);
      if (!valid(ticket)) return;
      if (!text) throw Error('Copy unavailable');
      const sections = reader.sectionsForReview(text);
      reader.showReview(form, review, reader.reviewOptions(sections), field => {
        closeReview();
        if (!field) return trigger.focus();
        byId('profile-options').open = true;
        byId('review-result').textContent = 'Added to your draft. Save your workspace to keep changes.';
        form.elements[field].focus();
      });
      if (!review.querySelector('button')) review.append(button('Close', () => {closeReview(); trigger.focus();}));
    } catch {
      if (!valid(ticket)) return;
      review.textContent = 'We couldn’t open this copy. Your profile hasn’t changed.';
      review.append(button('Check again', () => check(true)));
    }
  }

  async function check(explicit = false) {
    closeReview();
    const ticket = ++current;
    actions.replaceChildren(start);
    label.textContent = 'Choose a résumé';
    card.dataset.state = 'checking';
    summary = ['Checking for saved résumé text…', 'You can keep editing while I check.'];
    showStatus();
    let local, account, timer;
    try {
      local = await Promise.race([deviceResume(owner), new Promise(resolve => {
        timer = setTimeout(resolve, 3000);
      })]);
    } catch { /* An unreadable browser store is not evidence of an empty résumé. */ }
    finally { clearTimeout(timer); }
    if (!valid(ticket)) return;
    deviceOnly = Boolean(local?.paused);
    if (!prompt.hidden) describeSave();
    const paused = local?.paused && !explicit;
    if (client && !paused) {
      try { account = await accountResumeExists(client, owner); } catch { /* Show a retry, never a false empty state. */ }
    }
    if (!valid(ticket)) return;
    const device = local && Boolean(local.text);
    const saved = account || device;
    const uncertain = account === undefined || device === undefined;
    card.dataset.state = saved ? 'saved' : uncertain ? 'unknown' : 'empty';
    summary = describeResume(account, device, paused);
    showStatus();
    function offer(label, source) {
      actions.insertBefore(button(label, event => showSaved(source, event.currentTarget)), start);
    }
    if (account) offer(device ? 'Review account copy' : 'Review saved details', 'account');
    if (device) offer(account ? 'Review browser copy' : 'Review saved details', 'device');
    if (uncertain && client) actions.insertBefore(button(paused ? 'Check account' : 'Try again', () => check(true)), start);
    if (actions.children.length > 2) actions.children[1].classList.add('secondary');
    label.textContent = saved ? 'Use a new file' : 'Choose a résumé';
  }

  function message(text) {
    receipt.textContent = text;
    receipt.hidden = !text;
  }
  function warn(event) {
    event.preventDefault();
    event.returnValue = true;
  }
  function reading(value) {
    parsing = value;
    if (!closed && (parsing || !prompt.hidden)) window.addEventListener('beforeunload', warn);
    else window.removeEventListener('beforeunload', warn);
  }
  function file(value) {
    if (value !== null && (!client || closed || !active())) return;
    message('');
    editor.value = value ?? '';
    prompt.querySelector('details').open = false;
    prompt.hidden = value === null;
    showStatus();
    reading(parsing);
    if (prompt.hidden) return;
    closeReview();
    describeSave();
    prompt.focus();
  }
  function describeSave() {
    byId('resume-notice').textContent = deviceOnly
      ? 'Private sync is paused. Save the extracted text in this browser only, or just use the suggestions below.'
      : 'Save the full text, including contact details, to your private account and this browser. The file stays on your device.';
    save.textContent = deviceOnly ? 'Save in this browser' : 'Save as main résumé';
  }
  function canLeave() {
    if (parsing) {
      message('Still reading your file. Please wait before saving your workspace.');
      tools.open = true;
      fileInput.focus();
      return false;
    }
    if (busy) { prompt.focus(); return false; }
    if (prompt.hidden || confirm('Your résumé text is still a draft. Continue with profile details only?')) return true;
    prompt.focus();
    return false;
  }
  async function commit() {
    if (busy || prompt.hidden || !active()) return;
    const text = editor.value;
    if (!text.trim() || text.length > resumeLimit || text.includes('\0')) {
      message('Review the text before saving. Enter 1 to 20,000 characters.');
      prompt.querySelector('details').open = true;
      editor.focus();
      return;
    }
    const controls = [save, discard, editor, fileInput];
    busy = true;
    for (const item of controls) item.disabled = true;
    message('Saving your résumé…');
    try {
      const outcome = await saveMainResume({owner, text, client, deviceOnly, active:() => !closed && active(),
        replace:() => confirm(deviceOnly ? 'Replace the main résumé text in this browser?' :
          'Replace your saved main résumé text on your account and in this browser?')});
      if (closed || !active()) return;
      if (outcome === 'cancelled') return message('Your saved résumé is unchanged.');
      file(null);
      fileInput.value = '';
      message(outcome === 'account-only' ? 'Saved to your account. The browser copy could not be updated. Check both versions before continuing.' :
        outcome === 'device' ? 'Résumé text saved in this browser. Private sync is paused.' :
          'Main résumé saved. You can now choose which details to add to your profile.');
      check();
      receipt.tabIndex = -1;
      receipt.focus();
    } catch {
      if (!closed && active()) {
        message('Save unconfirmed. Keep this page open and try again. If copies differ, check private sync in Progress.');
        check();
      }
    } finally {
      busy = false;
      if (!closed) for (const item of controls) item.disabled = false;
    }
  }
  function chooseFile() {
    closeReview();
    if (!busy) fileInput.click();
  }

  if (available) {
    card.hidden = false;
    card.append(tools, result);
    save.onclick = commit;
    discard.onclick = () => {
      file(null);
      message('Only the details you choose will be added to your profile when you save your workspace.');
      tools.open = true;
      tools.querySelector('summary').focus();
    };
    helpLine.textContent = 'Choose a file to review your education and projects. You’ll decide whether to save the résumé text.';
    start.setAttribute('aria-describedby', 'resume-explanation');
    start.addEventListener('click', chooseFile);
    check();
  }
  function close() {
    closed = true;
    closeReview();
    file(null);
    save.onclick = discard.onclick = null;
    if (busy) for (const item of [save, discard, editor, fileInput]) item.disabled = false;
    if (available) {
      home.insertBefore(tools, after);
      home.insertBefore(result, after);
      helpLine.textContent = oldHelp;
    }
    panel.classList.remove('hissy-profile');
    welcome.hidden = card.hidden = true;
    title.textContent = state.textContent = help.textContent = '';
    start.removeEventListener('click', chooseFile);
    start.setAttribute('aria-describedby', 'resume-hint');
    label.textContent = original;
    invite.prepend(start);
    actions.replaceChildren();
  }
  return {close, file, canLeave, reading};
}
