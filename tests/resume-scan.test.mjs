import test from 'node:test';
import assert from 'node:assert/strict';
import {industries, readRange, relevance, scanResume} from '../dist/account/resume-scan.mjs';
const today = '2026-12-29';
const contactLine = 'rosa.medina@example.com | (949) 555-0134 | linkedin.com/in/rosa-medina-example';
const changer = `Rosa Medina\n${contactLine}
EDUCATION
University of California, Irvine\tAug 2026 – Jun 2027
MS Business Analytics
PROFESSIONAL EXPERIENCE
Harbor Coast Bank – Santa Ana, CA\tAugust 2024 – June 2026
Account Administrator
• Reconciled 400 loan accounts and found the cause of credit risk errors
Blue Lantern Restaurant – Orange, CA\tSeptember 2020 – July 2024
Shift Supervisor
• Led a team of 9 servers and tracked kitchen inventory
VOLUNTEER EXPERIENCE
Beach Cleanup\t2015 – 2020
SKILLS
Excel, SQL`;
const months = (line, now = today) => { const range = readRange(line, now); return range && range.end - range.start + 1; };

test('work dates are read in the ways people write them', () => {
  assert.equal(months('Bank\tAugust 2024 – June 2026'), 23);
  assert.equal(months('01/2023 - Present'), 48);
  assert.equal(months("Jun '20 – Feb '22"), 21);
  assert.equal(months('(2012 - 2020)'), 96);
  assert.equal(months('September – December 2024'), 4);
  assert.equal(months('Summer 2025'), 3);
  assert.equal(months('2024 – 2024'), 12);
  assert.equal(readRange('Led 2020 people to 2021', today), null);
  assert.equal(readRange('June 2026 – May 2025', today), null, 'an end before the start is ignored');
  assert.equal(readRange('Call 949-555-0134', today), null);
});

test('experience, top industry, other industries and titles come from the resume', () => {
  const scan = scanResume(changer, today);
  assert.equal(scan.years, 5.8);
  assert.equal(scan.topIndustry, 'Hospitality & food service');
  assert.deepEqual(scan.industries.map(item => [item.name, item.months]), [['Hospitality & food service', 47], ['Finance & banking', 23]]);
  assert.doesNotMatch(JSON.stringify(scan), /Santa Ana|949|linkedin|example.com|Rosa/);
  assert.deepEqual(scan.titles, ['Account Administrator', 'Shift Supervisor']);
  assert.deepEqual(Object.keys(scan).sort(), ['industries','jobs','months','titles','topIndustry','years']);
});

test('overlapping jobs are counted once, and school, volunteering and projects are not work', () => {
  const both = scanResume(`Theo Park\nFullerton, CA | theo@example.com | 714-555-0188\nExperience\nMarketing Coordinator\nLumen Streaming Studio\n01/2023 - Present\n• Ran campaigns for television releases\nPhotographer\nSelf-employed\n06/2022 - 12/2023\n• Shot events and edited photos for clients all year\nProjects\nSite 2010 - 2022`, today);
  assert.equal(both.months, 55);
  assert.deepEqual(both.titles,['Marketing Coordinator']);
  const none = scanResume(`Sam Lee\nsam.lee@example.com | 949.555.0110\nEducation\nUC Irvine, BA Economics, 2023 – 2027\nCoursework\nStatistics, Econometrics, Corporate Finance and Organizational Behavior\nVolunteer Experience\nBeach Cleanup, Newport Beach, CA\t2024 – 2025`, today);
  assert.equal(none.years, 0);
  assert.equal(none.topIndustry, '');
  assert.deepEqual(relevance(none), []);
});

test('names above their dates are matched to the right job when there are no bullets', () => {
  const table = scanResume(`Elena Cruz\nelena@example.com | 657-555-0199 | Anaheim, CA\nRelevant Experience\nClinic Assistant\nSunrise Medical Clinic, Anaheim, CA\nMar 2022 – Feb 2025\nCashier\nCorner Retail Store, Anaheim, CA\nJun '20 – Feb '22\nEducation\nFullerton College, AA Business, 2019 – 2022`, today);
  assert.deepEqual(table.industries.map(item => item.name), ['Healthcare & life sciences', 'Consumer & retail']);
  assert.deepEqual(table.titles, ['Clinic Assistant', 'Cashier']);
});

test('past industries are explained against the direction the student gave', () => {
  const scan = scanResume(changer, today);
  const rows = relevance(scan, {industries: 'Banking, healthcare', career_focus: 'Operations & supply chain', target_roles: 'Operations analyst'});
  const by = Object.fromEntries(rows.map(row => [row.industry, row]));
  assert.equal(by['Finance & banking'].relevance, 'direct');
  assert.equal(by['Hospitality & food service'].relevance, 'transferable');
  assert.match(by['Hospitality & food service'].why, /operations/);
  const design = {career_focus: 'Design & user experience'};
  assert.match(relevance(scan, design).find(row => row.industry.startsWith('Hospitality')).why, /leadership and training/, 'leading people counts anywhere');
  assert.equal(relevance({industries: [{name: 'Legal', months: 6, jobs: 1, areas: ['finance']}]}, design)[0].relevance, 'limited');
  assert.equal(new Set(industries).size, industries.length);
});


test('empty or ambiguous dates cannot hold up the ordinary education and projects review', () => {
  for (const sample of ['', 'Projects\nJune 2024 – June 2025', 'Education\nUniversity 2011-2015', 'No work yet 2021-2025', 'Experience\nConsultant 2035-2040']) {
    assert.equal(scanResume(sample, today).jobs, 0);
  }
});

test('ignore contact fields, markup and undated jobs in the inferred title list', () => {
  const sample = 'Experience\nAnalyst x@sample.test | <b>Developer</b> | Lead linkedin.com/in/gg | Manager 9495551234 | Director https://test.org | Oct 2020 - Jan 2021';
  const scan = scanResume(sample, today);
  assert.equal(scan.months, 4);
  assert.deepEqual(scan.titles, []);
});

test('dated marketing executive role is available without personal details or employers',()=>{
  const result=scanResume('Professional Experience\nSenior Marketing Communications Executive | Example Bank | Jan 2023 - Dec 2025\n• Managed social media campaigns',today);
  assert.deepEqual(result.titles,['Senior Marketing Communications Executive']);
});
