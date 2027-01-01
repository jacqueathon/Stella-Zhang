// Connects the company package page to the dashboard. app.mjs passes in what it needs,
// so the dashboard file itself changes in only a few places.
import {companyPackages} from './company-data.mjs';
import {nextSteps, normalizePackage, readPosting, resumeLimit, parseResume, rolesFor, savePerson, unlocked} from './company-package.mjs';
import {companyHeading, companyPage, ensureCompanyStyles, homeCard, messagesView, personForm, postingForm} from './company-view.mjs';
import {readResumeFile, resumeDocx} from './company-docx.mjs';
import {verifyResume} from './resume-integrity.mjs';
import {sampleResumes} from './company-sample.mjs';

const company = companyPackages[0];
export function createCompanyPackages(host) {
  let ui = {}, owner = null;
  const doc = host.document, $ = selector => doc.querySelector(selector);
  const isHissy = () => doc.documentElement.dataset.hsTheme === 'hissy';
  const mine = () => { const id = host.owner(); if (owner !== id) { owner = id; ui = {step: 'network', role: '', part: 'informational', editingBase: false}; } return ui; };
  const state = () => host.state(), pack = (from = state()) => normalizePackage(from?.companies?.[company.id]);
  const base = () => String(state()?.resumeText || '').slice(0, resumeLimit);
  const role = (current = pack()) => { const roles = rolesFor(company, current); return roles.find(item => item.id === mine().role) || roles[0]; };
  const redraw = focus => { host.refresh(); if (focus) $(focus)?.focus({preventScroll: false}); };
  const save = change => host.write(next => { next.companies = {...next.companies, [company.id]: change(pack(next))}; });
  const fail = (selector, error) => { const note = $(selector); if (note) { note.textContent = error.message; note.hidden = false; } };
  const copy = async (value, done) => { try { await host.clipboard().writeText(value); host.toast(done); } catch { host.toast('Copying is blocked here. Select the text and copy it.'); } };

  const canExport = value => { const result=verifyResume(base(),value); if(!result.verified) host.toast('Not source-verified. Update your main resume with only true evidence, then tailor again.'); return result.verified; };
  const actions = {
    open() { mine(); host.open(); },
    step(button) { mine().step = button.dataset.step; delete ui.draft; redraw('.company-steps [aria-current]'); },
    part(button) { mine().part = button.dataset.part; redraw('.company-parts .active'); },
    role(button) { mine().role = button.dataset.id; redraw('.company-role.active'); },
    person(button) { const person = pack().people.find(item => item.id === button.dataset.id); host.openModal(person ? `Update ${person.name}` : 'Add a person', personForm(company, person), `${company.short} network`.toUpperCase()); },
    async 'person-remove'(button) { const {ownsView} = await save(now => ({...now, people: now.people.filter(person => person.id !== button.dataset.id)})); if (ownsView) { host.modal.close(); redraw(); host.toast('Person removed'); } },
    async known(button) {
      try { const {ownsView} = await save(now => savePerson(now, {name: button.dataset.name, title: button.dataset.title}, `person-${crypto.randomUUID()}`)); if (ownsView) { redraw(); host.toast(`Added to your ${company.short} list`); } } catch (error) { host.toast(error.message); }
    },
    message(button) { const person = pack().people.find(item => item.id === button.dataset.id); if (person) host.openModal(`Messages for ${person.name}`, messagesView(company, person, state().profile), 'DRAFTS TO EDIT'); },
    async tasks() {
      let added = 0;
      const {ownsView} = await host.write(next => { added = 0; for (const task of nextSteps(company, host.today())) if (!next.tasks.some(item => item.title === task.title)) { next.tasks = host.saveTask(next.tasks, task, crypto.randomUUID()); added++; } });
      if (ownsView) host.toast(added ? `${added} ${added === 1 ? 'step' : 'steps'} added to To-do` : 'These steps are already in To-do');
    },
    posting() { host.openModal('Add a posting', postingForm(), company.name.toUpperCase()); },
    async 'posting-remove'(button) {
      const id = button.dataset.id, {ownsView} = await save(now => { const {[id]: gone, ...resumes} = now.resumes; return {...now, resumes, roles: now.roles.filter(item => item.id !== id)}; });
      if (ownsView) { mine().role = ''; redraw('.company-role.active'); host.toast('Posting and its resume removed'); host.syncResume?.(false); }
    },
    base() { mine().editingBase = true; redraw('#companyResumeForm textarea'); },
    'base-close'() { mine().editingBase = false; redraw('#companyTailoredForm textarea'); },
    sample() { const box = $('#companyResumeForm textarea'), sample = sampleResumes[state().profile.id]; if (box && sample) { box.value = sample; box.focus(); } },
    async retailor() { const id = role().id, {ownsView} = await save(now => { const {[id]: gone, ...resumes} = now.resumes; return {...now, resumes}; }); if (ownsView) { redraw('#companyTailoredForm textarea'); host.toast('Tailored again from your main resume'); host.syncResume?.(false); } },
    'copy-resume'() { const box = $('#companyTailoredForm textarea'); if (box && canExport(box.value)) copy(box.value, 'Resume text copied'); },
    'copy-ask'(button) { const part = company.interview.find(item => item.id === button.dataset.part); if (part) copy(part.ask.map((item, index) => `${index + 1}. ${item}`).join('\n'), 'Questions copied'); },
    docx() {
      const box = $('#companyTailoredForm textarea'); if (!box || !canExport(box.value)) return;
      const name = [state().profile.name, 'resume', company.short, role().title].join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 110);
      host.download(resumeDocx(parseResume(box.value)), `${name}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      host.toast('Word file downloaded. Check it fits one page.');
    },
  };
  const forms = {
    async companyPersonForm(form, values) {
      const id = form.dataset.id || `person-${crypto.randomUUID()}`, gated = isHissy() && !unlocked(pack());
      try {
        const {ownsView} = await save(now => savePerson(now, values, id));
        if (!ownsView) return;
        host.modal.close(); redraw();
        host.toast(gated && unlocked(pack()) ? 'Resumes and interview prep are open' : 'Saved');
      } catch (error) { fail('#companyPersonError', error); }
    },
    async companyPostingForm(form, values) {
      try {
        const added = readPosting(values.title, values.posting, `my-role-${crypto.randomUUID()}`, host.today());
        const {ownsView} = await save(now => { if (now.roles.length >= 20) throw new Error('You can keep up to 20 postings. Remove one to add another.'); return {...now, roles: [added, ...now.roles]}; });
        if (!ownsView) return;
        mine().role = added.id; host.modal.close(); redraw('.company-role.active'); host.toast('Posting added'); host.syncResume?.(false);
      } catch (error) { fail('#companyPostingError', error); }
    },
    async companyResumeForm(form, values) {
      const parsed = parseResume(values.resume);
      if (!parsed.sections.some(section => section.entries.some(entry => entry.bullets.length))) return fail('#companyResumeError', new Error('No bullet points were found. Keep the section headings, such as EXPERIENCE, and start each bullet with • or -.'));
      const {ownsView} = await host.write(next => { next.resumeText = String(values.resume).slice(0, resumeLimit); });
      if (ownsView) { mine().editingBase = false; redraw('.company-role.active'); host.toast('Main resume saved'); host.syncResume?.(true); }
    },
    async companyTailoredForm(form, values) {
      const id = form.dataset.role, {ownsView} = await save(now => ({...now, resumes: {...now.resumes, [id]: {text: String(values.resume).slice(0, resumeLimit), savedAt: new Date().toISOString()}}}));
      if (ownsView) { redraw('#companyTailoredForm button[type=submit]'); host.toast(verifyResume(base(),values.resume).verified?'Source-verified version saved':'Unverified draft saved. Export requires source verification.'); host.syncResume?.(true); }
    },
  };

  // Attached the first time the page or home card is drawn, after the dashboard's own listeners.
  let installed = false, importRevision = 0;
  function install() {
    if (installed) return;
    installed = true;
    ensureCompanyStyles(doc);
    doc.addEventListener('hs-appearance', () => {
      const header = $('.company-head');
      if (!header) return;
      const view = mine();
      if (view.step === 'network') return host.refresh();
      if (unlocked(pack())) {
        header.innerHTML = companyHeading(company, isHissy());
        return;
      }
      // Hissy still gates prep. Keep unsaved text across a round trip to that theme.
      const editor = $('.company-body textarea[name=resume]');
      if (editor && editor.value !== editor.defaultValue) view.draft = {id: editor.form.id, text: editor.value};
      host.refresh();
      if (view.draft && !isHissy()) {
        const box = $(`#${view.draft.id} textarea`);
        if (box) { box.value = view.draft.text; box.dispatchEvent(new Event('input', {bubbles: true})); }
        delete view.draft;
      }
    });
    doc.addEventListener('click', event => {
      const button = event.target.closest?.('[data-action^="company-"]');
      if (button && state()) actions[button.dataset.action.slice(8)]?.(button);
    });
    doc.addEventListener('submit', async event => {
      const form = event.target;
      if (!Object.hasOwn(forms, form.id) || !state()) return;
      event.preventDefault();
      if (form.dataset.saving) return;
      form.dataset.saving = 'true';
      try { await forms[form.id](form, Object.fromEntries(new FormData(form))); } finally { delete form.dataset.saving; }
    });
    doc.addEventListener('input', event => {
      if (!event.target.matches('#companyTailoredForm textarea') || !state()) return;
      const note=$('[data-resume-integrity]'), result=verifyResume(base(),event.target.value);
      if(note)note.textContent=(result.verified?'Source-verified: ':'Not source-verified: ')+result.reason;
    });
    doc.addEventListener('change', async event => {
      if (event.target.id !== 'companyResumeFile' || !event.target.files.length) return;
      const file = event.target.files[0], box = $('#companyResumeForm textarea');
      const ownerId = host.owner(), revision = ++importRevision;
      const sameEditor = () => revision === importRevision && box?.isConnected && ownerId === host.owner();
      try {
        if (file.size > 5e6 || !/\.(docx|txt)$/i.test(file.name)) {
          event.target.value = '';
          throw new Error('Choose a Word (.docx) or text (.txt) file up to 5 MB.');
        }
        const sameFile = () => sameEditor() && event.target.files[0] === file;
        const permitted = await host.approveImport(sameFile);
        if (!sameFile()) return;
        event.target.value = '';
        if (!permitted) return;
        const read = await readResumeFile(file.name, new Uint8Array(await file.arrayBuffer()));
        if (sameEditor()) { box.value = read.slice(0, resumeLimit); host.toast('File read on this device. Check it, then save.'); }
      } catch (error) { if (sameEditor()) fail('#companyResumeError', error); }
    });
  }

  return {
    page() {
      install();
      const current = pack(), view = {...mine(), hissy: isHissy()};
      if (view.step === 'network') {
        view.known = host.known();
        if (!view.hissy) view.tasks = nextSteps(company, host.today());
      } else if (view.step !== 'company') {
        view.role = role(current);
        view.base = base();
        if (view.step === 'resumes') {
          view.sample = Boolean(sampleResumes[state().profile.id]);
          view.vaultPanel = host.resumeVaultPanel?.();
        }
      }
      return companyPage(company, current, view);
    },
    card() { install(); return homeCard(company, pack()); },
  };
}

