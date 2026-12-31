'use strict';
// Generate operator-reviewed, one-time DML. A scheduled run cannot add employers.
const {boards}=require('./preview.cjs');
const metadata=require('./employers.json');
const assert=require('node:assert/strict');
const origins={greenhouse:'job-boards.greenhouse.io',ashby:'jobs.ashbyhq.com',
  lever:'jobs.lever.co',smartrecruiters:'jobs.smartrecruiters.com'};
function records(){
  const rows=boards.map(([name,provider,token])=>{
    const [website,industry]=metadata[token];
    assert(Object.hasOwn(origins,provider) && /^[\w-]+(?:\.[\w-]+)*$/.test(token));
    assert(website===null || /^https:\/\/[\w.-]+\/?$/.test(website));
    return {token,provider,name,website,industry,career:'https://'+origins[provider]+'/'+token};
  });
  for (const key of ['name','token','career']) assert.equal(new Set(rows.map(r=>r[key].toLowerCase())).size,286);
  assert.equal(rows.length,286);
  return rows;
}
function registration(){
  const data=Buffer.from(JSON.stringify(records())).toString('base64');
  return `do $enrol$
declare item record; cid uuid;
begin
  for item in select * from jsonb_to_recordset(convert_from(decode('${data}','base64'),'utf8')::jsonb)
    as src(token text,provider text,name text,website text,industry text,career text)
  loop
    if exists(select from public.collector_sources where (provider=item.provider and lower(board_token)=lower(item.token))
      or lower(employer_name)=lower(item.name)) then raise exception 'Shared source collision'; end if;
    if exists(select from regional_intake.boards b join public.companies c on c.id=b.company_id
       where b.token=item.token and b.provider=item.provider and c.name=item.name and c.career_page_url=item.career) then
      continue;
    end if;
    if exists(select from public.companies where lower(name)=lower(item.name) or career_page_url=item.career
       or lower(website)=lower(item.website)) then raise exception 'Company collision'; end if;
    insert into public.companies(name,website,career_page_url,industry)
    values(item.name,item.website,item.career,item.industry) returning id into cid;
    insert into regional_intake.boards(token,provider,company_id) values(item.token,item.provider,cid);
  end loop;
end $enrol$;
select count(*) as registered, count(*) filter(where enabled) as enabled from regional_intake.boards;`;
}
if(require.main===module) console.log(registration());
module.exports={records,registration};
