import test from 'node:test';
import assert from 'node:assert/strict';
import {styleQuestions, scoreStyle, matchFamilies, jobFamilies, rolesFor, aboutFrom, normalizePhone, normalizeStyle, describeStyle, axes, domains, targetIndustries, personalityType, personalityInsight, nudgeJobs, nudgePeople} from '../dist/career-style.mjs';
import {styleIntro, questionStep, resultsView, styleCard, displayOrder} from '../dist/career-style-view.mjs';
import {exportWorkspace, readWorkspaceBackup} from '../dist/workspace-backup.mjs';
import {initialState} from '../dist/core.mjs';
import {profiles, jobs} from '../dist/data.mjs';

const [alex, maya, jordan] = profiles;
const domainOrder = Object.keys(domains);
// Builds a full answer set: axis picks 0 (strong plus) to 3 (strong minus) per preference,
// and the strengths chosen in rotation.
const answersFor = (axisPick, strengths) => {
  let turn = 0;
  return Object.fromEntries(styleQuestions.map(question => [question.id,
    question.kind === 'axis' ? 'abcd'[axisPick[question.axis]] : 'abcd'[domainOrder.indexOf(strengths[turn++ % strengths.length])]]));
};
const analyst = answersFor({energy: 3, info: 3, decide: 3, structure: 0}, ['thinking', 'doing', 'thinking']);
const persuader = answersFor({energy: 0, info: 0, decide: 0, structure: 3}, ['influencing', 'relating', 'influencing']);
const helper = answersFor({energy: 1, info: 2, decide: 0, structure: 0}, ['relating', 'doing', 'relating']);

test('sixteen questions cover each preference twice and each strength in every strengths question', () => {
  assert.equal(styleQuestions.length, 16);
  assert.equal(new Set(styleQuestions.map(question => question.id)).size, 16);
  for (const key of Object.keys(axes)) assert.equal(styleQuestions.filter(question => question.axis === key).length, 2, key);
  const strengths = styleQuestions.filter(question => question.kind === 'domain');
  assert.equal(strengths.length, 8);
  for (const question of styleQuestions) {
    assert.equal(question.options.length, 4);
    assert.deepEqual(question.options.map(option => option.key), ['a', 'b', 'c', 'd']);
    if (question.kind === 'axis') assert.deepEqual(question.options.map(option => option.value), [2, 1, -1, -2]);
    else assert.deepEqual(question.options.map(option => option.domain), domainOrder);
    // Every option is shown exactly once, whatever order it is displayed in.
    assert.deepEqual(displayOrder(question, styleQuestions.indexOf(question)).map(option => option.key).sort(), ['a', 'b', 'c', 'd']);
  }
  // The strong "plus" option is not always shown first.
  const firstShown = styleQuestions.filter(question => question.kind === 'axis').map(question => displayOrder(question, styleQuestions.indexOf(question))[0].key);
  assert.ok(new Set(firstShown).size > 1);
});

test('scoring turns answers into four preferences and a strengths mix', () => {
  const result = scoreStyle(analyst);
  assert.equal(result.complete, true);
  assert.deepEqual(result.axes, {energy: -1, info: -1, decide: -1, structure: 1});
  assert.equal(result.letters, 'ISTJ');
  assert.equal(result.topDomains[0], 'thinking');
  assert.ok(Math.abs(Object.values(result.domains).reduce((sum, share) => sum + share, 0) - 1) < 1e-9);
  assert.equal(scoreStyle(persuader).letters, 'ENFP');
  // Mixed answers on a preference are reported as balanced, not forced to a side.
  const mixed = scoreStyle({...analyst, q1: 'a'});
  assert.equal(mixed.axes.energy, 0);
  assert.equal(mixed.letters[0], '·');
  assert.equal(describeStyle(mixed).axes[0].label, 'Balanced');
  // Partial and invalid answers are tolerated.
  const partial = scoreStyle({q1: 'a', q2: 'z', nonsense: 'a'});
  assert.equal(partial.answered, 1);
  assert.equal(partial.complete, false);
  assert.deepEqual(scoreStyle().domains, {doing: 0.25, influencing: 0.25, relating: 0.25, thinking: 0.25});
});

test('different working styles are matched to different kinds of work', () => {
  const top = (answers, profile) => matchFamilies(scoreStyle(answers), profile).slice(0, 3).map(item => item.id);
  const neutral = {focus: 'Career exploration', skills: []};
  assert.deepEqual(top(analyst, neutral).sort(), ['data-analytics', 'engineering', 'finance']);
  assert.equal(top(persuader, neutral)[0], 'sales');
  assert.ok(top(persuader, neutral).includes('marketing-brand'));
  assert.ok(['people', 'customer', 'service', 'operations'].includes(top(helper, neutral)[0]));
  const ranked = matchFamilies(scoreStyle(analyst), neutral);
  assert.equal(ranked.length, jobFamilies.length);
  assert.ok(ranked.every(item => item.score >= 0 && item.score <= 100));
  assert.ok(ranked[0].score - ranked.at(-1).score >= 40, 'scores separate clearly');
  assert.ok(['sales', 'people'].includes(ranked.at(-1).id));
  assert.match(ranked[0].reasons[0], /among your strongest pulls/);
});

test('stated focus and skills nudge the order but do not override style', () => {
  const plain = matchFamilies(scoreStyle(analyst), {focus: 'Career exploration', skills: []});
  const withFocus = matchFamilies(scoreStyle(analyst), jordan);
  const finance = list => list.find(item => item.id === 'finance');
  assert.ok(finance(withFocus).score > finance(plain).score);
  assert.equal(finance(withFocus).stated, true);
  assert.ok(finance(withFocus).skilled.length > 0);
  assert.ok(finance(withFocus).score - finance(withFocus).styleFit <= 9);
  // A persuader with a finance focus still sees people-facing work first.
  assert.notEqual(matchFamilies(scoreStyle(persuader), jordan)[0].id, 'finance');
  assert.equal(matchFamilies(scoreStyle(helper), {focus: '', skills: []}, {roles: 'Recruiter'}).find(item => item.id === 'people').stated, true);
});

test('a stretch note appears only when the work leans the opposite way', () => {
  const forAnalyst = matchFamilies(scoreStyle(analyst), {focus: '', skills: []});
  const sales = forAnalyst.find(item => item.id === 'sales');
  assert.match(sales.stretch, /more outward than you prefer/);
  // Being more extreme in the same direction as the work is not a mismatch.
  assert.equal(forAnalyst.find(item => item.id === 'accounting').stretch, '');
  assert.equal(forAnalyst.find(item => item.id === 'data-analytics').stretch, '');
});

test('each kind of work is described consistently and finds roles already in the app', () => {
  for (const item of jobFamilies) {
    assert.ok(Math.abs(Object.values(item.domains).reduce((sum, share) => sum + share, 0) - 1) < 1e-9, item.id);
    assert.ok(Object.values(item.axes).every(value => value >= -1 && value <= 1));
    assert.equal(item.titles.length, 3);
  }
  const data = jobFamilies.find(item => item.id === 'data-analytics');
  const roles = rolesFor(data, jobs);
  assert.ok(roles.length >= 1 && roles.length <= 3);
  assert.deepEqual(rolesFor(data, []), []);
});

test('personal details saved by the earlier questionnaire still load, with the same checks', () => {
  const about = aboutFrom({name: ' Maya  Chen ', email: 'maya@example.test', phone: '(949) 555-0100', industries: ['Technology', 'Made up', 'Gaming'],
    otherIndustry: 'Sports', roles: 'Data analyst', seeking: 'Internship', linkedin: 'linkedin.com/in/maya-chen/'});
  assert.deepEqual(about, {name: 'Maya Chen', email: 'maya@example.test', phone: '9495550100', industries: ['Technology', 'Gaming'], otherIndustry: 'Sports',
    roles: 'Data analyst', seeking: 'Internship', linkedin: 'https://www.linkedin.com/in/maya-chen'});
  assert.equal(aboutFrom({name: 'A', industries: 'Technology|Startups'}).industries.length, 2);
  assert.equal(normalizePhone('+44 20 7946 0958'), '+442079460958');
  assert.equal(normalizePhone(''), '');
  assert.throws(() => normalizePhone('12'), /7 and 15 digits/);
  assert.throws(() => normalizePhone('call me'), /digits, spaces/);
  assert.throws(() => aboutFrom({name: ''}), /name/);
  assert.throws(() => aboutFrom({name: 'A', email: 'nope'}), /email address/);
  assert.throws(() => aboutFrom({name: 'A', linkedin: 'https://example.com/in/a'}), /LinkedIn profile link/);
  assert.equal(aboutFrom({name: 'A', seeking: 'Anything'}).seeking, '');
  assert.ok(targetIndustries.length >= 12);
});

test('stored questionnaire state is re-checked on read', () => {
  assert.equal(normalizeStyle(null), null);
  const kept = normalizeStyle({about: {name: 'A', phone: 'bad'}, answers: {q1: 'a', q2: 'x', other: 'a'}, completedAt: '2026-12-19T10:00:00.000Z', skippedAt: 'yesterday'});
  assert.deepEqual(kept, {about: null, answers: {q1: 'a'}, completedAt: '', skippedAt: ''});
  const done = normalizeStyle({about: {name: 'A'}, answers: analyst, completedAt: '2026-12-19T10:00:00.000Z'});
  assert.equal(done.completedAt, '2026-12-19T10:00:00.000Z');
  assert.equal(done.about.name, 'A');
});

test('markup escapes what the student typed and offers the right next action', () => {
  const hostile = {about: {name: '<img src=x onerror=alert(1)>', roles: '"><script>alert(2)</script>'}, answers: analyst, completedAt: '2026-12-19T10:00:00.000Z'};
  const style = normalizeStyle(hostile);
  const html = styleIntro('<b>Maya</b>') + resultsView(style, {...maya, skills: ['<u>SQL</u>']}, jobs) + styleCard(style, maya);
  assert.doesNotMatch(html, /<script|<img|<b>Maya|<i>x|<u>SQL/);
  assert.doesNotMatch(html + questionStep(0, {}), /<input|<form|style-about|About you/, 'no personal details are asked for');
  assert.match(styleCard(null, maya), /data-action="style-open"/);
  assert.match(styleCard({answers: {q1: 'a'}, about: {name: 'A'}}, maya), /1 of 16 questions answered[\s\S]*data-action="style-start"/);
  assert.match(styleCard(style, maya), /data-action="style-results"/);
  const first = questionStep(0, {}), answered = questionStep(15, analyst);
  assert.doesNotMatch(first, /style-next/);
  assert.match(answered, /See my results/);
  assert.equal(answered.match(/is-chosen/g).length, 1);
  assert.match(resultsView(style, maya, jobs), /not an MBTI result/);
  assert.match(resultsView(style, maya, jobs), /neither assessment and is not affiliated/);
});

test('a backup keeps questionnaire answers and older backups still restore', () => {
  const state = {...initialState(alex), onboarded: true, style: {about: {name: 'Alex Rivera', phone: '9495550100'}, answers: persuader, completedAt: '2026-12-19T10:00:00.000Z'}};
  const restored = readWorkspaceBackup(exportWorkspace(state), alex).state;
  assert.deepEqual(restored.style.answers, persuader);
  assert.equal(restored.style.about.phone, '9495550100');
  assert.ok(!('style' in readWorkspaceBackup(exportWorkspace({...initialState(alex), onboarded: true}), alex).state));
});

test('every result has one of eight personality types, tied to its strongest strength', () => {
  const names = new Set();
  for (const lead of Object.keys(domains)) for (const energy of [0.6, -0.6]) {
    const type = personalityType({topDomains: [lead], axes: {energy}});
    assert.match(type.name, /^The [A-Z][a-z]+$/);
    assert.ok(type.text.length > 20);
    names.add(type.name);
  }
  assert.equal(names.size, 8);
  const style = normalizeStyle({answers: analyst, completedAt: '2026-12-19T10:00:00.000Z'});
  const html = resultsView(style, maya, jobs), type = personalityType(scoreStyle(analyst));
  assert.ok(html.includes(type.name));
  assert.match(html, /Types of jobs that fit/);
  assert.ok(styleCard(style, maya).includes(type.name));
});

test('the reference copy is made only from a finished questionnaire and carries no answers', () => {
  assert.equal(personalityInsight(null, maya), null);
  assert.equal(personalityInsight({answers: {q1: 'a'}}, maya), null);
  const row = personalityInsight({answers: analyst, completedAt: '2026-12-19T10:00:00.000Z'}, maya);
  assert.deepEqual(Object.keys(row).sort(), ['job_types', 'personality_at', 'personality_scores', 'personality_type']);
  assert.equal(row.job_types.length, 5);
  assert.equal(Object.keys(row.personality_scores).length, 8);
  assert.doesNotMatch(JSON.stringify(row), /q1|SQL/);
});

test('personality only nudges: it breaks ties for jobs and never lifts a match level for people', () => {
  const style = {answers: analyst}, plain = [{id: 'a', title: 'Event host', score: 6}, {id: 'b', title: 'Data analyst', score: 6}, {id: 'c', title: 'Florist', score: 9}];
  assert.deepEqual(nudgeJobs(plain, maya, style).map(job => job.id), ['c', 'b', 'a'], 'a higher skill score stays first');
  assert.equal(nudgeJobs(plain, maya, null), plain);
  const person = (title, points, stale = false) => ({name: title, title, focus: '', priority: {points, reasons: ['x'], stale}});
  const people = [person('Data analyst', 10), person('Data analyst', 21), person('Data analyst', 44), person('Data analyst', 60), person('Data analyst', 0), person('Data analyst', 10, true), person('Florist', 13)];
  const after = nudgePeople(people, maya, style).map(item => item.priority.points);
  assert.deepEqual(after, [13, 21, 44, 63, 0, 10, 13]);
  assert.equal(people[0].priority.points, 10, 'the original list is unchanged');
  assert.match(nudgePeople(people, maya, style)[0].priority.reasons.at(-1), /^Suits your work style · /);
  assert.equal(nudgePeople(people, maya, {answers: {q1: 'a'}}), people);
});
