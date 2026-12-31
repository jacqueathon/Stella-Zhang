'use strict';
// Public-name indicators for browsing. Neither signal changes personal matching.
const {key}=require('../../collectors/hydrastack/daily-discovery.cjs');
const reports=require('../../collectors/hydrastack/merage-employers.json');
const history=require('./regional-history.json');
const approved=new Set(history.newEmploymentKeys);
const alumni=new Map();
for(const [label,names] of Object.entries(reports)){
  const [program,year,page]=label.split(' ');
  for(const name of names){
    if(!alumni.has(key(name))) alumni.set(key(name),program+' '+year+' · p. '+page);
  }
}
function annotate(job){
  const id=key(job.employer);
  return {...job,merage:alumni.get(id)||'',history:approved.has(id),
    analytics:/\b(?:analy(?:st|sts|tics|sis)|data (?:engineer|scientist|science|engineering)|business intelligence|machine learning|consumer insights|pricing strategy|market research|fp&a|decision science)\b/i.test(job.title),
    early:/\b(?:interns?|internships?|co-?op|new grad(?:uate)?|entry[ -]level|early career|recent graduate)\b/i.test(job.title)};
}
module.exports={annotate};
