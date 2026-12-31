import {escapeHtml as esc} from './core.mjs';
import {skillProfile} from './atlas-plate.mjs';
import {teamFor} from './job-network.mjs';

// Bound by app.mjs at sign-in, cleared with the same workspace. No profile,
// résumé or connection data is sent to the job service or to an employer.
let session;
export function configureRoleJourney(options){ session=options||null; }
export const currentJourney=()=>session;

const words = s => String(s||'').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const phrase = s => ' '+words(s).join(' ')+' ';
const list = values=>new Intl.ListFormat('en-GB').format(values.slice(0,5));
const clean = s => s.replace(/^[\s#•*–-]+/,'').replace(/\s+/g,' ').trim();
const numberWords=['zero','one','two','three','four','five','six','seven','eight','nine','ten'];
const years=/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s*(?:-|–|to)\s*\d{1,2})?\s*\+?\s*(?:years?|yrs?)\b/i;

// Quote the actual requirement. Avoid turning company history, a visa duration,
// optional experience, a degree length or an age requirement into a minimum.
export function experienceLine(description){
  let preferred=false;
  for(const raw of String(description||'').split(/\r?\n|(?<=[.!?])\s+/)){
    const line=clean(raw);
    if(!line)continue;
    if(line.length<90 && /^(?:preferred|bonus|nice.to.have|added plus|desired|additional qualifications)\b/i.test(line))preferred=true;
    if(/^(?:required|minimum|basic|essential|must.have|requirements?|qualifications?)\b/i.test(line))preferred=false;
    if(preferred||line.length>460||/\b(?:prefer\w*|bonus|optional|not required|plus if|a plus|ago|of age|visa|anniversary|since|our company|we have|we’ve|we've|degree programme?)\b/i.test(line))continue;
    const m=years.exec(line);
    if(!m||!/\b(?:experience|working|building|managing|management|leadership|leading|developing|designing|delivering|supporting|using|professional|hands.on)\b/i.test(line))continue;
    const value=Number(m[1])||numberWords.indexOf(m[1].toLowerCase());
    if(value>0 && value<=40)return {years:value,line:line.length>230?line.slice(0,227).trim()+'…':line};
  }
  return null;
}
const alternatives=[
  [/marketing|growth|brand|campaign/i,'marketing','marketing operations associate or analyst'],
  [/accounting|audit/i,'accounting','accounting assistant or audit associate'],
  [/finance|financial|fp&a/i,'financial analyst','junior financial analyst'],
  [/supply chain|logistics/i,'supply chain','supply chain coordinator'],
  [/data|analytics|business intelligence/i,'data analyst','data analyst'],
  [/software|engineering|engineer/i,'engineer','junior engineer'],
  [/sales|partnership/i,'sales','sales development representative'],
  [/design/i,'designer','junior designer'],
  [/human resources|recruit/i,'recruit','recruiting coordinator'],
  [/product/i,'product','product associate'],
  [/operations/i,'operations','operations coordinator']
];
function related(title){
  const option=alternatives.find(([pattern])=>pattern.test(title));
  if(option)return {keywords:option[1],label:option[2]+' roles'};
  const keyword=words(title).filter(t=>t.length>2&&!/^(lead|manager|senior|director|principal|staff|head|the|and|for|chief)$/.test(t))[0];
  return {keywords:keyword||'associate',label:'assistant, associate or trainee roles'};
}

export function assessFit({title='',description='',matched=[],other=[],profile={},resume='',held=false,unconfirmed=false}){
  const requirement=experienceLine(description);
  const overlap=held?[]:matched;
  const terms=held?[]:[...overlap,...other];
  const target=phrase([profile.roles,profile.goal,profile.focus].filter(Boolean).join(' '));
  const topic=teamFor(title);
  const aligns=!!topic && target.includes(phrase(topic));
  const career=phrase([profile.experience,profile.resume,resume].filter(s=>typeof s==='string').join(' '));
  // Term overlap can point to material worth reviewing. It cannot establish
  // duration, proficiency, a referral or experience in a particular industry.
  const examples=terms.filter(t=>words(t).length && career.includes(phrase(t)));
  const senior=/\b(?:sr\.?|senior|lead|principal|manager|director|head of|staff|chief|vp)\b/i.test(title);
  const early=/^(Internship|Co-op|Entry level|New graduate)$/i.test(profile.opportunity);
  const previous=experienceLine([profile.experience,profile.resume,resume].filter(s=>typeof s==='string').join('\n'));
  const needsCheck=requirement && (previous?.years||0)<requirement.years;
  const stretch=needsCheck && (requirement.years>=3 && profile.opportunity!=='Experienced' || previous || early && requirement.years>=2)
    || early && senior;
  const enough=!!description.trim() && !held && !unconfirmed && (terms.length>0||requirement) && (overlap.length||examples.length||aligns||early);
  const status=!enough?'Insufficient information':stretch?'Stretch opportunity':
    aligns && overlap.length>=2 && examples.length && !requirement && !senior?'Strong opportunity':'Worth exploring';
  const why=[
    aligns?'The title connects with your '+topic.toLowerCase()+' goal.':'',
    overlap.length?list(overlap)+(overlap.length===1?' overlaps':' overlap')+' with your saved skills.':'',
    examples.length?'Your experience or résumé mentions '+list(examples)+'. Check that the example demonstrates the work required.':'',
    held?'Skill evidence is under review.':!terms.length?'There are no verified skill tags to compare.':
      !overlap.length?'No overlap confirmed from the saved skill tags. Your profile may be incomplete.':'',
    previous && requirement?'Your materials mention '+previous.years+(previous.years===1?' year':' years')+' of experience. Check which work qualifies for this requirement.':
    requirement?'Check whether your work covers the stated duration and specialism.':
      senior?'Check the seniority and ownership expected before applying.':''
  ].filter(Boolean).join(' ');
  const integration=/\b(?:automat(?:e|ing|ion)s?|integrat(?:e|ing|ion)s?)\b/i.test(description);
  const example=examples[0]||overlap[0];
  const next=integration?
    'Show a workflow you automated or integrated'+(example?' using '+example:'')+'. Explain how you tested it and what changed.':
    example?'Walk through a project involving '+example+'. Explain the problem, your contribution and the result.':
    'Choose one responsibility and prepare an example from work, a class or a project. Explain what changed.';
  return {status,why,next,alternative:related(title),requirement,terms};
}

export function roleSummary(input){
  const {status,why,next,alternative,requirement,terms}=assessFit(input);
  const job=input.job||{};
  return `<section class="role-fit">
    <div class="role-fit-heading"><h3>${esc(status)}</h3><small>Based on the available evidence</small></div>
    <p>${esc(why)}</p>
    <div class="role-fit-columns">
      <div><strong>What the listing asks</strong>
        <p>${requirement?'“'+esc(requirement.line)+'”':'Check experience requirements in the full posting.'}</p>
        ${terms.length?'<p>Skills mentioned · '+esc(list([...new Set(terms)]))+'</p>':''}
      </div>
      <div><strong>What to do next</strong><p>${esc(next)}</p>
        <p>${input.sponsorship?'Read the specific sponsorship terms in the job details.':'Sponsorship for this role is unconfirmed.'}</p>
      </div>
    </div>
    ${input.actions===false?'':`<div class="role-fit-foot">
      <span>Compare ${esc(alternative.label)} if the experience is a stretch.</span>
      <button type="button" class="text-button" data-action="role-alternatives" data-keywords="${esc(alternative.keywords)}">Find more accessible alternatives</button>
      ${job.company?`<button type="button" class="text-button" data-action="radar-company" data-company="${esc(job.company)}">View Company Insights</button>`:''}
      ${job.url?`<button type="button" class="text-button" data-action="career-task" data-title="${esc(job.title)}" data-company="${esc(job.company)}" data-id="${esc('posting:'+job.url)}">Add preparation task</button>`:''}
    </div>`}
  </section>`;
}

export function archiveSummary(job,profile){
  const tags=skillProfile(job,profile);
  return '<div data-role-summary>'+roleSummary({
    title:job.title,description:job.requirements||'',profile,
    matched:tags.filter(t=>t.matched).map(t=>t.label),
    other:tags.filter(t=>!t.matched).map(t=>t.label),actions:!!session
  })+'</div>';
}
