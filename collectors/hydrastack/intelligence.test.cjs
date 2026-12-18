const {test}=require('node:test');
const assert=require('node:assert/strict');
const {lever,ashby}=require('./descriptions.cjs');
const {run,validate,fields}=require('./analyse-jobs.cjs');
test('Lever keeps list headings, compensation, qualifications and closing sections',()=>{
  const result=lever({descriptionPlain:'Intro',lists:[{text:'Skills',content:'<li>SQL &amp; R</li><li>Python</li><script>bad</script>'}],
    salaryRange:{currency:'USD',min:20,max:35,interval:'per-hour'},additional:'<p>Apply today</p>'});
  assert.match(result,/Intro\n\nSkills\n\nSQL & R\nPython\n\nUSD 20 – 35 per-hour\n\nApply today/);
  assert.doesNotMatch(result,/bad/);
  assert.equal(ashby({descriptionHtml:'<p>Test</p>'}),'Test');
});
const result=Object.fromEntries(fields.map(k=>[k,[]]));
const text='No visa sponsorship.\nSQL';
test('reject unsupported claims and preserve negation in sponsorship evidence',()=>{
  assert.throws(()=>validate({...result,skills:['Rust']},text));
  assert.deepEqual(validate({...result,sponsorship:['visa sponsorship']},text).sponsorship,['No visa sponsorship.']);
});
test('worker uses a leased revision, saves once, stops on empty queue',async()=>{
  let calls=0, saved=0;
  const db={rpc:async(name,args)=>{
    if(name==='claim_job_analysis')return {data:calls++?null:{revision:9,ticket:'secret',description:text}};
    assert.equal(name,'finish_job_analysis');
    assert.equal(args.ticket,'secret');
    assert.deepEqual(args.result.skills,['SQL']);
    saved++;
    return {data:true};
  }};
  await run(db,async(path,payload)=>{
    if(path==='tags')return {models:[{name:'local'}]};
    assert.doesNotMatch(JSON.stringify(payload),/secret/);
    return {message:{content:JSON.stringify({...result,skills:['SQL']})}};
  },{HYDRA_AI_MODEL:'local'});
  assert.equal(saved,1);
  assert.equal(calls,2);
});

test('Lever preserves untitled HTML sections and a single hourly rate',()=>{
  const text=lever({descriptionPlain:'Intro', lists:[{text:'',content:'<h4>Requirements</h4><div>Onsite</div>'}],
    salaryRange:{currency:'USD',min:27,max:27,interval:'per-hour-wage'},additionalPlain:'Closing'});
  assert.equal(text,'Intro\n\nRequirements\nOnsite\n\nUSD 27 per hour\n\nClosing');
  assert.equal(lever({descriptionPlain:'Intro'}),'Intro');
});
