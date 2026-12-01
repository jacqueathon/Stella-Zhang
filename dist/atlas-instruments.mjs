import {skillProfile} from './atlas-plate.mjs';
import {progressStages} from './progress.mjs';
const path=(d,i)=>'<path style="--slice:'+i+'" d="'+d+'"/>';
const dot=(x,y,r,filled=false)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+(filled?'currentColor':'none')+'"/>';
const line=(x,y,X,Y,i)=>path('M'+x+' '+y+'L'+X+' '+Y,i);
export function stations(state,jobs,people,first,visibleStages){
 const leads=state.leads, tasks=state.tasks||[], done=tasks.filter(t=>t.completed).length;
 const skills=state.profile.skills, tags=skillProfile(first,state.profile),matched=tags.filter(t=>t.matched).length;
 const stages=progressStages.map(s=>visibleStages.get(s)?.length||0);
 const savedPeople=people.filter(p=>leads[p.id]).length, savedJobs=jobs.filter(j=>leads[j.id]).length;
 const values=[
 [matched+'/'+tags.length+' tags','Skills matching the first suggested role',tags.flatMap((t,i)=>Array.from({length:6},(_,k)=>{const dx=64/tags.length,x=15+i*dx,y=42+k;return path('M'+x+' '+y+'q'+dx/2+' '+(t.matched?-45:0)+' '+dx+' 0',k+i)})).join('')],
 [savedJobs+' saved',savedJobs+' saved of '+jobs.length+' research roles',jobs.map((j,i)=>'<path style="--slice:'+i+'" fill="'+(leads[j.id]?'currentColor':'none')+'" d="M'+(15+i*25/Math.max(1,jobs.length-1))+' '+(38-i*12/Math.max(1,jobs.length-1))+'l16 -20 30 4 -16 20Z"/>').join('')],
 [savedPeople+' saved',savedPeople+' saved contacts of '+people.length,people.map((p,i)=>{const a=i*2*Math.PI/people.length,x=(48+28*Math.cos(a)).toFixed(1),y=(29+15*Math.sin(a)).toFixed(1);return (leads[p.id]?line(48,29,x,y,i):'')+dot(x,y,2.6,!!leads[p.id])}).join('')+dot(48,29,4,true)],
 [(tasks.length-done)+' open',done+' completed of '+tasks.length+' tasks',Array.from({length:7},(_,i)=>'<ellipse cx="48" cy="'+(24+i*1.4)+'" rx="28" ry="12"/>').join('')+(tasks.length?'<ellipse cx="48" cy="24" rx="28" ry="12" pathLength="100" stroke-width="4" stroke-dasharray="'+(done/tasks.length*100)+' 100"/>':'')],
 [stages.reduce((a,b)=>a+b,0)+(stages.reduce((a,b)=>a+b,0)===1?' lead':' leads'),progressStages.map((s,i)=>s+': '+stages[i]).join(', '),stages.map((v,i)=>{const x=11+i*18,h=v*28/Math.max(1,...stages);return path('M'+x+' 43l8 -4 9 4 -8 4Z M'+x+' 43v-'+h+'l8 -4 9 4v'+h+' M'+x+' '+(43-h)+'l9 4 8 -4 M'+(x+9)+' '+(47-h)+'v'+h,i)}).join('')],
 [skills.length+' skills','One spoke per listed profile skill',skills.map((_,i)=>{const a=(i/(Math.max(1,skills.length)))*2*Math.PI,x=(48+26*Math.cos(a)).toFixed(2),y=(29+17*Math.sin(a)).toFixed(2);return line(48,29,x,y,i)+dot(x,y,3)}).join('')+dot(48,29,5,true)]
 ];return values.map(([brief,detail,body])=>({brief,detail,figure:'<svg class="instrument" aria-hidden="true" viewBox="0 0 96 60"><g>'+body+'</g></svg>'}));
}