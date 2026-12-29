// The Upload Resume field on the profile form. Reads the file on this device and hands the
// form a row of career details to save. The details are not shown on the page.
import {readResume} from './resume-file.mjs';
import {scanResume, resumeInsight} from './resume-scan.mjs';

export function installResumeUpload(byId, {read = readResume, today = () => new Date()} = {}) {
  const input = byId('resume-upload'), note = byId('resume-note');
  let scan = null, reading = null, turn = 0, needed = false;
  const say = (message, failed = false) => { note.textContent = message; note.className = failed ? 'field-help resume-failed' : 'field-help'; };
  input.onchange = () => {
    const file = input.files?.[0], mine = ++turn;
    scan = null; reading = null;
    if (!file) { say(''); return; }
    say('Reading your resume…');
    reading = (async () => {
      try {
        const now = today(), local = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
        const result = scanResume(await read(file), local);
        if (mine !== turn) return;
        scan = result;
        say(`${file.name} is ready. Save your workspace to finish.`);
      } catch (error) {
        if (mine !== turn) return;
        input.value = '';
        say(error.message, true);
      }
    })();
  };
  return {
    // required: true for a new account.
    reset(required = false) {
      turn++;
      scan = null; reading = null; needed = required;
      input.value = '';
      input.required = required;
      say('');
    },
    // The row to save, undefined when an existing customer added no file, or null when a
    // new customer still has to add one.
    async details(profile) {
      await reading;
      if (scan) return resumeInsight(scan, profile, today().toISOString());
      return needed ? null : undefined;
    }
  };
}
