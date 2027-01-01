// Supply rows from the authorised net42.shared view only. No private profile is transmitted.
import {contactsFor,teamFor} from '../../job-network.mjs';
export function recommend(rows,job,school='',limit=6){
 const contacts=rows.flatMap(({facts:f})=>{
  if(!f?.Name||!f.Title||!f.Employer||!/^https:\/\/www\.linkedin\.com\/in\/[\w-]{1,100}\/?$/.test(f.LinkedIn))return [];
  return [{name:f.Name,title:f.Title,company:f.Employer,linkedin:{url:f.LinkedIn},
    focus:f.Department||'',education:{schools:f.UCI==='Yes'?['University of California, Irvine']:[]}}];
 });
 return contactsFor(job.company,teamFor(job.title),contacts,school,limit).filter(r=>r.url);
}
