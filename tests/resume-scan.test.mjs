import test from 'node:test';
import assert from 'node:assert/strict';
import {industries, placeIn, readRange, relevance, resumeInsight, scanResume} from '../dist/account/resume-scan.mjs';
import {maxResumeBytes, pdfLines, readResume} from '../dist/account/resume-file.mjs';
import {installResumeUpload} from '../dist/account/resume-upload.mjs';
import {parseResume} from '../dist/company-package.mjs';
import {resumeDocx} from '../dist/company-docx.mjs';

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

test('experience, top industry, other industries and location come from the resume', () => {
  const scan = scanResume(changer, today);
  assert.equal(scan.years, 5.8);
  assert.equal(scan.topIndustry, 'Hospitality & food service');
  assert.deepEqual(scan.industries.map(item => [item.name, item.months]), [['Hospitality & food service', 47], ['Finance & banking', 23]]);
  assert.equal(scan.location, 'Santa Ana, CA');
  assert.deepEqual(scan.titles, ['Account Administrator', 'Shift Supervisor']);
  assert.equal(scan.phone, '9495550134');
  assert.equal(scan.linkedin, 'https://www.linkedin.com/in/rosa-medina-example');
});

test('overlapping jobs are counted once, and school, volunteering and projects are not work', () => {
  const both = scanResume(`Theo Park\nFullerton, CA | theo@example.com | 714-555-0188\nExperience\nMarketing Coordinator\nLumen Streaming Studio\n01/2023 - Present\n• Ran campaigns for television releases\nPhotographer\nSelf-employed\n06/2022 - 12/2023\n• Shot events and edited photos for clients all year\nProjects\nSite 2010 - 2022`, today);
  assert.equal(both.months, 55);
  assert.equal(both.location, 'Fullerton, CA');
  const none = scanResume(`Sam Lee\nsam.lee@example.com | 949.555.0110\nEducation\nUC Irvine, BA Economics, 2023 – 2027\nCoursework\nStatistics, Econometrics, Corporate Finance and Organizational Behavior\nVolunteer Experience\nBeach Cleanup, Newport Beach, CA\t2024 – 2025`, today);
  assert.equal(none.years, 0);
  assert.equal(none.topIndustry, '');
  assert.deepEqual(resumeInsight(none, {}, 'now').industry_history, []);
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
  assert.match(by['Hospitality & food service'].why, /operations.*carries over to Operations analyst/);
  const design = {career_focus: 'Design & user experience'};
  assert.match(relevance(scan, design).find(row => row.industry.startsWith('Hospitality')).why, /leadership and training/, 'leading people counts anywhere');
  assert.equal(relevance({industries: [{name: 'Legal', months: 6, jobs: 1, areas: ['finance']}]}, design)[0].relevance, 'limited');
  assert.equal(new Set(industries).size, industries.length);
});

test('files that are not a readable resume are explained', () => {
  assert.throws(() => scanResume('  \n ', today), /No readable text/);
  assert.throws(() => scanResume('Minutes of the garden society. '.repeat(12), today), /does not look like a resume/);
});

test('places need a real state and drop street names', () => {
  assert.equal(placeIn('12 Main St Irvine, CA 92617'), 'Irvine, CA');
  assert.equal(placeIn('Long Beach, California'), 'Long Beach, CA');
  assert.equal(placeIn('SQL, Python'), '');
});

test('only PDF and Word files up to 5 MB are opened, and Word files round-trip', async () => {
  const file = (name, bytes, size = bytes.length) => ({name, size, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)});
  await assert.rejects(readResume(file('a.txt', new Uint8Array([65]))), /PDF or Word/);
  await assert.rejects(readResume(file('a.doc', new Uint8Array([65]))), /PDF or Word/);
  await assert.rejects(readResume(file('a.pdf', new Uint8Array([65]), maxResumeBytes + 1)), /5 MB/);
  await assert.rejects(readResume(file('a.docx', new Uint8Array([80, 75, 3, 4, 0]))), /could not be opened/);
  const scan = scanResume(await readResume(file('a.docx', resumeDocx(parseResume(changer)))), today);
  assert.equal(scan.years, 5.8);
  assert.equal(scan.topIndustry, 'Hospitality & food service');
});

test('PDF text is rebuilt into lines, with a tab before right-aligned dates', () => {
  const at = (str, x, y, width) => ({str, width, height: 10, transform: [10, 0, 0, 10, x, y]});
  assert.deepEqual(pdfLines([at('Harbor', 50, 700, 30), at('Bank', 83, 700, 20), at('2020 – 2022', 480, 700.5, 50), at('Analyst', 50, 686, 30), at(' ', 0, 670, 0)]),
    ['Harbor Bank\t2020 – 2022', 'Analyst']);
});

test('the upload field requires a resume only for new accounts and ignores a replaced file', async () => {
  const parts = {'resume-upload': {files: [], value: ''}, 'resume-note': {}};
  const waiting = [];
  const upload = installResumeUpload(id => parts[id], {read: () => new Promise((resolve, reject) => waiting.push({resolve, reject})), today: () => new Date(2026, 11, 29)});
  upload.reset(true);
  assert.equal(parts['resume-upload'].required, true);
  assert.equal(await upload.details({}), null);
  parts['resume-upload'].files = [{name: 'old.pdf'}]; parts['resume-upload'].onchange();
  parts['resume-upload'].files = [{name: 'new.pdf'}]; parts['resume-upload'].onchange();
  waiting[1].resolve(changer);
  waiting[0].reject(new Error('late failure'));
  const row = await upload.details({career_focus: 'Data & analytics'});
  assert.equal(row.years_experience, 5.8);
  assert.match(parts['resume-note'].textContent, /new\.pdf is ready/);
  assert.doesNotMatch(parts['resume-note'].textContent, /5\.8|Hospitality/, 'details are not shown');
  parts['resume-upload'].onchange();
  waiting[2].reject(new Error('That PDF could not be read.'));
  assert.equal(await upload.details({}), null);
  assert.match(parts['resume-note'].textContent, /could not be read/);
  upload.reset(false);
  assert.equal(await upload.details({}), undefined);
});
