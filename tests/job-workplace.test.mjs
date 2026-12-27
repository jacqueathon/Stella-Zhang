import test from 'node:test';
import assert from 'node:assert/strict';
import {workplace} from '../dist/job-workplace.mjs';
import {jobPath} from '../dist/job-path.mjs';
import {listing} from '../dist/job-feed.mjs';

test('one optional workplace check within next steps, without changing the action or search',()=>{
  const html=listing({id:'abc',employer:'Figma',title:'Account Executive',url:'https://boards.greenhouse.io/figma/jobs/123'});
  const order=['Company hiring outlook','What to do next','What I’d check at Figma','each rep build','Apply now ↗','Who to contact','data-action="job-network"'].map(x=>html.indexOf(x));
  assert.ok(order.every((p,i)=>p>=0&&(!i||p>order[i-1])));
  assert.equal(html.match(/class="z94-workplace"/g).length,1);
  assert.doesNotMatch(workplace('Figma'),/href=|data-action|rating|sentiment|review|data-lookup|open=/i);
});

test('exact employer matches only, no cross-company fallback or archive',()=>{
  for(const name of ['Figma US','DoorDash Inc','Vastly','Rivian','constructor','',null,'<script>'])
    assert.equal(workplace(name),'');
  assert.doesNotMatch(jobPath({company:'SpaceX',title:'Engineer'},'','back'),/z94-workplace/);
  assert.match(jobPath({company:'SpaceX',title:'Engineer'}),/What I’d check at SpaceX/);
});

test('role-specific questions stay in scope and never render user input',()=>{
  assert.match(workplace('Anduril Industries','Software Engineer'),/test cycle/);
  assert.doesNotMatch(workplace('Anduril Industries','Legal Counsel'),/test cycle/);
  assert.match(workplace('Red Bull','Account Sales Manager'),/customer visits/);
  assert.doesNotMatch(workplace('Red Bull','Merchandiser'),/customer visits/);
  assert.doesNotMatch(workplace('Figma','<script>sales</script>'),/<script>/);
  assert.match(workplace('The Trade Desk'),/executive approval/);
});
