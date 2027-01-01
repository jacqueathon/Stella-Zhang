import test from 'node:test';
import assert from 'node:assert/strict';
import {navigation, welcome, readFit, detailsDisclosure, jobHeading, matchHeader, listingLogoDomain} from '../dist/hissy/workspace.mjs';
import {companyLogo} from "../dist/company-logos.mjs";
import {researchPanel} from "../dist/career-research.mjs";
import {listing} from "../dist/job-feed.mjs";

const job={title:'Marketing Data Analyst',company:'Example',tags:['SQL','Campaigns','SQL']};
const profile={name:'<Alex>',skills:['sql']};

test('The archive compares unique tags using the saved profile',()=>{
  const fit=readFit({...job,archive:true},profile);
  assert.deepEqual(fit.matched,['SQL']);
  assert.deepEqual(fit.missing,['Campaigns']);
  assert.equal(fit.total,2);
});

test('Live roles use only the skills released by the job controller',()=>{
  const held=readFit(job,profile,{skills:[],other:[],description:'SQL and campaigns'});
  assert.equal(held.total,0);
  const reviewed=readFit(job,profile,{skills:['Tableau','Tableau'],other:['Excel']});
  assert.deepEqual(reviewed.matched,['Tableau']);
  assert.deepEqual(reviewed.missing,['Excel']);
  assert.equal(readFit(job,profile).total,0);
});

test('The workspace highlights just the active page and opens the feed from Jobs',()=>{
  const nav=navigation('jobs',()=>'<svg></svg>');
  assert.equal(nav.match(/aria-current/g).length,1);
  assert.match(nav,/data-menu="jobs".*aria-expanded="false"/);
  assert.match(nav,/data-menu="tasks".*aria-expanded="false"/);
  assert.match(nav,/data-tab="people".*Network[\s\S]*data-tab="events".*Events/);
  assert.match(navigation('network',()=>'', 'events'),/data-tab="events" aria-current="page"/);
  assert.match(nav,/data-view="jobs" data-tab="feed" aria-current="page"/);
  for(const view of ['home','network','tasks','progress'])assert.ok(nav.includes('data-view="'+view+'"'));
});

test('Home renders profile names as text and provides a job search',()=>{
  const home=welcome(profile,true,1);
  assert.ok(home.includes('&lt;Alex&gt;'));
  assert.ok(!home.includes('<Alex>'));
  assert.match(home,/1 open task ·/);
  assert.match(home,/data-hs-search/);
  assert.ok(home.includes('Alternative data isn’t just for Wall Street.<br><strong>Put it to work for your career.</strong>'));
  assert.ok(home.indexOf('Alternative data')>home.indexOf('</form>'));
  assert.ok(home.includes('alt="Hissy Here. Let me help you land that job."'));
});

for(const id of ['main','h-archive-details']){
  test('Job details on '+id+' start collapsed and can close after a shortcut',()=>{
    const classes=new Set();
    const scope={id,classList:{
      toggle:(name,on)=>on?classes.add(name):classes.delete(name),
      contains:name=>classes.has(name)
    }};
    const button=()=>({setAttribute(name,value){this[name]=value;}});
    const footer=button(),shortcut=button();
    footer.focus=()=>{footer.focused=true;};
    footer.scrollIntoView=()=>{footer.scrolled=true;};
    const details=detailsDisclosure(scope,footer,shortcut);
    function check(expanded){
      assert.equal(classes.has('h-visible'),expanded);
      for(const entry of [footer,shortcut]){
        assert.equal(entry['aria-controls'],id);
        assert.equal(entry['aria-expanded'],String(expanded));
        assert.equal(entry.textContent.startsWith('Hide'),expanded);
      }
    }
    check(false);
    details.toggle();
    check(true);
    assert.ok(footer.focused&&footer.scrolled);
    details.toggle();
    check(false);
    details.expand();
    details.expand();
    check(true);
    details.toggle();
    check(false);
  });
}

test('Matches and Explore jobs share card markup with distinct source dates',()=>{
  const role={id:'figma:123',company:'Figma',title:'Marketing Analyst',location:'Irvine',
    checked:'2026-12-29T00:00:00Z',skills:['sql'],v:[],url:'https://boards.greenhouse.io/figma/jobs/123'};
  const args=[{sources:[],jobs:[role],terms:{}},{roles:role.title,skills:['SQL']},Date.parse(role.checked),true,()=>'<button>Save job</button>'];
  const standard=researchPanel(...args);
  const matches=researchPanel(...args,matchHeader);
  const explore=listing({...role,employer:role.company,domain:'figma.com',observed:role.checked},args[4]);
  const card=html=>html.slice(html.indexOf('<span class="company-logo'),html.indexOf('<small>'));
  assert.ok(card(matches).length>100);
  assert.equal(card(matches),card(explore));
  assert.match(matches,/Board checked/);
  assert.match(explore,/Last seen/);
  assert.match(matches,/<summary>Job brief<\/summary>/);
  assert.match(matches,/Why it fits/);
  assert.equal(matches.match(/Save job/g).length,1);
  assert.match(standard,/<summary>Marketing Analyst <span>Job brief/);
  assert.doesNotMatch(standard,/feed-copy/);
  assert.match(jobHeading('live'),/<h1>My matches/);
  assert.match(jobHeading('feed'),/<h1>Explore jobs/);
});

test('Match logos use the ten recognised boards and fall back safely to initials',()=>{
  for(const company of ['SoFi','Figma','DoorDash','Reddit','Discord','Harbinger','Robinhood','The Trade Desk','Airbnb','Rocket Lab']){
    assert.match(matchHeader({...job,company},null,'Board checked'),/company-mark-image/);
  }
  const html=matchHeader({company:'Example Company',title:'<script>',location:'<img>',domain:'example.com'},null,'Board checked');
  assert.match(html,/company-initials">EC/);
  assert.doesNotMatch(html,/<script>|<img|domain=/);
});

test('Explore details reuse the selected card’s logo domain for local and remote jobs',()=>{
  const job={title:'Engineer',url:'https://jobs.lever.co/sample/123'};
  for(const [employer,domain,id] of [
    ['SpaceX','spacex.com','123'],['Vast','vastspace.com',null],
    ['Rocket Lab','rocketlabcorp.com','456']
  ]){
    const html=listing({...job,employer,domain,id});
    const logoDomain=html.match(/data-logo-domain="([^"]+)"/)?.[1];
    assert.equal(logoDomain,domain);
    const host={querySelector:selector=>selector==='.company-mark'?{dataset:{logoDomain}}:null};
    const detail=companyLogo(employer,listingLogoDomain(host,employer));
    assert.ok(html.includes(detail));
    assert.ok(detail.includes('domain='+domain+'&amp;'));
  }
});

test('invalid domains keep initials and a missing card can still use a known match',()=>{
  const html=companyLogo('New Employer','test.com" onerror="alert(1)');
  assert.doesNotMatch(html,/data-logo-domain|onerror|<img/);
  assert.match(html,/company-initials">NE/);
  const empty={querySelector:()=>null};
  assert.equal(listingLogoDomain(empty,'New Employer'),undefined);
  assert.equal(listingLogoDomain(empty,'Figma'),'figma.com');
});
