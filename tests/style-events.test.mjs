import test from 'node:test';
import assert from 'node:assert/strict';
import {eventProfile, eventPicks, eventPicksSection, styleFits, linkStyleToEvents} from '../dist/style-events.mjs';
import {styleQuestions, domains, aboutFrom} from '../dist/career-style.mjs';
import {resultsView} from '../dist/career-style-view.mjs';
import {eventRelevance, buildDossier, profileThemes, configureDossier} from '../dist/event-dossier.mjs';
import {researchedEvents} from '../dist/event-data.mjs';
import {profiles} from '../dist/data.mjs';

const [alex, maya] = profiles;
const today = '2026-12-19';
const domainOrder = Object.keys(domains);
const answersFor = (axisPick, strengths) => {
  let turn = 0;
  return Object.fromEntries(styleQuestions.map(question => [question.id,
    question.kind === 'axis' ? 'abcd'[axisPick[question.axis]] : 'abcd'[domainOrder.indexOf(strengths[turn++ % strengths.length])]]));
};
const analyst = answersFor({energy: 3, info: 3, decide: 3, structure: 0}, ['thinking', 'doing', 'thinking']);
const about = aboutFrom({name: 'Maya Chen', email: 'maya@example.com', industries: ['Healthcare & life sciences'], roles: 'Health data analyst'});
const blank = {name: 'Sam', focus: '', skills: [], goal: ''};
const event = id => researchedEvents.find(item => item.id === id);
const health = researchedEvents.find(item => item.themes?.[0] === 'healthcare');

test('the saved profile is untouched and gains nothing until the questionnaire has content', () => {
  assert.equal(eventProfile(maya, null), maya);
  const judged = eventProfile(maya, {about: null, answers: {}});
  assert.deepEqual(judged.styleFits, []);
  assert.deepEqual(judged.industries, []);
  assert.equal(maya.styleFits, undefined);
  assert.equal(maya.industries, undefined);
});

test('target industries and roles from About you raise the matching event', () => {
  assert.ok(health, 'a health care event is in the researched list');
  const before = eventRelevance(health, blank).score;
  const judged = eventProfile(blank, {about, answers: {}});
  assert.deepEqual(judged.industries, ['Healthcare & life sciences']);
  assert.deepEqual(judged.roles, ['Health data analyst']);
  const after = eventRelevance(health, judged);
  assert.ok(after.score > before, `${after.score} should beat ${before}`);
  assert.ok(after.reasons.some(reason => /you listed Healthcare & life sciences as a target industry/.test(reason)), after.reasons.join(' | '));
});

test('kinds of work count only when every question is answered, and for less than a stated focus', () => {
  const partial = Object.fromEntries(Object.entries(analyst).slice(0, 10));
  assert.deepEqual(styleFits(blank, {answers: partial}), []);
  const fits = styleFits(blank, {answers: analyst});
  assert.equal(fits.length, 3);
  assert.ok(fits.some(fit => fit.name === 'Data & business analytics'), fits.map(fit => fit.name).join(', '));
  const judged = eventProfile(blank, {about: null, answers: analyst});
  const data = researchedEvents.find(item => item.themes?.[0] === 'data');
  assert.ok(data, 'a data event is in the researched list');
  const fit = eventRelevance(data, judged);
  assert.ok(fit.score > eventRelevance(data, blank).score);
  assert.ok(fit.reasons.some(reason => /your career style answers point towards /.test(reason)), fit.reasons.join(' | '));
  // The reason names a kind of work the answers really matched.
  assert.ok(fits.some(item => fit.reasons.join(' ').includes(item.name.toLowerCase())), fit.reasons.join(' | '));
  // Several kinds of work pointing at one subject still count once, below a stated focus.
  const themeWeights = Object.fromEntries(profileThemes(judged).map(entry => [entry.theme, entry.weight]));
  assert.ok(Object.values(themeWeights).every(weight => weight <= 1.5), JSON.stringify(themeWeights));
  // A student who states a focus keeps that reason first.
  const stated = eventRelevance(data, eventProfile(maya, {about: null, answers: analyst}));
  assert.match(stated.reasons[0], /your focus is/);
});

test('picks are upcoming, relevant, best first and capped', () => {
  const style = {about, answers: analyst};
  const picks = eventPicks(researchedEvents, blank, style, today);
  assert.ok(picks.length > 0 && picks.length <= 2);
  for (const pick of picks) {
    assert.ok(pick.event.date >= today);
    assert.ok(pick.relevance.score >= 30);
  }
  assert.ok(picks.every((pick, index) => !index || picks[index - 1].relevance.score >= pick.relevance.score));
  assert.deepEqual(eventPicks(researchedEvents, blank, style, '2028-01-01'), []);
  assert.equal(eventPicks(researchedEvents, blank, style, today, 1).length, 1);
  assert.deepEqual(eventPicks(null, blank, style, today), []);
});

test('the results show matching events with a dossier button and escape event text', () => {
  const style = {about, answers: analyst, completedAt: '2026-12-19T12:00:00.000Z'};
  const picks = eventPicks(researchedEvents, maya, style, today);
  const html = resultsView(style, maya, [], eventPicksSection(picks));
  assert.match(html, /Where to meet people who do this work/);
  assert.ok(html.includes(`data-action="event-dossier" data-id="${picks[0].event.id}"`));
  assert.ok(html.indexOf('Where to meet people') > html.indexOf('Kinds of work that fit'));
  assert.ok(html.indexOf('Where to meet people') < html.indexOf('data-action="style-task"'));
  assert.doesNotMatch(resultsView(style, maya, []), /Where to meet people/);
  const hostile = eventPicksSection([{event: {id: 'x"><b>', title: '<img src=x onerror=1>', date: '2027-01-12', city: '<i>Irvine</i>'}, relevance: {score: 50, label: 'Worth a look', reasons: ['<script>']}}]);
  assert.doesNotMatch(hostile, /<img|<script>|<i>Irvine|"><b>/);
  assert.match(eventPicksSection([]), /No upcoming event in the list fits these results yet/);
});

test('once linked, dossiers use the questionnaire as it stands when they are built', () => {
  const plain = buildDossier(health, blank, {today}).relevance.score;
  let style = null;
  linkStyleToEvents(() => style);
  try {
    assert.equal(buildDossier(health, blank, {today}).relevance.score, plain);
    style = {about, answers: analyst};
    const dossier = buildDossier(health, blank, {today});
    assert.ok(dossier.relevance.score > plain);
    assert.ok(dossier.relevance.reasons.some(reason => /target industry/.test(reason)));
    assert.equal(dossier.event.id, health.id);
    assert.equal(blank.industries, undefined);
  } finally {
    configureDossier();
  }
  assert.equal(buildDossier(health, blank, {today}).relevance.score, plain);
});
