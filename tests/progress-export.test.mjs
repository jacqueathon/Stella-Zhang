import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState} from '../dist/core.mjs';
import {profiles} from '../dist/data.mjs';
import {readWorkspaceBackup} from '../dist/workspace-backup.mjs';
import {zipEntries} from '../dist/zip.mjs';
import {parsePdfReport} from '../dist/restore-pdf.mjs';
import {exportOptions, progressReport, reportHtml, progressFile} from '../dist/progress-export.mjs';

const day = '2026-11-15';
const savedAt = '2026-11-14T12:00:00.000Z';
const resolve = id => id === 'contact' ? {name:'Zoë & 李', title:'Analyst', company:'Winter Labs'} : undefined;
function sample() {
  const state = initialState(profiles[0]);
  state.profile.resume = 'private resume';
  state.drafts.contact = {connection:'unsent draft'};
  state.leads = {
    posting:{type:'job', stage:'Waiting', savedAt, application:'Interviewing',
      posting:{title:'Designer', company:'Finch', url:'https://example.org'}, notes:'Ask <script> & confirm'},
    contact:{type:'person', stage:'Saved', savedAt, referral:'Advice received'},
    missing:{type:'event', stage:'Completed', savedAt, notes:'Keep this next step'}
  };
  state.tasks = [{id:'t', title:'=1+2', priority:'High', due:day, completed:true, createdAt:savedAt}];
  state.meetings = [{id:'m', person:'Mira', topic:'Coffee', date:'', status:'Idea only'}];
  return state;
}

test('export buttons name the format and describe how to get or restore the file', () => {
  const html = exportOptions();
  const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g);
  assert.equal(buttons.length, 3);
  for (const [format, label, detail] of [
    ['pdf', 'PDF report', 'Save as PDF'],
    ['xlsx', 'Excel workbook', 'Saved items'],
    ['json', 'JSON backup', 'restore later']
  ]) {
    const button = buttons.find(b => b.includes(`data-format="${format}"`));
    assert.ok(button?.includes('data-action="export-format"'));
    assert.ok(button.includes(`aria-labelledby="export-${format}-label"`));
    assert.ok(button.includes(`id="export-${format}-label">${label}</strong>`));
    assert.ok(button.includes(`aria-describedby="export-${format}"`));
    assert.ok(button.includes(`id="export-${format}"`) && button.includes(detail));
  }
});

test('reports resolve saved items, preserve unavailable leads and leave private workspace data out', () => {
  const state = sample(), original = structuredClone(state);
  const html = reportHtml(progressReport(state, resolve, day));
  for (const text of ['Designer', 'Interviewing', 'Zoë &amp; 李', 'Advice received', 'Keep this next step',
    'Ask &lt;script&gt; &amp; confirm', '=1+2', 'High', 'Completed', 'Coffee', 'Mira', day]) {
    assert.ok(html.includes(text), text);
  }
  assert.doesNotMatch(html, /<script>|private resume|unsent draft/);
  assert.deepEqual(state, original);
});

test('PDF imports recognise current and previous progress reports and reject unrelated headings', () => {
  const html = reportHtml(progressReport(sample(), resolve, day));
  const masthead = html.match(/<header><small>([^<]+)<\/small>/)[1].replaceAll('&nbsp;', '\u00a0');
  assert.equal(masthead.replace(/\s+/g, ' '), 'HYDRASTACK / CAREER WORKSPACE');
  const blocks = ['Progress report', 'Mira · ' + day, 'Saved items 0', 'Tasks 1',
    'Follow up', 'Open · High priority · Due ' + day, 'Conversation plans 0'];
  const parsed = parsePdfReport([masthead, ...blocks]);
  assert.deepEqual(parsed.tasks, [{title:'Follow up', status:'Open', priority:'High', due:day}]);
  assert.deepEqual(parsePdfReport(['HYDRASTACK / CAREER ATLAS', ...blocks]), parsed);
  assert.throws(() => parsePdfReport(['HYDRASTACK / CAREER', ...blocks]), /HydraStack progress report/);
});

test('a new profile can export an empty, dated report', () => {
  const html = reportHtml(progressReport(initialState(profiles[0]), resolve, day));
  assert.match(html, /No saved items/);
  assert.match(html, /No tasks/);
  assert.match(html, /No conversation plans/);
  assert.doesNotMatch(html, /undefined|null/);
});

test('JSON retains the original filename, draft and restorable backup schema', async () => {
  const state = sample();
  state.onboarded = true;
  const {blob, name} = progressFile('json', state, resolve, day);
  assert.equal(name, `hydra-stack-${state.profile.id}-progress.json`);
  assert.equal(blob.type, 'application/json');
  const json = await blob.text();
  assert.deepEqual(JSON.parse(json).state, state);
  assert.equal(readWorkspaceBackup(json, state.profile).state.drafts.contact.connection, 'unsent draft');
});

test('Excel contains four worksheet parts, escaped text, and no executable formulas', async () => {
  const {blob, name} = progressFile('xlsx', sample(), resolve, day);
  assert.ok(name.endsWith('.xlsx'));
  assert.equal(blob.type, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const sheets = zipEntries(bytes).filter(entry => entry.name.startsWith('xl/worksheets/'));
  assert.equal(sheets.length, 4);
  // The workbook stores uncompressed UTF-8 XML.
  const contents = new TextDecoder().decode(bytes);
  for (const text of ['Saved items', 'Tasks', 'Conversations', 'Zoë &amp; 李', 'Interviewing', 'Ask &lt;script&gt;', 'Coffee', '=1+2']) {
    assert.ok(contents.includes(text), text);
  }
  assert.doesNotMatch(contents, /<f[ >]|private resume|unsent draft/);
});
