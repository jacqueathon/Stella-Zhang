import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startHere} from '../dist/student-start.mjs';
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

test('the retired walkthrough has no public links, profile or sample résumé', async () => {
  const {profiles}=await import('../dist/data.mjs');
  const account=readFileSync(new URL('../dist/account/index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('../dist/app.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(publicPage+account+app,/guide=alex|alex-task|alexGuide|Alex Rivera|Fit for Alex|sample job walkthrough|data-guide/i);
  assert.doesNotMatch(account,/href="\/demo\//);
  assert.deepEqual(profiles.map(p=>p.id),['maya','jordan']);
  assert.deepEqual(Object.keys(sampleResumes).sort(),['jordan','maya']);
  assert.match(publicPage,/id="how-it-works"/);
  assert.match(publicPage,/Experience to check/);
});

test('Start here is optional and all eight goals have distinct destinations', () => {
  const full=startHere();
  assert.match(full,/What brings you here today\?/);
  assert.match(full,/Skip/);
  assert.match(full,/Past sponsorship/);
  assert.match(full,/<hs-start class="sj-start"/);
  assert.match(full,/aria-controls="sj-chat" aria-expanded="false"/);
  assert.match(full,/id="sj-chat" role="dialog" aria-labelledby="sj-question" hidden/);
  assert.match(full,/class="sj-minimise" aria-label=/);
  assert.match(full,/src="\/hissy\/logo\.svg"/);
  assert.doesNotMatch(startHere({expanded:false,owner:'private-account-01'}),/private-account-01/);
  assert.deepEqual([...full.matchAll(/data-action="journey-start" data-intent="([^"]+)"/g)].map(m=>m[1]),
    ['explore','practice','internship','graduate','sponsorship','switch','applications','interview']);
  assert.doesNotMatch(full,/\bonclick\b|<input|<form|<script/);
});
