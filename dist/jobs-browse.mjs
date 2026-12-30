// Keep the original feed and any in-progress search intact when changing themes.
export function enhanceExplore(form, searchState, isHissy) {
  const fields=form.elements;
  const clear=form.querySelector('[type=reset]');
  const summary=form.querySelector('.z-filters summary');
  const placeholder=fields.keywords.placeholder;
  const count=document.createElement('span');
  const events=['input','change','submit','reset'];
  const extra=['place','company','h1b'];
  const filters=['keywords','scope',...extra];

  function update(event){
    const active=extra.filter(key=>fields[key].value).length;
    count.hidden=!active;
    count.textContent=active ? String(active) : '';
    clear.hidden=!filters.some(key=>fields[key].value || searchState.params?.[key]);
    if(event?.type==='reset')fields.keywords.focus();
  }
  function detach(){
    if(!count.parentNode)return;
    for(const type of events)form.removeEventListener(type,update);
    count.remove();
    fields.keywords.placeholder=placeholder;
    clear.hidden=false;
  }
  function apply(){
    if(isHissy())return detach();
    fields.keywords.placeholder='Search by job title or company';
    summary.append(count);
    // The feed's own submit and reset handlers run first and own the query.
    for(const type of events)form.addEventListener(type,update);
    update();
  }
  apply();
  document.addEventListener('hs-appearance',apply);
  return ()=>{
    document.removeEventListener('hs-appearance',apply);
    detach();
  };
}
