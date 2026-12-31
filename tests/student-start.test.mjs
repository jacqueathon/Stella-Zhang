import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {alexGuide, alexTask, startHere} from '../dist/student-start.mjs';
import {sampleResumes} from '../dist/company-sample.mjs';
const publicPage = readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');

test('both themes show a real, dated role example before account creation', () => {
  const hero=publicPage.split('id="product"')[0];
  assert.match(hero.replace(/<[^>]*>/g,''),/Get ahead of the hiring cycle\./);
  assert.match(hero,/Find my opportunities/);
  assert.match(hero,/href="#how-it-works">See how it works/);
  assert.match(hero,/Alternative data isn’t just for Wall Street/);
  assert.match(hero,/job-boards.greenhouse.io\/doordashusa\/jobs\/8510190/);
  assert.match(hero,/22 .*29 December 2026/);
  assert.match(hero,/102.*103/);
  assert.match(hero,/5\+ years/);
  assert.match(hero,/historical|historical listing|archived/i);
  assert.doesNotMatch(hero,/required|type="file"|data-skill=/);
  assert.doesNotMatch(publicPage,/Live matches/);
  assert.match(publicPage,/My matches/);
  assert.match(publicPage,/Explore jobs/);
  assert.match(publicPage,/résumé text/i);
});

test('a sample handoff is opt-in and only the demo can show the task action', () => {
  const guide=alexGuide({publicPage:true,expanded:false});
  assert.equal((guide.match(/<li>/g)||[]).length,5);
  assert.match(guide,/fictional/i);
  assert.match(guide,/eight months/);
  assert.ok([sampleResumes.alex,guide].every(text=>text.includes('Excel tracker for campaign costs')));
  assert.match(guide,/graduate/i);
  assert.match(guide,/\?/);
  assert.match(guide,/href="\/demo\/\?guide=alex/);
  assert.doesNotMatch(guide,/data-action|<details[^>]* open/);
  assert.match(alexGuide(),/<details[^>]* open/);
  assert.match(alexGuide(),/data-action="alex-task"/);
  assert.match(alexGuide(),/Tasks/);
  assert.ok(alexTask.length>20 && alexTask.length<=100);
  assert.ok(guide.includes(alexTask));
});

test('Start here is optional and all eight goals have distinct destinations', () => {
  const full=startHere();
  assert.match(full,/What brings you here today\?/);
  assert.match(full,/Skip/);
  assert.match(full,/Past sponsorship/);
  assert.match(full,/<details[^>]* open/);
  assert.doesNotMatch(startHere({expanded:false}),/<details[^>]* open/);
  assert.deepEqual([...full.matchAll(/data-action="journey-start" data-intent="([^"]+)"/g)].map(m=>m[1]),
    ['explore','practice','internship','graduate','sponsorship','switch','applications','interview']);
  assert.doesNotMatch(full,/\bonclick\b|<input|<form|<script/);
});
