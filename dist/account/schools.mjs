// Suggest names locally. Never send a résumé line without the user's selection.
const schools = [
  ['University of California, Irvine', 'UC Irvine', 'UCI'],
  ['University of California, Los Angeles', 'UC Los Angeles', 'UCLA'],
  ['University of Southern California', 'USC'],
  ['Irvine Valley College', 'IVC']
];
const normal = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function mentionsSchool(title,school){
  const key=normal(school);
  if(!key)return false;
  const names=schools.find(row=>row.some(n=>normal(n)===key)) || [school];
  const line=' '+normal(title)+' ';
  return names.some(n=>line.includes(' '+normal(n)+' '));
}
export function suggestSchools(source){
  const found=new Set();
  for(const line of source.split(/[\r\n|;•]/)){
    const known=schools.filter(([name])=>mentionsSchool(line,name));
    for(const [name] of known)found.add(name);
    if(known.length)continue;
    const part=line.trim().replace(/^education\s*:\s*/i,'').split(/\s[-–—]\s|\t|\s{2,}|\s+\d{4}/)[0];
    if(part.length<=120 && /\b(university|college|institute|polytechnic)\b/i.test(part) &&
      /^[\p{L}\p{M} .&’,()'-]+$/u.test(part))found.add(part);
  }
  return [...found].slice(0,10);
}

export function installSchoolPicker(form){
  const el=id=>form.querySelector('#'+id);
  const file=el('school-file'),source=el('school-source'),out=el('school-options');
  let revision=0;
  function reset(){
    revision++;
    file.value=source.value='';
    out.replaceChildren();
    el('school-tools').open=false;
  }
  function suggest(value){
    out.replaceChildren();
    for(const name of suggestSchools(value)){
      const button=document.createElement('button');
      button.type='button';
      button.className='secondary';
      button.textContent=name;
      button.onclick=()=>{
        form.elements.university.value=name;
        reset();
        form.elements.university.focus();
      };
      out.append(button);
    }
    if(!out.children.length)out.textContent='Enter your university or college above.';
  }
  source.oninput=()=>{revision++;file.value='';suggest(source.value);};
  file.onchange=async()=>{
    const ticket=++revision,f=file.files[0];
    source.value='';
    out.replaceChildren();
    if(!f)return;
    if(f.size>100000 || !/\.txt$/i.test(f.name)){
      out.textContent='Choose a .txt file under 100 KB or paste your education section.';
      return;
    }
    try{
      const value=await f.text();
      if(ticket===revision)suggest(value);
    }catch{if(ticket===revision)out.textContent='Paste your education section instead.';}
  };
  return reset;
}
