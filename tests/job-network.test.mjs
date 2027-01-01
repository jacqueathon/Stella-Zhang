import test from 'node:test';
import assert from 'node:assert/strict';
import {profileEvidence,contactsFor,message,networkButton,showNetwork} from '../dist/job-network.mjs';
import {listing} from '../dist/job-feed.mjs';
import {applyDetails} from '../dist/network-lenses.mjs';
import {conversationOptions} from '../dist/conversation-step.mjs';
import {buildNetwork} from '../dist/social-capital.mjs';

test('HydraStack offers three direct searches without external shortcuts',()=>{
  let html;
  const panel={querySelector:()=>({replaceChildren(){}}),querySelectorAll:()=>[]};
  const render=lookup=>showNetwork({querySelector:()=>panel},(_,body)=>{html=body},
    {employer:'Zoox',role:'Operations Lead'}, {},[],lookup);
  render(async()=>({status:'ready',remaining:5}));
  assert.deepEqual([...html.matchAll(/data-lookup="(.*?)"/g)].map(m=>m[1]),['manager','alumni','recruiter']);
  assert.match(html,/data-team.*value="Operations"/);
  assert.match(html,/aria-label="Search HydraStack for Alumni"/);
  assert.doesNotMatch(html,/LinkedIn ↗|Web ↗|brave|linkedin.com\/search/);
  render();
  assert.match(html,/Sign in to search HydraStack/);
  assert.doesNotMatch(html,/data-lookup|data-team|LinkedIn ↗|Web ↗/);
});
test('company matches are exact after normalisation and role ownership is tentative',()=>{
  const contacts=buildNetwork(['Analyst','Director of Marketing','Recruiter','Product Manager','Marketing Director'].map((title,i)=>({
    first:'Test'+i,last:'Sample',title,company:i===4?'Atlas Labs':'Atlas Inc',url:'https://www.linkedin.com.example.org/in/other'
  }))).people;
  const rows=contactsFor('Atlas','Marketing',[...contacts,...contacts]);
  assert.equal(rows.length,4);
  assert.equal(rows[0].reason,'Possible team lead');
  assert.equal(rows[1].kind,'recruiter');
  assert.equal(rows.filter(x=>x.kind==='manager').length,1);
  assert.ok(rows.every(x=>!x.url));
});
test('feed and demo buttons escape external data',()=>{
  const job={title:'" onclick="alert(1)',employer:'A <svg>',url:'https://jobs.lever.co/acme/job'};
  const html=listing(job);
  assert.ok(html.indexOf('Apply now ↗')>=0 && html.indexOf('Apply now ↗')<html.indexOf('Find managers &amp; alumni'));
  assert.match(html,/aria-label="Apply now for &quot; onclick=&quot;alert\(1\) at A &lt;svg&gt; \(opens in new tab\)"/);
  assert.ok(html.includes('href="'+job.url+'"'));
  assert.match(html,/data-action="job-network"/);
  assert.match(html,/class="feed-view" href="https:\/\/jobs.lev.*target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(networkButton(job),/<svg>|" onclick="/);
  assert.equal(networkButton({title:'Analyst'}),'');
});
test('coffee chat uses the selected profile, job, contact type and topic without sending',()=>{
  const input={company:'Atlas',name:'Sam',role:'Analyst',kind:'manager',background:'I’m Kai'};
  const draft=message(input);
  for(const item of ['Hi Sam','I’m Kai','Analyst','Atlas','15-minute'])assert.ok(draft.includes(item));
  assert.doesNotMatch(draft,/UCI/);
  assert.match(message({...input,kind:'alumni',school:'UCLA'}),/path from UCLA/);
  assert.doesNotMatch(message({...input,kind:'alumni'}),/UCI/);
  assert.match(message({...input,topic:'your first project'}),/your first project/);
  assert.ok(message({...input,short:true}).length<=200);
});

test('short notes stay complete within 200 characters without implying graduation',()=>{
  const item={company:'Atlas',role:'Data Analyst',name:'Ari',kind:'alumni',short:true};
  assert.doesNotMatch(message(item),/after graduation|graduate|studying/);
  const note=message({...item,role:'Senior Analyst '.repeat(30),topic:'how to test SQL results'});
  assert.match(note,/how to test SQL results/);
  for(const key of ['role','name','company','topic']){
    const next=message({...item,[key]:'a'.repeat(300)});
    assert.ok(next.length<=200);
    assert.match(next,/[.?]$/);
  }
});

test('the writer controls the topic and a contact change preserves personal edits',()=>{
  const fields=new Map(),buttons=[{dataset:{contact:0}},{dataset:{contact:1}}];
  const at=key=>{
    if(!fields.has(key))fields.set(key,{value:'',focus(){},scrollIntoView(){}});
    return fields.get(key);
  };
  const panel={querySelector:at,querySelectorAll:key=>key==='[data-contact]'?buttons:[]};
  const profile={degree:'MSBA',university:'Boston College',skills:['SQL'],experience:'Marketing Communications Executive\nBuilt SQL dashboards for PRIVATE CLIENT'};
  const contacts=[{name:'Sam Lee',company:'Atlas',title:'Director of Marketing'},{name:'Kai Park',company:'Atlas',title:'Director of Analytics'}];
  const render=p=>showNetwork({querySelector:()=>panel},(_,body)=>assert.doesNotMatch(body,/PRIVATE CLIENT|studying|graduated/),
    {employer:'Atlas',role:'Data Analyst'},p,contacts,null);
  render(profile);
  assert.equal(at('[data-cue]').hidden,false);
  const topic=at('[data-topic]'),draft=at('[data-output]'),use=at('[data-use-topic]');
  assert.equal(topic.value,'');
  const marketing=contactsFor('Atlas','Analytics',contacts).findIndex(row=>row.name==='Sam Lee');
  buttons[marketing].onclick();
  assert.match(at('[data-cue-reason]').textContent,/Marketing/);
  assert.match(at('[data-cue-question]').textContent,/campaign/);
  assert.doesNotMatch(draft.value,/PRIVATE CLIENT|campaign/);
  topic.value='my own question';topic.oninput();
  use.onclick();
  assert.match(topic.value,/campaign/);
  at('[data-generate]').onclick();
  assert.match(draft.value,/campaign/);
  use.onclick();
  assert.equal(topic.value,'my own question');
  draft.value='My own note';draft.oninput();
  at('[data-name]').value='Lou';at('[data-name]').oninput();
  assert.doesNotMatch(at('[data-cue-reason]').textContent,/Marketing/);
  buttons[1-marketing].onclick();
  assert.equal(draft.value,'My own note');
  assert.equal(topic.value,'my own question');
  assert.doesNotMatch(at('[data-cue-reason]').textContent,/Marketing/);
  assert.match(at('[data-generate]').textContent,/Replace/);
  render({});
  assert.equal(at('[data-cue]').hidden,true);
  assert.equal(at('[data-cue-question]').textContent,'');
});

import {researchPanel} from '../dist/career-research.mjs';
test('live results expose networking with the right employer and role',()=>{
  const checked=new Date().toISOString();
  const job={id:'figma:2',title:'Marketing Associate',company:'Figma',location:'Irvine, CA',
    skills:[],v:[0,10000],checked,url:'https://boards.greenhouse.io/figma/jobs/2'};
  const data={terms:{marketing:[0,10000]},sources:[{company:'Figma',checked,count:1}],jobs:[job]};
  assert.match(researchPanel(data,{goal:'marketing'},Date.now(),true),/data-employer="Figma" data-role="Marketing Associate"/);
});

import {suggestSchools} from '../dist/account/schools.mjs';
import {matchingFields,customerProfile} from '../dist/account/profile.mjs';
test('school is an explicit profile choice even on the basic matching schema',()=>{
  const choices=suggestSchools('Education\nUniversity of California, Los Angeles | MS\nIrvine Valley College\nBoston College\nname@example.org');
  assert.deepEqual(choices,['University of California, Los Angeles','Irvine Valley College','Boston College']);
  const fields=matchingFields({career_focus:'Marketing & growth',skills:'SQL',university:' USC '},false);
  assert.equal(customerProfile('example',fields).university,'USC');
  assert.equal(customerProfile('example',{}).university,'');
  const rows=[{company:'Zoox',name:'Alex',title:'Engineer, UCLA graduate'}];
  assert.equal(contactsFor('Zoox','',rows,'University of California, Los Angeles')[0].kind,'alumni');
  assert.equal(contactsFor('Zoox','',rows,'USC')[0].kind,'peer');
});

test('strong matches need employer and education evidence for the selected school',()=>{
  const row={title:'Sam - Zoox Inc. | LinkedIn',description:'Experience: Zoox · Education: University of California, Los Angeles · Location: CA'};
  assert.equal(profileEvidence(row,'Zoox','UCLA').level,'strong');
  assert.equal(profileEvidence(row,'Zoox','USC').level,'partial');
  assert.equal(profileEvidence(row,'Zoox').label,'Company match');
  assert.equal(profileEvidence(row,'Other','UCLA').education,'Education listed');
  assert.equal(profileEvidence({title:'Sam - Analyst at Acme',description:'Education: Boston College'},'Acme','Boston College').level,'strong');
});
test('profile mentions are distinct from evidence of an affiliation',()=>{
  const row={title:'Sam - UCLA School of Law | LinkedIn',description:'Excited to see the team at Zoox expand.'};
  assert.deepEqual(profileEvidence(row,'Zoox','UCLA'),{level:'unclear',label:'Unclear',employer:'Company mentioned',education:'School mentioned'});
  assert.equal(profileEvidence({title:'Alex - Zoox Labs',description:'UCLAX'},'Zoox','UCLA').level,'unclear');
  assert.equal(profileEvidence({title:'Alex - Zooxer',description:'UCLAX'},'Zoox','UCLA').employer,'Company not shown');
});
test('explicit past employment or a conflicting employer limits confidence',()=>{
  for(const title of ['Sam - Formerly at Zoox','Sam - Director at Other']){
    const info=profileEvidence({title,description:'Experience: Zoox · Education: UCLA'},'Zoox','UCLA');
    assert.equal(info.level,'partial');
    assert.match(info.employer,/past employer|Check current company/);
  }
});

test('job suggestions and the people dialogue use the same corrected employer and role',()=>{
  const url='https://www.linkedin.com/in/ivy-jones';
  const source=buildNetwork([{first:'Ivy',last:'Jones',title:'',company:'',url}]);
  const revised=buildNetwork(applyDetails(source.people,{'linkedin.com/in/ivy-jones':{company:'Zoox Inc',title:'Product Manager'}}));
  const contacts=revised.people.map(p=>({...p,imported:true}));
  const job={company:'Zoox',title:'Product Analyst'};
  assert.equal(contactsFor('Zoox','Product',source.people).length,0);
  const [row]=contactsFor(job.company,'Product',contacts);
  const [suggestion]=conversationOptions(job,{},contacts);
  assert.equal(row.url,url);
  assert.equal(row.url,suggestion.direct);
  assert.equal(row.kind,'peer');
  assert.doesNotMatch(suggestion.label,/manager|team lead/i);
  assert.equal(row.source,'Your imported connections');
  assert.equal(contactsFor('Zoox Labs','Product',contacts).length,0);
});

test('local employer dialogue shows all matching people, verifies links and leaves job-free drafts readable',()=>{
  const contacts=Array.from({length:7},(_,i)=>({name:'Alex '+i,company:'Test',title:'Engineer',imported:true}));
  const url='https://www.linkedin.com/in/test-individual';
  contacts.push({name:'Adrian',title:'Engineer',directory:true,company:'Test Inc.',url:'https://example.org/event',linkedin:{url}});
  contacts.push({name:'Kelly',title:'Engineer',own:true,company:'Test',url:'https://www.linkedin.com.evil.test/in/test'});
  let html;
  const panel={querySelector:()=>({}),querySelectorAll:()=>[]};
  showNetwork({querySelector:()=>panel},(_,body)=>{html=body},{employer:'Test',role:''},{},contacts,null,false,true);
  assert.equal((html.match(/data-contact=/g)||[]).length,9);
  assert.match(html,/Your contacts/);
  assert.ok(html.includes(url));
  assert.doesNotMatch(html,/data-lookup|example.org|evil.test|undefined|Sign in/);
  for(const short of [true,false])assert.match(message({company:'Test',kind:'peer',short}),/exploring opportunities at Test/);
});

test('school mentions in job titles alone do not imply alumni status',()=>{
  const person={company:'Zoox',name:'A',title:'Recruiting coordinator at UCLA'};
  const row=contactsFor('Zoox','',[{...person,title:'Lecturer at UCLA'}],'UCLA')[0];
  assert.equal(row.kind,'peer');
  const [alum]=contactsFor('Zoox','',[{...person,title:'Engineer',education:{schools:['UCLA']}}],'UCLA');
  assert.equal(alum.kind,'alumni');
});
