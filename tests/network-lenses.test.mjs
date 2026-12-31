import test from 'node:test';
import assert from 'node:assert/strict';
import {readConnections, buildNetwork, demoConnections} from '../dist/social-capital.mjs';
import {lenses, buildLens, lensLayout, lensSize, personType, personTypes, functionOf, connectedEra, eras, matchesFilters, detailKey, normalizeDetails,
  applyDetails, coverage, parseDetailLines, mergeConnections, addContactRows, targetGaps, maxGroups, hasCompany, hasTitle} from '../dist/network-lenses.mjs';
import {lensSection, detailsForm, pasteDetailsForm, exportGuide} from '../dist/network-lenses-view.mjs';
import {renderCapital} from '../dist/social-capital-view.mjs';
import {exportWorkspace, readWorkspaceBackup} from '../dist/workspace-backup.mjs';
import {initialState} from '../dist/core.mjs';
import {profiles} from '../dist/data.mjs';

const NOW = Date.parse('2026-12-19T12:00:00Z');
const net = buildNetwork(demoConnections(NOW), NOW);
const ui = {lens: 'company', group: '', query: '', hiring: false, recent: false};
const before = `Notes:\n"Some email addresses are missing."\n\nFirst Name,Last Name,URL,Email Address,Company,Position,Connected On
Dana,Whitfield,https://www.linkedin.com/in/dana-whitfield-demo,,"Blizzard Entertainment",Senior Technical Recruiter,12 Oct 2026
Leo,Ferraro,https://www.linkedin.com/in/leo-ferraro-demo,,Riot Games,Director of Analytics,14 Jun 2024
Tara,Quinn,https://www.linkedin.com/in/tara-quinn-demo,,UC Irvine,MSBA Student,05 Nov 2026`;
const after = `Notes:\n"From 20 December 2026 the export no longer includes company or title."\n\nFirst Name,Last Name,URL,Connected On
Dana,Whitfield,https://www.linkedin.com/in/dana-whitfield-demo,12 Oct 2026
Leo,Ferraro,https://www.linkedin.com/in/leo-ferraro-demo/,14 Jun 2024
Tara,Quinn,https://www.linkedin.com/in/tara-quinn-demo,05 Nov 2026
Jon,Okafor,https://www.linkedin.com/in/jon-okafor-demo,17 Dec 2026`;

test('people are sorted into the requested types, including students and recruiters', () => {
  const type = (title, sen = 1) => personType({title, sen});
  assert.equal(type('Senior Technical Recruiter', 2), 'Recruiters & talent');
  assert.equal(type('MSBA Student'), 'Students & interns');
  assert.equal(type('Marketing Intern'), 'Students & interns');
  assert.equal(type('Chief Executive Officer', 5), 'C-suite & founders');
  assert.equal(type('VP of Operations', 4), 'Directors & VPs');
  assert.equal(type('Director of Analytics', 3), 'Directors & VPs');
  assert.equal(type('Finance Manager', 2), 'Managers');
  assert.equal(type('Senior Data Analyst', 2), 'Senior specialists');
  assert.equal(type('Data Analyst'), 'Early career');
  assert.equal(type('Professor', 2), 'Academics');
  assert.equal(type('No title listed'), 'Role not known');
  assert.ok(net.people.every(person => personTypes.includes(personType(person))));
});

test('job titles map to the kind of work, and dates to how fresh a connection is', () => {
  const work = title => functionOf({title});
  assert.equal(work('Talent Acquisition Partner'), 'Recruiting & HR');
  assert.equal(work('Senior Data Analyst'), 'Data & analytics');
  assert.equal(work('Process Engineer'), 'Engineering & IT');
  assert.equal(work('Brand Director'), 'Marketing & communications');
  assert.equal(work('Portfolio Analyst'), 'Data & analytics');
  assert.equal(work('Wealth Advisor'), 'Finance & accounting');
  assert.equal(work('Managing Director'), 'General management');
  assert.equal(work('Barista'), 'Other roles');
  assert.equal(work(''), 'Role not known');
  const months = count => ({date: new Date(NOW - count * 2629800000)});
  assert.deepEqual([6, 24, 60, 100].map(count => connectedEra(months(count), NOW)), eras.slice(0, 4));
  assert.equal(connectedEra({date: null}, NOW), 'Date not known');
});

test('each map groups everyone exactly once and caps the number of bubbles', () => {
  for (const lens of lenses) {
    const view = buildLens(net, lens.id, ui);
    assert.equal(view.groups.reduce((sum, group) => sum + group.count, 0), net.people.length, lens.id);
    assert.ok(view.groups.length >= 3 && view.groups.length <= maxGroups, `${lens.id}: ${view.groups.length}`);
    assert.equal(new Set(view.groups.map(group => group.key)).size, view.groups.length);
    assert.ok(view.insight.length > 10);
  }
  const company = buildLens(net, 'company', ui);
  assert.equal(company.groups[0].name, 'American Honda Motor Co.');
  assert.match(company.insight, /largest cluster is American Honda Motor Co\. \(3 people\)\. You know a recruiter at \d+ compan/);
  const other = company.groups.find(group => group.key === '__other');
  assert.ok(other.merged >= 2 && /other companies/.test(other.name));
  assert.equal(company.groups.at(-1).name, 'Company not known');
  // Type of person keeps a fixed, meaningful order, whatever the counts.
  const typeNames = buildLens(net, 'type', ui).groups.map(group => group.name);
  assert.deepEqual(typeNames, personTypes.filter(name => typeNames.includes(name)));
  const recruiters = buildLens(net, 'type', ui).groups.find(group => group.name === 'Recruiters & talent');
  assert.equal(recruiters.count, 6);
  assert.match(recruiters.advice, /Recruiters know which teams are hiring/);
  assert.ok(recruiters.breakdown.length >= 2 && recruiters.breakdown.every(row => row.count >= 1));
});

test('filters narrow every map the same way', () => {
  const hiring = buildLens(net, 'industry', {...ui, hiring: true});
  assert.ok(hiring.shown < hiring.total && hiring.groups.every(group => group.people.every(person => person.hire)));
  const recent = buildLens(net, 'company', {...ui, recent: true});
  assert.ok(recent.groups.every(group => group.people.every(person => matchesFilters(person, {recent: true}, NOW))));
  assert.equal(buildLens(net, 'company', {...ui, query: 'HONDA'}).shown, 3);
  const none = buildLens(net, 'company', {...ui, query: 'zzzz'});
  assert.equal(none.groups.length, 0);
  assert.equal(none.insight, 'No connections match these filters.');
});

test('bubbles stay inside the map and do not overlap, on one ring or two', () => {
  for (const lens of ['type', 'company', 'function']) {
    const {nodes, center} = lensLayout(buildLens(net, lens, ui).groups);
    for (const node of nodes) {
      assert.ok(node.x - node.size / 2 >= 0 && node.x + node.size / 2 <= lensSize.width && node.y - node.size / 2 >= 0 && node.y + node.size / 2 <= lensSize.height, `${lens} ${node.group.name}`);
      assert.ok(Math.hypot(node.x - center.x, node.y - center.y) > node.size / 2 + 32, 'clear of the centre');
    }
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      // Checked at the narrowest desktop width the panel is drawn at (about 0.6 of the layout space).
      const distance = Math.hypot((nodes[i].x - nodes[j].x) * 0.6, (nodes[i].y - nodes[j].y) * 0.6);
      assert.ok(distance >= (nodes[i].size + nodes[j].size) / 2 - 2, `${lens}: ${nodes[i].group.name} overlaps ${nodes[j].group.name}`);
    }
  }
});

test('an export without company or title is recognised and still mapped by date', () => {
  const thin = buildNetwork(readConnections(after), NOW);
  assert.deepEqual(coverage(thin.people), {total: 4, company: 0, title: 0, bare: true});
  assert.equal(buildLens(thin, 'company', ui).groups[0].name, 'Company not known');
  assert.match(buildLens(thin, 'type', ui).insight, /Add a company or job title/);
  assert.ok(buildLens(thin, 'era', ui).groups.length >= 2);
  const html = lensSection(thin, ui);
  assert.match(html, /From 20 December 2026 LinkedIn’s export lists only/);
  assert.match(html, /known for <strong>0 of 4<\/strong>/);
  assert.doesNotMatch(lensSection(thin, {...ui, lens: 'era'}), /lens-coverage/);
  assert.equal(coverage(net.people).bare, false);
});

test('details the student adds place people on the maps', () => {
  const thin = buildNetwork(readConnections(after), NOW);
  const jon = thin.people.find(person => person.name === 'Jon Okafor');
  assert.equal(detailKey(jon), 'linkedin.com/in/jon-okafor-demo');
  assert.equal(detailKey({name: 'No Link', url: ''}), 'name:no link');
  assert.equal(detailKey({name: 'X', url: 'https://example.com/in/x'}), 'name:x');
  const details = normalizeDetails({[detailKey(jon)]: {company: ' Accenture ', title: 'Managing Director'}, 'bad key': {company: 'x'}, 'name:empty': {company: '', title: ''}, 'name:arr': []});
  assert.deepEqual(details, {'linkedin.com/in/jon-okafor-demo': {company: 'Accenture', title: 'Managing Director'}});
  const filled = buildNetwork(applyDetails(thin.people, details), NOW);
  const added = filled.people.find(person => person.name === 'Jon Okafor');
  assert.deepEqual([added.company, added.ind, personType(added), added.url], ['Accenture', 'Consulting', 'Directors & VPs', jon.url]);
  assert.deepEqual(coverage(filled.people), {total: 4, company: 1, title: 1, bare: false});
  assert.equal(filled.people.length, 4);
  // Applying no details changes nothing a map depends on.
  const same = buildNetwork(applyDetails(net.people, {}), NOW);
  assert.deepEqual(buildLens(same, 'company', ui).groups.map(group => [group.name, group.count]), buildLens(net, 'company', ui).groups.map(group => [group.name, group.count]));
  assert.deepEqual(normalizeDetails(null), {});
});

test('a pasted list is matched by name and reports lines it cannot place', () => {
  const thin = buildNetwork(readConnections(after + '\nJon,Okafor,,01 Jan 2026'), NOW);
  const {updates, unmatched, ambiguous} = parseDetailLines('Name\tCompany\tTitle\nDana Whitfield\tBlizzard Entertainment\tSenior Technical Recruiter\n"Leo Ferraro", Riot Games, Director, Analytics\nNobody Here, Acme, CEO\njon okafor, Accenture, MD\nTara Quinn\n', thin.people);
  assert.deepEqual(updates, {
    'linkedin.com/in/dana-whitfield-demo': {company: 'Blizzard Entertainment', title: 'Senior Technical Recruiter'},
    'linkedin.com/in/leo-ferraro-demo': {company: 'Riot Games', title: 'Director, Analytics'}});
  assert.deepEqual(unmatched, ['Nobody Here']);
  assert.deepEqual(ambiguous, ['jon okafor'], 'two people with the same name are not guessed between');
});

test('an older full export and a newer one combine into one list', () => {
  const merged = mergeConnections(readConnections(after), readConnections(before));
  assert.equal(merged.length, 4);
  const combined = buildNetwork(merged, NOW);
  assert.deepEqual(coverage(combined.people), {total: 4, company: 3, title: 3, bare: false});
  assert.equal(combined.people.find(person => person.name === 'Leo Ferraro').company, 'Riot Games', 'a trailing slash in the profile link still matches');
  assert.equal(mergeConnections(readConnections(before), readConnections(before)).length, 3);
  assert.deepEqual(mergeConnections([], null), []);
});

test('target companies with no connections are pointed out', () => {
  const jobs = [{company: 'Chipotle'}, {company: 'Anduril'}, {company: 'Nowhere Corp'}, {company: 'Nowhere Corp'}, {company: 'Second Gap Inc.'}];
  assert.deepEqual(targetGaps(net, jobs), ['Nowhere Corp', 'Second Gap Inc.']);
  assert.deepEqual(targetGaps(net, []), []);
});

test('markup escapes imported and typed text, and Social Capital includes the maps only when asked', () => {
  const bad = buildNetwork(readConnections('First Name,Last Name,URL,Company,Position,Connected On\n<img src=x>,Z,javascript:alert(1),"<b>Acme</b>",<i>Analyst</i>,01 Jan 2026'), NOW);
  const html = lensSection(bad, {...ui, group: '<b>Acme</b>'}) + lensSection(bad, {...ui, query: '"><script>'}) + detailsForm(bad.people[0]) + pasteDetailsForm('<script>x</script>', '<u>report</u>');
  assert.doesNotMatch(html, /<img src=x>|<b>Acme|<i>Analyst|<script>|<u>report|href="javascript/);
  assert.match(html, /data-action="lens-edit"/);
  assert.ok(hasCompany(bad.people[0]) && hasTitle(bad.people[0]));
  const capital = {net, ui: {industry: '', company: '', demo: true}};
  assert.doesNotMatch(renderCapital(capital), /networkLenses/);
  assert.match(renderCapital({...capital, lens: ui}), /id="networkLenses"/);
  assert.match(renderCapital({net: null, ui: {}, lens: ui}), /How to get your LinkedIn connections file/);
  assert.match(exportGuide(), /Get a copy of your data/);
});

test('a backup keeps added details and older backups still restore', () => {
  const profile = profiles[0];
  const details = {'linkedin.com/in/jon-okafor-demo': {company: 'Accenture', title: 'Managing Director'}};
  const restored = readWorkspaceBackup(exportWorkspace({...initialState(profile), onboarded: true, connectionDetails: details}), profile).state;
  assert.deepEqual(restored.connectionDetails, details);
  assert.ok(!('connectionDetails' in readWorkspaceBackup(exportWorkspace({...initialState(profile), onboarded: true}), profile).state));
});

test('manual and imported rows with the same profile count once, preserving session boundaries', () => {
  const imported={first:'Liz',last:'Jones',company:'',title:'',url:'https://www.linkedin.com/in/liz-jones/',date:null};
  const manual={...imported,company:'Zoox',title:'Engineer',url:'https://linkedin.com/in/liz-jones'};
  const second={...manual,company:'Rivian',url:''};
  const together=addContactRows([imported],[manual,second]);
  assert.equal(together.length,2);
  assert.equal(together[0].company,'Zoox');
  assert.equal(together[0].url,imported.url);
  assert.equal(together[1].company,'Rivian');
  assert.equal(imported.company,'');
  assert.equal(manual.url,'https://linkedin.com/in/liz-jones');
  assert.deepEqual(targetGaps(buildNetwork(together),[{company:'Zoox, Inc.'},{company:'Rivian Labs'}]),['Rivian Labs']);
});
