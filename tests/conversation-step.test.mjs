import {test} from 'node:test';
import assert from 'node:assert/strict';
import {conversationOptions,conversationStep,uniqueContacts,contactProfile} from '../dist/conversation-step.mjs';
import {goalPrompt} from '../dist/student-start.mjs';

const job={company:'DoorDash',title:'Marketing Analyst',url:'https://example.org/post/1'};
const profile={university:'UC Irvine'};
const p=(title,other={})=>({name:'Sample '+title,title,company:'DoorDash, Inc.',...other});

test('relevant graduates, peers and school connections precede recruiters, managers and leaders',()=>{
  const list=[
    p('Director of Marketing'),p('Marketing Manager'),p('Campus Recruiter'),
    p('Marketing Specialist',{education:{schools:['UCI']}}),
    p(job.title),p('Recent graduate in marketing'),
    p('Marketing Analyst',{company:'Other',name:'Wrong employer'})];
  const sorted=conversationOptions(job,profile,list);
  assert.deepEqual(sorted.map(c=>c.rank),[0,1,2,3,4,5]);
  assert.match(sorted[2].why,/School in common/);
  assert.ok(sorted.every(c=>c.question.endsWith('?')));
  assert.doesNotMatch(sorted[4].label,/hiring manager/i);
  const peer=conversationOptions(job,profile,[p('Marketing coordinator')])[0];
  assert.equal(peer.label,'Related role');
  assert.doesNotMatch(peer.why,/School in common/);
});
test('a direct profile must be HTTPS and match the expected host and path',()=>{
  const link='https://www.linkedin.com/in/alex-example/';
  const contact=p(job.title,{url:link,imported:true});
  const html=conversationStep(job,profile,[contact,contact]);
  assert.match(html,/In your LinkedIn export/);
  assert.ok(html.includes(link));
  assert.equal((html.match(/<article>/g)||[]).length,1);
  assert.match(html,/data-person=""/);
  assert.doesNotMatch(html,/data-action="person"/);
  for(const url of ['javascript:alert(1)','https://www.linkedin.com.invalid/in/alex/','https://www.linkedin.com/in/a?profile=1']){
    const markup=conversationStep(job,profile,[{...contact,url}]);
    assert.match(markup,/Search LinkedIn/);
    assert.ok(!markup.includes(url));
  }
});
test('unconfirmed contact gives a question and an editable task without claiming an introduction',()=>{
  const html=conversationStep({...job,title:'<script>bad</script>'},profile,[]);
  assert.doesNotMatch(html,/<script>|LinkedIn profile/);
  assert.match(html,/No contact confirmed/);
  assert.match(html,/question-task/);
  assert.match(html,/posting:https:\/\/example.org/);
});
test('goal prompts include the next action, never interpolate arbitrary user input',()=>{
  for(const [goal,action] of [['internship','radar-open'],['graduate','plan-week'],['sponsorship','guarantee'],['applications','compare'],['interview','news']]){
    const html=goalPrompt(goal,true);
    assert.ok(html.includes(action));
    assert.match(html,/dismiss-goal/);
  }
  assert.equal(goalPrompt('<script>',true),'');
  assert.doesNotMatch(goalPrompt('applications',false),/data-action="coach"/);
});


test('the employer browser preserves the role and respects distinct profiles and source types',()=>{
  const url='https://www.linkedin.com/in/individual-one';
  const manual=p(job.title,{own:true,url});
  const duplicate={...manual,own:false,imported:true,company:'DoorDash',url:'https://linkedin.com/in/individual-one/'};
  const publicLink=p(job.title,{directory:true,linkedin:{url:'https://www.linkedin.com/in/individual-two'},url:'https://example.org/event'});
  const other=p(job.title,{directory:true,url,linkedin:{url:'https://www.linkedin.com/search/results/people/'}});
  assert.deepEqual(uniqueContacts([manual,duplicate,publicLink,other]),[manual,publicLink]);
  assert.equal(contactProfile(publicLink),publicLink.linkedin.url);
  assert.equal(contactProfile(other),'');
  const regional='https://uk.linkedin.com/in/individual-one';
  assert.equal(contactProfile({url:regional}),regional);
  assert.equal(contactProfile({url:regional+'%2Fextra'}),'');
  const view=conversationStep(job,profile,[manual,duplicate,publicLink]);
  assert.match(view,/data-action="radar-people" data-role="Marketing Analyst" data-company="DoorDash"/);
  assert.equal((view.match(/<article>/g)||[]).length,2);
  assert.doesNotMatch(view,/example.org\/event|In your LinkedIn export/);
});
