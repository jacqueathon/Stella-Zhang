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

export function installSchoolPicker(form, resume = {}){
  const el=id=>form.querySelector('#'+id);
  const file=el('school-file'),source=el('school-source'),out=el('school-options');
  // The prominent shortcut and the workspace editor share one optional file input.
  const tools=el('school-tools'), summary=tools.querySelector('summary');
  el('resume-start').onclick=()=>{
    el('profile-options').open=true;
    tools.open=true;
    file.focus();
  };
  const result=form.ownerDocument.createElement('p');
  result.id='review-result';
  result.className='wide field-help';
  result.setAttribute('role','status');
  tools.after(result);
  let revision=0;
  function reset(){
    revision++;
    resume.reading?.(false);
    file.value=source.value='';
    out.replaceChildren();
    tools.open=false;
    result.textContent='';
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
  source.oninput=()=>{revision++;resume.reading?.(false);result.textContent='';file.value='';suggest(source.value);};
  function finish(field) {
    reset();
    if (field) {
      result.textContent='Added to your draft. Save your workspace to keep changes.';
      form.elements[field].focus();
    } else summary.focus();
  }
  function render(module,sections) {
    module.showReview(form,out,module.reviewOptions(sections),finish);
    tools.open=true;
  }
  file.onchange=async()=>{
    const ticket=++revision,f=file.files[0];
    resume.reading?.(false);
    if(!f)return;
    const word=/\.docx$/i.test(f.name),pdf=/\.pdf$/i.test(f.name);
    if(word||pdf ? f.size>5*1024*1024 : !/\.txt$/i.test(f.name) || f.size>100000){
      file.value='';
      result.textContent='Choose a PDF or .docx file up to 5 MB, or a .txt file up to 100 KB. You can also add your résumé later.';
      return;
    }
    const current=()=>ticket===revision && file.files[0]===f;
    const permitted=await resume.approve(current);
    if(!current())return;
    file.value='';
    if(!permitted)return;
    resume.file?.(null);
    source.value='';
    out.replaceChildren();
    result.textContent='';
    resume.reading?.(true);
    out.textContent='Reading your résumé on this device…';
    try{
      const read=pdf ? import('./resume-file.mjs').then(reader=>reader.readResumePdf(f)) :
        word ? Promise.all([import('../company-docx.mjs'),f.arrayBuffer()])
          .then(([doc,bytes])=>doc.readResumeFile(f.name,new Uint8Array(bytes))) : f.text();
      const [module,value]=await Promise.all([import('./resume-review.mjs'),read]);
      if(ticket!==revision)return;
      const sections=module.sectionsForReview(value);
      if(sections.length)render(module,sections);
      else suggest(value.slice(0,12000));
      module.showWorkHistory(form,out,value);
      resume.file?.(value);
    }catch{
      if(ticket!==revision)return;
      file.value='';
      out.textContent=(pdf?'Try an unlocked PDF with selectable text and up to 12 pages. ':'Could not read that file. ')+
        'You can enter details manually or add your résumé later.';
    }finally{
      if(ticket===revision)resume.reading?.(false);
    }
  };
  return reset;
}
