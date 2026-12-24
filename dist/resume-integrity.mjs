import {parseResume,resumeLimit} from './company-package.mjs';

const clean=value=>String(value).trim().replace(/\s+/g,' ');
const sort=values=>values.map(clean).sort();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function skillLine(line){
  const [,label='',rest='']=line.match(/^([^:,]{2,30}:\s*)?(.*)$/)||[];
  if (/[()]/.test(rest)||!rest.includes(',')) return [clean(line)];
  return [clean(label),...sort(rest.split(',').filter(x=>x.trim()))];
}
// Strict source fidelity: wording and entry attribution must stay the same; only
// reordering within an entry and comma-delimited skills is permitted. This
// validates source consistency, NOT employment credentials or truthfulness.
export function verifyResume(source,tailored){
  if(typeof source!=='string'||typeof tailored!=='string'||!source.trim()||!tailored.trim()||
     source.length>resumeLimit||tailored.length>resumeLimit)return {verified:false,reason:'A complete source and draft are required.'};
  const a=parseResume(source),b=parseResume(tailored);
  if(!a.sections.some(section=>section.entries.some(entry=>entry.bullets.length)))return {verified:false,reason:'No source evidence was found.'};
  if(!same(a.header.map(clean),b.header.map(clean))||a.sections.length!==b.sections.length)
    return {verified:false,reason:'The document header or section structure differs from the original.'};
  for(let i=0;i<a.sections.length;i++){
    const old=a.sections[i],next=b.sections[i];
    if(clean(old.title)!==clean(next.title)||old.entries.length!==next.entries.length)return {verified:false,reason:'A section or experience entry has changed.'};
    const skills=/skill/i.test(old.title);
    for(let j=0;j<old.entries.length;j++){
      const x=old.entries[j],y=next.entries[j];
      const lines=entry=>entry.lines.map(line=>skills?skillLine(line):clean(line));
      if(!same(lines(x),lines(y))||!same(sort(x.bullets),sort(y.bullets)))return {verified:false,reason:'Wording, attribution or a bullet differs from your source.'};
    }
  }
  return {verified:true,reason:'Source text preserved. This does not verify actual employment or credentials.'};
}
