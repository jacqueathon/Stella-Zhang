import test from 'node:test';
import assert from 'node:assert/strict';
import {jobs} from '../dist/data.mjs';
import {archivedSkills, mountSkillGraph} from '../dist/archived-skills.mjs';

test('every archived role previews the skills tagged on that posting, in source order',()=>{
  assert.ok(jobs.length);
  for (const job of jobs) {
    const tags = [...new Set(job.tags)];
    assert.ok(tags.length, job.id);
    const html = archivedSkills(job, {skills:[tags[0].toUpperCase()+' ', 'unrelated']});
    assert.ok(html.includes('data-skill-job="'+job.id+'"'));
    assert.ok(html.includes('1 of '+tags.length+' skills on your profile'));
    const keys = [...html.matchAll(/data-caption="([^"]+)"/g)].map(m=>m[1]);
    assert.deepEqual(keys, tags.map((s,i)=>s+' · '+(i?'Not on your profile':'On your profile')),job.id);
    assert.match(html, /class="role-preview"/);
    assert.doesNotMatch(html, /data-band/);
  }
});

test('a flat preview means no overlap and the expanded graph puts the peak under Excel',()=>{
  const job = jobs.find(j=>j.id==='ttm-finance-process-automation');
  const empty = archivedSkills(job, {skills:[]});
  assert.match(empty, /0 of 4/);
  assert.doesNotMatch(empty, /class="ridge"/);
  assert.match(empty, /M0 22H24H48H72H96/);
  const html = archivedSkills(job, {skills:[' excel ','EXCEL']});
  assert.match(html, /1 of 4/);
  assert.match(html, /M0 22H24H48C/);
  assert.match(html, /class="ridge" data-skill="2"/);
  const plot = {childElementCount:0};
  const target = {open:false, classList:{contains:name=>name==='role-skills'},
    querySelector:()=>plot, querySelectorAll:()=>[0,1,2,3].map(i=>({classList:{contains:()=>i===2}}))};
  mountSkillGraph({target});
  assert.equal(plot.innerHTML, undefined);
  target.open = true;
  mountSkillGraph({target});
  const cuts = [...plot.innerHTML.matchAll(/data-section-cut="\d" d="([^"]+)"/g)];
  assert.equal(cuts.length,4);
  const top = cuts.map(([,points])=>Math.min(...points.split(/[ML]/).slice(1).map(p=>Number(p.split(' ')[1]))));
  assert.deepEqual(top.map(y=>y<201),[false,false,true,false]);
  plot.childElementCount = 1;
  target.querySelectorAll = ()=>assert.fail('should reuse the existing graph');
  mountSkillGraph({target});
});

test('skills with special characters are escaped and untagged roles have no misleading score',()=>{
  const job = {id:'x"', title:'<test>',company:'A&B',tags:['<data>','<data>','R&D']};
  const html = archivedSkills(job, {skills:job.tags});
  assert.match(html, /2 of 2/);
  assert.match(html, /&lt;data&gt;/);
  assert.match(html, /R&amp;D/);
  assert.doesNotMatch(html, /<test>|<data>|x""/);
  assert.doesNotMatch(archivedSkills({...job,tags:[]}, {skills:[]}), /<details|of 0/);
});
