// Only the workspace fields the member chose to save. Keep the return values
// categorical so a source line, a contact detail or a private note cannot leak
// into a suggestion, a task, a URL or an outreach draft.
const subjects = [
  // Label, profile phrase, relevant role wording, discussion topic, question.
  ['SQL', /\bsql\b|\b(?:postgresql|mysql)\b/, /\b(?:sql|data|analytics|business intelligence|database|bi)\b/,
    'how to check the quality of a SQL analysis', 'What checks would you run before trusting the results of a SQL query?'],
  ['Tableau', /\btableau\b/, /\b(?:tableau|data|analytics|business intelligence|bi|reporting)\b/,
    'how to design a Tableau dashboard around a decision', 'What makes a Tableau dashboard useful enough for a team to return to each week?'],
  ['Power BI', /\bpower ?bi\b/, /\b(?:power ?bi|data|analytics|business intelligence|bi|reporting)\b/,
    'how to choose the right measures for a Power BI report', 'Which measures would you keep on the first page of a Power BI report, and why?'],
  ['Python', /\bpython\b/, /\b(?:python|data|analytics|software|automation|machine learning)\b/,
    'which repetitive tasks are worth automating with Python', 'How do you decide whether a Python script is worth maintaining over a manual process?'],
  ['Excel', /\bexcel\b/, /\b(?:excel|finance|financial|accounting|audit|operations|reporting|fp&a)\b/,
    'how to make an Excel model easy to check', 'What makes an Excel model easy for a colleague to audit or update?'],
  ['Social media', /\b(?:social media|paid social|social campaigns?|meta ads)\b/, /\b(?:social media|communications?|marketing|brand|content|advertising)\b/,
    'how to measure a social campaign beyond reach', 'Which signal tells you that a social campaign is changing what customers do?'],
  ['SEO', /\b(?:seo|search engine optimi[sz]ation)\b/, /\b(?:seo|search marketing|marketing|growth|content)\b/,
    'how to prioritise search traffic that leads to conversions', 'How would you distinguish useful search traffic from a short-lived increase in clicks?'],
  ['Marketing', /\b(?:marketing|brand strategy|public relations|corporate communications|advertising|campaigns?|content strategy|google ads|sem)\b/, /\b(?:marketing|brand|communications?|advertising|growth|public relations|content strategy|cmo)\b/,
    'how to decide when to change a campaign', 'Which measure would make you change a campaign while it is still running?'],
  ['Analytics', /\b(?:analytics|data analys(?:is|t)|business intelligence|data science|dashboards?|regression|statistics|data visuali[sz]ation)\b/, /\b(?:analytics|data|business intelligence|insights|bi|reporting|statistics)\b/,
    'how to turn analysis into a decision', 'What would you ask a stakeholder before starting a new analysis?'],
  ['Finance', /\b(?:finance|financial|banking|investments?|fp&a|capital markets|fintech|valuation)\b/, /\b(?:finance|financial|banking|investment|fp&a|capital markets|valuation|cfo|treasury)\b/,
    'which assumptions matter most in a financial forecast', 'Which assumption would you challenge first in a financial forecast?'],
  ['Accounting', /\b(?:accounting|accountant|audit(?:ing|or)?|reconciliation|bookkeeping)\b/, /\b(?:accounting|accountant|audit(?:ing|or)?|controller|tax|finance)\b/,
    'how to investigate discrepancies during a review', 'Which checks help distinguish a timing difference from an accounting error?'],
  ['Supply chain', /\b(?:supply chain|logistics|inventory|procurement|sourcing|warehouse)\b/, /\b(?:supply chain|logistics|inventory|procurement|sourcing|operations|manufacturing)\b/,
    'how to balance stock levels against delivery risk', 'Which early warning signs would you watch for when a supplier starts missing deadlines?'],
  ['Operations', /\b(?:operations|process improvement|lean six sigma|process automation)\b/, /\b(?:operations|process improvement|manufacturing|supply chain|coo)\b/,
    'how to identify a bottleneck worth fixing', 'What would you measure before and after changing a process?'],
  ['Project management', /\b(?:project|program(?:me)?) (?:management|manager|coordinator)\b/, /\b(?:projects?|program(?:me)?|operations|pmo)\b/,
    'how to keep a project moving when priorities change', 'What do you clarify first when two stakeholders need different things from a project?'],
  ['Product', /\b(?:product (?:manager|management|owner|strategy)|user research|ux|user interviews)\b/, /\b(?:product|ux|design|user research)\b/,
    'how user feedback shapes product decisions', 'How do you tell a one-off request from a problem worth solving for more users?'],
  ['Software', /\b(?:software (?:developer|engineer(?:ing)?)|web development|javascript|typescript|node\.js|react\.js)\b/, /\b(?:software|developer|frontend|backend|full stack|cto)\b/,
    'how to demonstrate engineering judgement in a small project', 'What trade-off would you want a candidate to explain in a software project walkthrough?'],
  ['Sales', /\b(?:sales|business development|account executive|partnerships?)\b/, /\b(?:sales|business development|account executive|partnerships?)\b/,
    'how to prepare for a first customer conversation', 'What do you try to learn before suggesting a solution to a new customer?'],
  ['Recruitment', /\b(?:recruit(?:ing|ment|er)|talent acquisition|human resources)\b/, /\b(?:recruit(?:ing|ment|er)|talent acquisition|human resources|hr)\b/,
    'how to define a useful hiring brief', 'What do you clarify with a team before starting a search for candidates?'],
  ['Consulting', /\b(?:consulting|consultant|advisory)\b/, /\b(?:consulting|consultant|advisory)\b/,
    'how to turn an open-ended client brief into a clear question', 'Which questions help you narrow a broad client problem in the first meeting?']
];
const normalise = text => typeof text === 'string' ? text.toLowerCase().replace(/[-–—]/g,' ').replace(/\s+/g,' ').trim() : '';
// A cross-functional role can connect a tool to a second, independently
// saved field. Do not infer the field from a company name or an ambition.
const applications=[
  ['Marketing',/\b(?:marketing|campaigns?|brand|advertising|growth)\b/, 'comparing a campaign with a fair baseline', 'How would you check whether a campaign brought in new customers who would not have converted anyway?'],
  ['Finance',/\b(?:financial|finance|investment|banking)\b/, 'investigating a difference between actuals and a forecast', 'What would you check first if the figures in a monthly report differed from the forecast?'],
  ['Supply chain',/\b(?:supply chain|logistics|procurement|inventory)\b/, 'finding the cause of late deliveries', 'How would you distinguish a recurring delivery delay from an isolated incident?']
];
const analysisTools=new Set(['SQL','Tableau','Power BI','Python','Excel']);
const specificTools = new Set(['SQL','Tableau','Power BI','Python','Excel','SEO','Social media']);
const negative = /n['’]t\b|\b(?:no|not|never|without|lack(?:s|ed|ing)?|unfamiliar|haven['’]t|didn['’]t|don['’]t|can['’]t|want to|hope to|plan to|wish to|yet to|unable to|learning to|interested in|looking for|seeking)\b/;
function roleText(value){
  return normalise(value).split(/\s+(?:at|@|\|)\s+/)[0];
}
function positive(value){
  if(typeof value !== 'string')return [];
  return value.slice(0,800).split(/[\n;•]+|[.!?]\s+/).map(normalise)
    .filter(line=>line && !negative.test(line) && !/@|https?:|www\.|linkedin\.com|github\.com|\d(?:[\s().+]*\d){8}/.test(line));
}

export function networkEvidence(profile){
  const lines=positive(profile?.experience);
  const skills=Array.isArray(profile?.skills)?profile.skills.slice(0,20).flatMap(positive):[];
  const result=[];
  for(const [label,pattern] of subjects){
    const source=lines.some(t=>pattern.test(t))?'experience':skills.some(t=>pattern.test(t))?'skills':'';
    if(source)result.push({label,source});
  }
  return result;
}

// The role is evidence of a relevant topic, never proof the person uses a
// particular tool. Prefer a concrete tool over a general field. A job
// can inform the question even when no relevant contact has been identified.
export function conversationCue(evidence,person,role='',preferred=''){
  if(!evidence?.length)return null;
  const title=roleText(person?.title);
  for(const [target,context] of [[title,'role'],[roleText(role),'job']]){
    if(!target)continue;
    let pick=null,top=-1;
    for(const [label,pattern,related,topic,question] of subjects){
      if(preferred && preferred!==label)continue;
      const item=evidence.find(e=>e.label===label);
      if(!item||!related.test(target))continue;
      const exact=pattern.test(target);
      const score=(specificTools.has(label)?5:0)+(exact?3:0)+(item.source==='experience'?1:0);
      if(score<=top)continue;
      const source=item.source==='experience'?'experience':'skills';
      const reason=(source==='experience'?'Your experience':'Your skills')+' · '+label+
        (context==='job'?' relates to this opening':exact?' matches the listed role':' relates to the listed role');
      pick={label,source,reason,topic,question,context,exact};
      top=score;
    }
    if(!pick)continue;
    if(analysisTools.has(pick.label)){
      const pair=applications.find(([field,pattern])=>pattern.test(target)&&evidence.some(e=>e.label===field));
      if(pair){
        const [field,,application,question]=pair;
        pick.reason='Your profile · '+pick.label+' and '+field.toLowerCase()+' relate to '+(context==='job'?'this opening':'the listed role');
        pick.topic='using '+pick.label+' for '+application;
        pick.question=question;
      }
    }
    return pick;
  }
  return null;
}

export function roleTopics(evidence,title){
  const target=roleText(title);
  if(!target||!evidence?.length)return [];
  return subjects.filter(([label,,related])=>evidence.some(s=>s.label===label)&&related.test(target)).map(([label])=>label);
}
