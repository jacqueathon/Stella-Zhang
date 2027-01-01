import {encode,skillText} from './career-research.mjs';
import {paths} from './career-paths.mjs';
import {isOpenJob} from './progress.mjs';
import {projects,projectByRole} from './planner-projects.mjs';
import {leadTaskTitle,localDay,taskPriorities,taskTitleLimit} from './tasks.mjs';

let pending;
export function loadCareerModel() {
  if (!pending) pending=fetch('/career-model.json',{signal:AbortSignal.timeout(12000)})
    .then(async response=>{
      if (!response.ok) throw Error('Model unavailable');
      const model=await response.json();
      if (!model?.terms || !Array.isArray(model.skills)) throw Error('Missing model data');
      return model;
    }).catch(error=>{pending=null;throw error;});
  return pending;
}

const ignore=new Set('and or the is to it of in at an for as my with our your have are that this from you what work working want seeking looking find role roles jobs job career entry level explore student experience using skills team about into how can will where who which'.split(' '));
const tokenize=value=>String(value||'').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#]*/gu)||[];
const key=value=>tokenize(value).join(' ');
const clean=value=>tokenize(value).filter(w=>w.length>1 && !ignore.has(w));
const unique=words=>[...new Set(words)];
const contains=(text,phrase)=>Boolean(key(phrase)) && (' '+text+' ').includes(' '+key(phrase)+' ');
const lines=text=>String(text||'').split(/[\r\n•]+|(?<=[.!?])\s+/).map(s=>s.trim()).filter(s=>s.length>=8);
export const direction=p=>[p.roles,p.roles,p.goal,p.focus==='Career exploration'?'':p.focus,
  p.industries,p.degree,...(p.skills||[]),p.experience].filter(Boolean).join(' ');

// Dense vectors use the same 10,000 scale as live matching. Lexical overlap
// preserves rare terms and abbreviations outside the training vocabulary.
export function rankText(model,query,items,describe) {
  const tokens=clean(query);
  if (!tokens.length) return [];
  const vector=encode(model,tokens.join(' '));
  const vocabulary=unique(tokens);
  return items.map(item=>{
    const words=clean(describe(item));
    const set=new Set(words);
    const overlap=vocabulary.filter(word=>set.has(word));
    const other=encode(model,words.join(' '));
    const similarity=vector.reduce((sum,x,i)=>sum+x*(other[i]||0),0)/1e8;
    const score=similarity+overlap.length/Math.sqrt(vocabulary.length*Math.max(1,set.size));
    return {item,overlap,similarity,score};
  }).sort((a,b)=>b.score-a.score);
}
const supported=result=>result.overlap.length>0 || result.similarity>=0.45;
export function relevant(model,query,items,describe,limit=3) {
  return rankText(model,query,items,describe).filter(supported).slice(0,limit);
}

function vocabulary(model,p) {
  const topics=[...(p.skills||[]),...paths.flatMap(path=>path.topics),'Power BI','Java','Looker','Salesforce',...model.skills];
  return [...new Map(topics.reverse().map(term=>[key(term),term])).values()].filter(term=>key(term));
}

export function skillSuggestions(model,p,text) {
  const terms=vocabulary(model,p);
  const lines=String(text||'').split(/[\r\n]+|(?<=[.!?])\s+/);
  const source=key(skillText(lines.flatMap(line=>positiveClauses(line,terms)).join(' ')));
  const known=new Set((p.skills||[]).map(key));
  const found=terms.filter(skill=>!known.has(key(skill)) && contains(source,skill));
  const query=direction(p)||text;
  if (!clean(query).length) return found.slice(0,12);
  return rankText(model,query,found,skill=>skill).map(r=>r.item).slice(0,12);
}

export function careerPaths(model,p) {
  const known=new Set((p.skills||[]).map(key));
  return relevant(model,direction(p),paths,path=>[path.title,...path.topics].join(' ')).map(({item,overlap})=>({
    ...item,overlap,topicsToExplore:item.topics.filter(t=>!known.has(key(t))).slice(0,3)
  }));
}

// Keep quoted evidence verbatim. Avoid suggesting an explicit denial as a
// project, even when it is the closest semantic match to the vacancy.
function positiveClauses(line,terms){
  const noExperience=/\b(?:no|zero)\s+(?:[\w+#-]+\s+){0,3}(?:experience|knowledge|exposure|training)\b/i;
  const noUse=/(?:\bnever|\bnot|n['’]t)\s+(?:yet\s+)?(?:used?|worked|know|familiar|experienced|trained|have experience|learned|built)\b/i;
  const denied=s=>noExperience.test(s)||noUse.test(s);
  const without=line.match(/\bwithout\s+(?:(?:any |prior )*experience (?:with|in) |using )?([^,;.]+)/i);
  if(without){
    const omitted=key(without[1]);
    if(terms.some(term=>contains(omitted,term)))line=line.slice(0,without.index).trim();
  }
  if(!denied(line))return [line];
  return line.split(/;\s*|,?\s+(?:but|however)\s+/i)
    .filter(part=>part&&!denied(part));
}

export function compareRole(model,p,posting,resume='',title='',company='') {
  const source=key(skillText(posting,company));
  const skills=new Set((p.skills||[]).map(key));
  const terms=vocabulary(model,p);
  const examples=[...lines(resume),...lines(p.experience)].flatMap(line=>positiveClauses(line,terms)).filter(s=>s.length>=8);
  const evidence=examples.map(example=>key(skillText(example)));
  const mentioned=terms.filter(term=>contains(source,term));
  const known=mentioned.filter(term=>skills.has(key(term)) || evidence.some(line=>contains(line,term)));
  const gaps=mentioned.filter(term=>!known.includes(term));
  const proof=relevant(model,posting,examples,s=>s,2).map(r=>r.item);
  // When the title is prepended by the coach, prefer skills from the actual
  // description. Keep complete phrases ("user research" over "research")
  // and use broad communication wording only if there's no clearer prompt.
  const body=key(skillText(title && posting.startsWith(title+' ')?posting.slice(title.length):posting,company));
  const described=mentioned.filter(term=>contains(body,term) && key(term)!=='communication');
  const topics=described.length?described.filter(term=>!described.some(other=>
    key(other)!==key(term) && contains(key(other),term))):mentioned;
  const familiar=topics.filter(term=>known.includes(term));
  const exampleSkill=familiar.find(term=>proof.some(line=>contains(key(skillText(line)),term)));
  const role=title?'the '+title+' role':'this role';
  let question;
  if(exampleSkill) question='For '+role+', describe a time you used '+exampleSkill+'. What did you do, and how did you measure the result?';
  else if(familiar.length) question='How would you use '+familiar[0]+' to solve a problem in '+role+'?';
  else if(topics.length) question='How would you get up to speed with '+topics[0]+' for '+role+'?';
  else question='Which project best prepares you for '+role+', and what would you do differently next time?';
  return {known,gaps,proof,question};
}

// Count a term once per posting. Employer descriptions can repeat it many times.
export function skillPatterns(model,p,jobs) {
  const groups=new Map();
  const profileSkills=new Set((p.skills||[]).map(key));
  const terms=vocabulary(model,p);
  for(const job of jobs) {
    const text=key(skillText(job.excerpt||'',job.company));
    for(const skill of terms) {
      if(!contains(text,skill)) continue;
      if(!groups.has(skill)) groups.set(skill,new Map());
      groups.get(skill).set(job.id,job);
    }
  }
  const options=[...groups].map(([skill,sources])=>({skill,sources:[...sources.values()],
    listed:profileSkills.has(key(skill))})).filter(group=>group.sources.length>=2);
  const ranked=rankText(model,direction(p),options,group=>group.skill);
  return ranked.sort((a,b)=>b.item.sources.length-a.item.sources.length)
    .slice(0,6).map(result=>result.item);
}

export function outreach(model,p,person) {
  const topic=[person.focus,person.title,person.industry].join(' ');
  const skill=relevant(model,topic,p.skills||[],s=>s,1)[0]?.item;
  const interest=(p.roles||p.focus||'early-career roles').split(',')[0].trim().slice(0,65);
  const first=person.name.split(' ')[0];
  const intro='Hi '+first+', I’m exploring '+interest+'. ';
  const request='Could we connect? I’d value your perspective on '+person.focus+' at '+person.company+'.';
  const note=intro+(intro.length+request.length<=200 ? request : 'Could we connect to discuss pathways into this field?');
  const questions=[
    skill ? 'What would make a project using '+skill+' stand out to a team at '+person.company+'?'
      : 'What is one example of student work that would be useful to show a team at '+person.company+'?',
    'Which skills in '+person.focus+' are hardest for new graduates to demonstrate?',
    'What would you suggest I learn before exploring '+interest+' further?'
  ];
  return {note,questions,follow:'Thanks for connecting, '+first+'. I’m exploring '+interest+'. '+questions[0]};
}

export function nextSteps(model,p,state,resolve,today=localDay(),linkJobs=false) {
  const query=direction(p);
  const tasks=state.tasks.filter(t=>!t.completed);
  const scoreTasks=model ? rankText(model,query,tasks,t=>t.title) : [];
  const ranked=new Map(scoreTasks.map(r=>[r.item.id,r]));
  const urgency=t=>!t.due?3:t.due<today?0:t.due===today?1:2;
  // Never let similarity hide a higher priority or earlier deadline.
  const ordered=tasks.sort((a,b)=>urgency(a)-urgency(b) || a.due.localeCompare(b.due) ||
    taskPriorities.indexOf(a.priority)-taskPriorities.indexOf(b.priority) ||
    (ranked.get(b.id)?.score||0)-(ranked.get(a.id)?.score||0));
  const queue=ordered.map(task=>({task,
    timing:['Overdue','Due today','Due '+task.due,'No deadline'][urgency(task)]}));
  const leads=Object.entries(state.leads).flatMap(([id,lead])=>{
    const item=resolve(id);
    if(!item || lead.stage==='Completed') return [];
    const sourceLeadId=linkJobs && item.type==='job' ? id : undefined;
    if(sourceLeadId && (item.id!==id || !isOpenJob(lead,id))) return [];
    const label=item.name || item.title;
    const action=lead.notes || (lead.stage==='Waiting' ? 'Check for a reply before following up'
      : item.type==='person' ? 'Review their current role and prepare a question'
      : item.type==='job' ? 'Check the posting and choose a project to highlight'
      : 'Verify the original source and write down one question');
    return [{item,lead,sourceLeadId,title:leadTaskTitle(label,action)}];
  });
  const proposed=model ? rankText(model,query,leads,({item,lead})=>[item.title,item.company,item.focus,...(item.tags||[]),lead.notes].join(' '))
    : leads.map(item=>({item}));
  const used=new Set(state.tasks.map(t=>key(t.title)));
  // Earlier versions saved the full project prompt as the task title.
  const savedRoles=new Set(state.tasks.map(t=>t.practiceRole));
  for(const path of paths) if(used.has(key(path.project))) savedRoles.add(path.title);
  const library=projects.filter(p=>!savedRoles.has(p.role)&&!used.has(key(p.title)));
  const ideas=[];
  const offer=(title,why,sourceLeadId)=>{
    if (!title || used.has(key(title))) return;
    used.add(key(title));
    ideas.push(sourceLeadId ? {title,why,sourceLeadId} : {title,why});
  };
  if (p.nextStep?.trim()) offer(p.nextStep.trim().slice(0,taskTitleLimit),'Your profile reminder');
  for (const {item} of proposed) {
    offer(item.title,item.lead.stage+' lead',item.sourceLeadId);
  }
  if(model) for (const path of careerPaths(model,p)) {
    const project=projectByRole.get(path.title);
    if(library.includes(project)&&!used.has(key(project.title))) ideas.push(project);
  }
  return {queue,ideas:ideas.slice(0,3),library};
}
