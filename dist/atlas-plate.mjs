export function skillProfile(role, profile) {
 const skills=new Set(profile.skills.map(s=>s.trim().toLowerCase()));
 return [...new Set(role?.tags||[])].map(label=>({label,matched:skills.has(label.trim().toLowerCase())}));
}
// One equally wide landform per role tag. Matched tags rise equally; others stay level.
export function plate(tags) {
 if(!tags.length)return '';
 const bands=[];
 const project=(u,v)=>[28+u*437+v*57,201+v*56].map(n=>n.toFixed(1));
 for(let j=0;j<38;j++){
  const v=j/37,points=[];
  for(let i=0;i<=168;i++){const u=i/(168),index=Math.min(tags.length-1,Math.floor(u*tags.length)),phase=u*tags.length-index;
   const z=tags[index].matched?110*Math.sin(Math.PI*phase)**1.8*Math.sin(Math.PI*v)**.8:0;
   const [x,y]=project(u,v);points.push((i?'L':'M')+x+' '+(y-z).toFixed(1));
  }
  bands.push('<path data-band style="--band:'+j+'" d="'+points.join('')+' l0 2 L'+project(0,v).join(' ')+' Z" fill="#15191e" stroke="'+(j===19?'#fff':'#9caeb9')+'" stroke-width="'+(j===19?1.4:.8)+'"/>');
 }
 const cuts=tags.map((tag,i)=>{
 const u=(i+.5)/tags.length;
 const pts=Array.from({length:38},(_,j)=>{const v=j/37,[x,y]=project(u,v);return (j?'L':'M')+x+' '+(y-(tag.matched?110*Math.sin(Math.PI*v)**.8:0)).toFixed(1)});
 return '<path class="sample-cut" data-section-cut="'+i+'" d="'+pts.join('')+'"/>';
 });
 return '<svg class="terrain" aria-hidden="true" viewBox="0 59 550 211"><g>'+bands.join('')+cuts.join('')+'</g></svg>';
}