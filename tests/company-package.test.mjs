import test from 'node:test';
import assert from 'node:assert/strict';
import {companyPackages} from '../dist/company-data.mjs';
import {evidence, introStage, knownPeople, messages, nextSteps, normalizePackage, normalizePackages, onlyPast, parseResume, readPosting, resumeText, rolesFor, savePerson, stages, storyFor, tailorResume, terms, termsIn, unlocked} from '../dist/company-package.mjs';
import {companyPage, homeCard, messagesView, personForm} from '../dist/company-view.mjs';
import {readResumeFile, resumeDocx} from '../dist/company-docx.mjs';
import {sampleResumes} from '../dist/company-sample.mjs';
import {profiles} from '../dist/data.mjs';
import {initialState} from '../dist/core.mjs';
import {exportWorkspace, readWorkspaceBackup} from '../dist/workspace-backup.mjs';

const [company] = companyPackages, [alex, maya] = profiles;
const [analyst, production] = company.roles, resume = parseResume(sampleResumes.maya);
const empty = normalizePackage(null);
const met = savePerson(empty, {name: 'Dana Fields', title: 'Analyst', stage: introStage, introTo: 'the production team'}, 'p1');
const ui = extra => ({step: 'network', role: analyst, part: 'informational', base: '', sample: true, editingBase: false, profile: maya, known: [], ...extra});
const words = value => value.replace(/[•\s,]+/g, ' ').trim().split(' ').sort();

test('researched data is complete: sources, four interview parts and three questions to ask in each', () => {
  for (const item of companyPackages) {
    assert.match(item.checked, /^\d{4}-\d{2}-\d{2}$/);
    for (const part of ['leadership', 'vision', 'money', 'products', 'culture']) assert.match(item.research[part].source, /^https:\/\//, part);
    assert.deepEqual(item.interview.map(part => part.id), ['informational', 'behavioral', 'technical', 'culture']);
    for (const part of item.interview) {
      assert.equal(part.ask.length, 3, part.id);
      for (const question of part.questions) {
        assert.ok(['reported', 'guide', 'practice'].includes(question.from));
        if (question.from !== 'practice') assert.match(question.source || '', /^https:\/\//, question.q);
        for (const term of question.terms || []) assert.ok(terms.includes(term), term);
      }
    }
    for (const role of item.roles) {
      assert.match(role.url, /^https:\/\//);
      for (const need of role.requirements) for (const term of need.terms || []) assert.ok(terms.includes(term), term);
    }
  }
});

test('only an agreed introduction counts toward the networking goal', () => {
  assert.equal(unlocked(empty), false);
  let pack = empty;
  for (const stage of stages.slice(0, 3)) {
    pack = savePerson(pack, {name: 'Dana Fields', stage}, 'p1');
    assert.equal(unlocked(pack), false, stage);
  }
  assert.throws(() => savePerson(pack, {name: 'Dana Fields', stage: introStage}, 'p1'), /who they will introduce you to/);
  assert.equal(pack.people.length, 1);
  assert.equal(unlocked(met), true);
  assert.equal(unlocked(savePerson(met, {name: 'Dana Fields', stage: stages[2]}, 'p1')), false);
  assert.throws(() => savePerson(met, {name: ' dana fields '}, 'p2'), /already on this list/);
  assert.throws(() => savePerson(met, {name: ' '}, 'p2'), /Enter the person/);
});

test('Standard prep is independent of introductions and Hissy keeps its existing gate', () => {
  assert.match(companyPage(company, empty, ui({step: 'resumes'})), /companyResumeForm/);
  for (const [step, content] of [['resumes', /companyTailoredForm/], ['interview', /Three questions to ask them/]]) {
    const view = ui({step, base: sampleResumes.maya});
    assert.match(companyPage(company, empty, view), content);
    const hissy = {...view, hissy: true};
    assert.match(companyPage(company, empty, hissy), /LOCKED/);
    assert.doesNotMatch(companyPage(company, empty, hissy), content);
    assert.match(companyPage(company, met, hissy), content);
  }
  assert.match(companyPage(company, empty, ui({step: 'company'})), /Brian Schimpf[\s\S]*Culture/);
  assert.match(homeCard(company, empty), /find your first contact/);
  assert.match(homeCard(company, met), /tailor your first resume/);
});

test('the Standard introduction plan uses the current contacts and the actual To-do steps', () => {
  const tasks = nextSteps(company, '2026-12-30');
  const start = companyPage(company, empty, ui({tasks}));
  for (const task of tasks) assert.ok(start.includes(task.title));
  assert.equal(start.match(/data-action="company-person"/g).length, 1);
  assert.match(start, /Your people at Anduril/);
  assert.doesNotMatch(start, /locked|unlock/i);
  assert.match(start, /0 of 1[\s\S]*<progress value="0" max="1"/);
  const pending = savePerson(empty, {name: 'Dana Fields', stage: stages[2]}, 'p1');
  assert.match(companyPage(company, pending, ui({tasks})), /0 of 1[\s\S]*Dana Fields/);
  const ready = companyPage(company, met, ui({tasks}));
  assert.match(ready, /1 of 1[\s\S]*<progress value="1" max="1"/);
  assert.match(ready, /Dana Fields will introduce you to the production team/);
  assert.doesNotMatch(ready, /now available|unlock/i);
  assert.match(ready, /data-step="resumes">Tailor a résumé/);
  assert.doesNotMatch(start, /Tailor a résumé/);
  const original = companyPage(company, empty, ui({hissy: true}));
  assert.match(original, /START HERE/);
  assert.doesNotMatch(original, /company-plan|<progress/);
});

test('each posting gets its own order, and tailoring never adds or drops a word', () => {
  const one = tailorResume(resume, analyst), two = tailorResume(resume, production);
  assert.ok(one.moved > 0);
  assert.notEqual(resumeText(one.resume), resumeText(two.resume));
  for (const made of [one, two]) assert.deepEqual(words(resumeText(made.resume)), words(resumeText(resume)));
  const first = made => made.resume.sections.find(section => section.title === 'EXPERIENCE').entries[0].bullets[0];
  assert.match(first(one), /dashboard|Python and SQL/);
  const again = tailorResume(one.resume, analyst);
  assert.equal(again.moved, 0, 'tailoring twice changes nothing');
});

test('gaps are reported, not filled', () => {
  const fit = evidence(resume, production);
  const systems = fit.rows.find(row => row.terms.includes('ERP'));
  assert.equal(systems.state, 'gap');
  assert.equal(systems.bullet, '');
  assert.ok(fit.shown > 0 && fit.shown < fit.total);
  const partly = fit.rows.find(row => row.state === 'part');
  assert.ok(!partly || partly.missing.length > 0);
  const only = {requirements: [{text: 'Inventory and quality', kind: 'duty', terms: ['Inventory', 'Quality']}, {text: 'ERP or SQL', kind: 'duty', any: true, terms: ['ERP', 'SQL']}]};
  assert.deepEqual(evidence(resume, only).rows.map(row => [row.state, row.missing]), [['part', ['Quality']], ['shown', ['ERP']]]);
  assert.ok(fit.checks.some(item => /U\.S\. person/.test(item.text)), 'conditions are for the student to check');
  assert.equal(evidence(parseResume(''), analyst).shown, 0);
});

test('short words do not match inside longer ones', () => {
  assert.deepEqual(termsIn('Lived in Costa Mesa as a sophomore'), []);
  assert.deepEqual(termsIn('Studied programming'), []);
  assert.ok(termsIn('Wrote SQL reports').includes('SQL'));
  assert.ok(!termsIn('Used NoSQL stores').includes('SQL'));
});

test('a pasted posting becomes a role, with conditions separated from skills', () => {
  const role = readPosting('Operations Associate', `About the company\nWe build things.\nWhat you'll do\n• Build dashboards for the operations team\n• Improve the inventory process with suppliers\nRequired qualifications\n• 2+ years of experience in operations\n• Strong SQL and Excel\nPreferred qualifications\n- Exposure to an ERP system\nBenefits\n• Free lunch and project outings`, 'my-role-1', '2026-12-21');
  assert.deepEqual(role.requirements.map(item => item.kind), ['duty', 'duty', 'check', 'required', 'preferred']);
  assert.ok(role.requirements[3].terms.includes('SQL') && role.requirements[3].terms.includes('Excel'));
  assert.ok(!role.requirements.some(item => /lunch/.test(item.text)));
  assert.throws(() => readPosting('', 'x'.repeat(200), 'my-role-2'), /job title/);
  assert.throws(() => readPosting('A', 'too short', 'my-role-2'), /whole job description/);
  assert.throws(() => readPosting('A', 'nothing useful here '.repeat(12), 'my-role-2'), /No duties or skills/);
  assert.equal(normalizePackage({roles: [role]}).roles[0].requirements.length, 5);
});

test('past postings come last, and are named as the fallback when nothing is open', () => {
  const roles = rolesFor(company, empty);
  assert.equal(roles.at(-1).status, 'past');
  assert.equal(onlyPast(roles), false);
  const older = {...company, roles: company.roles.filter(role => role.status === 'past')};
  assert.equal(onlyPast(rolesFor(older, empty)), true);
  assert.match(companyPage(older, met, ui({step: 'resumes', role: older.roles[0]})), /No open posting is on file/);
});

test('each interview part shows its own questions, the student\'s stories and three closing questions', () => {
  for (const part of company.interview) {
    const html = companyPage(company, met, ui({step: 'interview', part: part.id, base: sampleResumes.maya}));
    assert.match(html, /Three questions to ask them/);
    for (const question of part.ask) assert.ok(html.includes(question.replaceAll("'", '&#39;')) || html.includes(question), question);
  }
  assert.match(storyFor({terms: ['SQL']}, resume), /Python and SQL/);
  assert.equal(storyFor({terms: ['MRP']}, resume), '');
  assert.equal(storyFor({}, resume), '');
});

test('people already in the app are suggested once, by exact employer', () => {
  const found = knownPeople(company, met, [{name: 'Sam Ortiz', company: 'Anduril Industries, Inc.', title: 'Buyer'}, {name: 'Dana Fields', company: 'Anduril'}, {name: 'Lee Wu', company: 'Andurilla Foods'}], [{name: 'sam ortiz', company: 'Anduril'}]);
  assert.deepEqual(found, [{name: 'Sam Ortiz', title: 'Buyer'}]);
});

test('Word files round-trip, and unreadable files explain themselves', async () => {
  const bytes = resumeDocx(resume);
  const back = parseResume(await readResumeFile('r.docx', bytes));
  assert.equal(resumeText(back).replaceAll('\t', ' ').replace(/• +/g, '• '), resumeText(resume).replaceAll('\t', ' '));
  const odd = parseResume('A & B <x>\n\nEXPERIENCE\nJob "one"\n• Cut cost by 5% & more');
  assert.equal(resumeText(parseResume(await readResumeFile('r.docx', resumeDocx(odd)))).replace(/•\s+/g, '• '), resumeText(odd));
  await assert.rejects(readResumeFile('r.pdf', new Uint8Array([1])), /PDF files cannot be read/);
  await assert.rejects(readResumeFile('r.pages', new Uint8Array([1, 2, 3, 4])), /Word \(\.docx\) or text/);
  await assert.rejects(readResumeFile('r.docx', new Uint8Array([0x50, 0x4b, 3, 4, 9, 9])), Error);
});

test('student text is escaped everywhere', () => {
  const bad = '<img src=x onerror=1>"';
  const pack = savePerson(empty, {name: bad, title: bad, stage: introStage, introTo: bad}, 'p"1');
  const role = {...readPosting(bad, `Duties\n• Use SQL ${bad} for the weekly report\n${'• Build dashboards for the team\n'.repeat(5)}`, 'my-role-x'), note: bad};
  const base = `${bad}\n\nEXPERIENCE\n${bad}\n• Wrote SQL ${bad}`;
  const all = [personForm(company, pack.people[0]), messagesView(company, pack.people[0], {name: bad}), homeCard(company, pack),
    ...['network', 'company', 'resumes', 'interview'].map(step => companyPage(company, {...pack, roles: [role]}, ui({step, role, base, part: 'technical', known: [[{name: `x${bad}`, company: 'Anduril', title: bad}]]})))];
  for (const html of all) assert.doesNotMatch(html, /<img/);
});

test('packages and the main resume survive a backup, and damaged data is ignored', () => {
  const companies = {anduril: {...met, resumes: {[analyst.id]: {text: 'Mine', savedAt: '2026-12-21T10:00:00.000Z'}}}};
  const state = {...initialState(alex), companies, resumeText: 'Main resume'};
  const back = readWorkspaceBackup(exportWorkspace(state, '2026-12-21T10:00:00.000Z'), alex).state;
  assert.deepEqual(back.companies, companies);
  assert.equal(back.resumeText, 'Main resume');
  assert.deepEqual(normalizePackages({anduril: {people: 'x', roles: [null, {id: 'evil', title: 'x'}], resumes: {'../x': {text: 'x'}}}, '__proto__x': {}, a: 7}), {});
  assert.deepEqual(normalizePackages([1]), {});
});

test('drafts use what is known and leave clear blanks for the rest; tasks have real dates', () => {
  assert.match(messages(company, met.people[0], maya).intro, /introducing me to the production team/);
  assert.match(messages(company, null, {}).hello, /\[Name\][\s\S]*\[your degree and university\]/);
  assert.deepEqual(nextSteps(company, '2026-12-30').map(task => task.due), ['2027-01-01', '2027-01-08', '2027-01-02']);
});
