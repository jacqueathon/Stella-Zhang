// Generate an owner-reviewed import from the exact public build, never from users.
import {researchedEvents} from '../../dist/event-data.mjs';
import {publicEvent,eventKey} from '../../dist/network-plan.mjs';
import {writeFile} from 'node:fs/promises';
let sql='begin;\n';
for(const event of researchedEvents){
  const key=await eventKey(event);
  const data=JSON.stringify(publicEvent(event)).replaceAll("'","''");
  sql+=`insert into hydra_ai_pilot.plan_events(key,event,ends)
    select '${key}',e,(e->>'end')::date from (values ('${data}'::jsonb)) v(e)
    where (e->>'end')::date>=current_date on conflict do nothing;
    insert into hydra_ai_pilot.plans(key) select key from hydra_ai_pilot.plan_events where key='${key}' and ends>=current_date on conflict do nothing;\n`;
}
await writeFile('catalog.sql',sql+'commit;\n');
