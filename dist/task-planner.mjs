import {escapeHtml as esc} from './core.mjs';
import {loadCareerModel,nextSteps} from './career-coach.mjs';
import {projectByRole} from './planner-projects.mjs';
import {isOpenJob} from './progress.mjs';
import {localDay,saveTask,setTaskCompleted,taskPriorities,taskTitleLimit} from './tasks.mjs';

const pageSize=3;
const searchIcon='<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="8.4" cy="8.4" r="5.7"/><path d="m12.8 12.8 4.6 4.6" stroke-linecap="round"/></svg>';
const arrow=back=>'<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(back?'m12 5-5 5 5 5':'m8 5 5 5-5 5')+'"/></svg>';

function button(action,text,style='hs-text',label=''){
  return `<button type="button" class="${style}" data-plan="${esc(action)}"${label?' aria-label="'+esc(label)+'"':''}>${text}</button>`;
}

function dueText(due,today){
  if(!due)return 'No due date';
  if(due===today)return 'Due today';
  const tomorrow=new Date(today+'T12:00:00');
  tomorrow.setDate(tomorrow.getDate()+1);
  if(due===localDay(tomorrow))return 'Due tomorrow';
  const date=new Date(due+'T12:00:00').toLocaleDateString('en-US',{
    month:'short',day:'numeric',year:due.slice(0,4)===today.slice(0,4)?undefined:'numeric'
  });
  return (due<today?'<span class="hs-due">Overdue</span> · ':'Due ')+date;
}

function editor({task,idea,number}){
  const brief=task?projectByRole.get(task.practiceRole):idea;
  const priority=task?.priority||'Medium';
  return `<form aria-label="Task details">
    ${brief?.detail?`<div><p class="hs-review-label">${number?number+' · ':''}${esc(brief.why)}</p>
      <p class="hs-blurb">${esc(brief.detail)}</p></div>`:''}
    <label>Task title<textarea name="title" rows="2" maxlength="${taskTitleLimit}" required>${esc(task?.title??idea?.title)}</textarea></label>
    <div class="hs-fields">
      <label>Due date (optional)<input type="date" name="due" value="${esc(task?.due)}"></label>
      <label>Priority<select name="priority">${taskPriorities.map(p=>`<option${p===priority?' selected':''}>${p}</option>`).join('')}</select></label>
    </div>
    <div role="alert" hidden></div>
    <div class="hs-actions">${button('cancel','Cancel')}<button type="submit" class="hs-primary">Save task</button></div>
  </form>`;
}

function upNext(tasks,ui,today){
  if(!tasks.length)return '';
  const shown=ui.expanded?tasks:tasks.slice(0,pageSize);
  const count=(shown.length<tasks.length?shown.length+' of ':'')+tasks.length+' open';
  return `<section>
    <div class="hs-bar"><h3>Up next<span class="hs-count">${count}</span></h3>
      ${tasks.length>pageSize?button('more',ui.expanded?'Show fewer':'Show all '+tasks.length):''}
    </div>
    ${shown.map(task=>{
      if(ui.edit?.task?.id===task.id)return editor(ui.edit);
      const brief=projectByRole.get(task.practiceRole);
      return `<div class="hs-row hs-task">
        <label class="hs-check"><input type="checkbox" data-complete="${esc(task.id)}" aria-label="Mark ${esc(task.title)} complete"></label>
        <div><h4>${esc(task.title)}</h4>
          <p class="hs-meta">${dueText(task.due,today)} · ${esc(task.priority)} priority</p>
          ${brief?`<details class="hs-brief"><summary>${esc(brief.why)}</summary><p>${esc(brief.detail)}</p></details>`:''}
        </div>
        ${button('edit:'+task.id,'Edit','hs-text','Edit '+task.title)}
      </div>`;
    }).join('')}
  </section>`;
}

function matches(library,selected,query=''){
  const term=query.toLowerCase().trim();
  return library.filter(item=>[item.role,item.title,item.detail].join(' ').toLowerCase().includes(term))
    .sort((a,b)=>a.role.localeCompare(b.role))
    .map(item=>`<button type="button" class="hs-match" data-plan="pick:${esc(item.role)}"${item.role===selected?' aria-current="true"':''}>
      ${esc(item.role)}${arrow(false)}</button>`).join('')||
    '<p class="hs-no-match" role="status">No matches. Try a different role or skill.</p>';
}

function roleBar(library,ui,total){
  if(ui.browse)return `<div class="hs-library">
    ${button('browse',arrow(true)+' Back to tasks','hs-browse')}
    <span class="hs-count">${library.length} ${library.length===1?'role':'roles'}</span>
  </div>
  <label class="hs-search">${searchIcon}<input type="search" placeholder="Search roles or tasks" aria-label="Search roles or tasks" autocomplete="off"></label>
  <div class="hs-matches">${matches(library,ui.selected)}</div>`;
  return `<div class="hs-library">
    ${library.length?button('browse',searchIcon+'Find a role','hs-browse'):''}
    ${total>pageSize?`<div class="hs-pager">
      <button type="button" data-plan="prev" aria-label="Previous roles"${ui.page===0?' disabled':''}>${arrow(true)}</button>
      <button type="button" data-plan="next" aria-label="Next roles"${(ui.page+1)*pageSize>=total?' disabled':''}>${arrow(false)}</button>
    </div>`:''}
  </div>`;
}

function suggestions(rows,library,ui,total,hasTasks){
  if(!rows.length&&!ui.browse){
    if(ui.edit?.from==='add')return editor(ui.edit);
    return `<div class="hs-empty"><h3>${hasTasks?'No more suggestions':'Start with a task'}</h3>
      <p class="hs-blurb">Save a job or add a career goal to get suggestions.</p>
      <div class="hs-actions">${button('add','Add a task','hs-primary')}
        ${library.length?button('browse',searchIcon+'Find a role','hs-browse'):''}</div>
    </div>`;
  }
  return `<div class="hs-bar"><h3>Suggested tasks</h3>
    ${!ui.browse&&ui.edit?.from!=='add'?button('add','<span aria-hidden="true">＋</span>Add my own'):''}
  </div>
  ${ui.edit?.from==='add'?editor(ui.edit):''}
  ${ui.edit?'':roleBar(library,ui,total)}
  ${ui.browse?'':rows.map((idea,i)=>{
    const action='review:'+i;
    if(ui.edit?.from===action)return editor(ui.edit);
    return `<div class="hs-row">
      <span class="hs-index">${i+1}</span>
      <div class="hs-copy">
        <div><h4>${esc(idea.title)}</h4>${idea.detail?`<p class="hs-blurb">${esc(idea.detail)}</p>`:''}</div>
        <p class="hs-source">${esc(idea.why)}</p>
      </div>
      ${button(action,'Review <span aria-hidden="true">→</span>','hs-review','Review '+idea.title)}
    </div>`;
  }).join('')}`;
}

function explanations(ui,hasIdeas,taskCount){
  if(ui.browse)return '';
  return (hasIdeas?`<details data-note="help"${ui.help?' open':''}>
    <summary>How suggestions work</summary>
    <p>Suggesting tasks based on your career goals, skills and saved opportunities. Build relevant experience and edit what you like.</p>
  </details>`:'')+(taskCount>1?`<details data-note="order"${ui.order?' open':''}>
    <summary>How your plan is ordered</summary>
    <p>Tasks are sorted by deadline, then priority. Your career goals determine which comes first if both are equal.</p>
  </details>`:'');
}

// Personal suggestions lead on open. Explicit role picks use the catalog order,
// keeping the selected role first within its group, independent of profile rank.
export function openTaskPlanner({openModal,modal,profile,record,getState,writeWorkspace,sessionOnly,onChange,linkJobs=()=>false}){
  openModal('Plan my next steps',`<div id="task-planner">
    <div class="hs-warning" hidden>Tasks are only saved for this session. Export your progress before closing.</div>
    <div class="hs-list"></div>
    <div role="alert" hidden></div><div role="status" class="hs-live"></div>
  </div>`,'');
  const root=modal.querySelector('#task-planner');
  const list=root.querySelector('.hs-list');
  const status=root.querySelector('[role=status]');
  const close=modal.querySelector('[data-action=close]');
  const active=()=>modal.open&&root.isConnected&&getState()?.profile.id===profile.id;
  const ui={page:0,expanded:false,browse:false,selected:null,edit:null,undo:null};
  const consumed=new Set();
  let model=null,tasks,library,items,rows;
  function update(){
    const plan=nextSteps(model,profile,getState(),record,localDay(),linkJobs());
    tasks=plan.queue.map(entry=>entry.task);
    library=plan.library;
    const ideas=plan.ideas.filter(idea=>!consumed.has(idea.title));
    if(ui.selected)items=library;
    else if(!ideas.length&&model)items=[];
    else items=[...ideas,...library.filter(item=>!ideas.some(idea=>idea.title===item.title))];
    ui.page=Math.min(ui.page,Math.max(0,Math.ceil(items.length/pageSize)-1));
  }
  function render(focus){
    const start=ui.page*pageSize;
    rows=items.slice(start,start+pageSize);
    const chosen=rows.findIndex(item=>item.role===ui.selected);
    if(chosen>0)rows.unshift(...rows.splice(chosen,1));
    for(const note of list.querySelectorAll('[data-note]'))ui[note.dataset.note]=note.open;
    list.innerHTML=upNext(tasks,ui,localDay())+
      (ui.undo?`<section><div class="hs-bar"><p>Task completed</p>${button('undo','Undo')}</div></section>`:'')+
      `<section>${suggestions(rows,library,ui,items.length,tasks.length)}</section>`+
      explanations(ui,rows.length,tasks.length);
    root.querySelector('.hs-warning').hidden=!sessionOnly();
    if(ui.edit)for(const control of list.querySelectorAll('button:not(form button),input[type=checkbox]'))control.disabled=true;
    if(focus){
      const target=focus==='title'?list.querySelector('textarea'):focus==='search'?list.querySelector('input[type=search]'):
        list.querySelector(`[data-plan="${CSS.escape(focus)}"]:enabled`);
      const control=target||list.querySelector('button:enabled')||close;
      if(focus==='title'){
        control.focus({preventScroll:true});
        control.form.scrollIntoView({block:'start'});
      }else{
        control.focus();
        if(focus==='review:0')control.closest('.hs-row').scrollIntoView({block:'nearest'});
      }
    }
  }
  function warn(message){
    const alert=list.querySelector('form [role=alert]')||root.querySelector(':scope > [role=alert]');
    alert.hidden=!message;
    alert.textContent=message;
  }
  async function commit(change,success){
    if(!active()||root.dataset.saving)return;
    warn('');
    const focused=document.activeElement;
    const controls=[close,...list.querySelectorAll(':is(input,button,select,textarea):enabled')];
    root.dataset.saving='true';
    for(const control of controls)control.disabled=true;
    try{
      const result=await writeWorkspace(change);
      if(!active()||!result.ownsView)return;
      ui.edit=null;
      update();
      onChange();
      if(result.changed)success();
      else {
        ui.undo=null;
        render('add');
        warn('Your list changed elsewhere. Check the updated tasks.');
      }
    }catch(error){
      if(active()){
        warn(error.message||'Could not save your changes. Try again.');
        queueMicrotask(()=>focused?.focus());
      }
    }finally{
      delete root.dataset.saving;
      for(const control of controls)control.disabled=false;
    }
  }
  function complete(id,done){
    return commit(next=>{
      const changed=setTaskCompleted(next.tasks,id,done);
      if(!changed||changed===next.tasks)return false;
      next.tasks=changed;
    },()=>{
      ui.undo=done?id:null;
      render(done?'undo':'edit:'+id);
      status.textContent=done?'Task completed':'Task restored';
    });
  }
  list.addEventListener('change',event=>{
    const checkbox=event.target;
    if(!checkbox.dataset.complete)return;
    checkbox.checked=false;
    complete(checkbox.dataset.complete,true);
  });
  list.addEventListener('submit',event=>{
    event.preventDefault();
    if(!ui.edit||!active()||root.dataset.saving)return;
    const {task,idea}=ui.edit;
    const values=Object.fromEntries(new FormData(event.target));
    if(!values.title.trim()){
      warn('Enter a task title.');
      event.target.elements.title.focus();
      return;
    }
    if(idea?.role)values.practiceRole=idea.role;
    const id=task?.id??crypto.randomUUID();
    commit(next=>{
      if(task){
        const current=next.tasks.find(t=>t.id===id);
        if(!current||current.completed||current.title!==task.title||current.due!==task.due||current.priority!==task.priority)return false;
      }
      if(idea?.role&&next.tasks.some(t=>t.practiceRole===idea.role))return false;
      // Recheck the exact source in the write transaction. A different tab may have closed it.
      if(idea?.sourceLeadId && linkJobs()){
        if(!isOpenJob(next.leads[idea.sourceLeadId],idea.sourceLeadId))return false;
        values.sourceLeadId=idea.sourceLeadId;
      }
      next.tasks=saveTask(next.tasks,values,id);
    },()=>{
      if(idea&&!idea.role){consumed.add(idea.title);update()}
      if(tasks.findIndex(t=>t.id===id)>=pageSize)ui.expanded=true;
      render('edit:'+id);
      status.textContent=task?'Task updated':'Added to your to-do list';
    });
  });
  list.addEventListener('input',event=>{
    if(event.target.type==='search')list.querySelector('.hs-matches').innerHTML=matches(library,ui.selected,event.target.value);
  });
  list.addEventListener('click',event=>{
    const action=event.target.closest('[data-plan]')?.dataset.plan;
    if(!action||!active()||root.dataset.saving)return;
    warn('');
    if(action==='cancel'){
      const original=ui.edit.from;
      ui.edit=null;
      render(original);
    }else if(action==='browse'){
      ui.browse=!ui.browse;
      render(ui.browse?'search':'browse');
    }else if(action==='more'){
      ui.expanded=!ui.expanded;
      render('more');
    }else if(action==='undo'){
      complete(ui.undo,false);
    }else if(action==='prev'||action==='next'){
      ui.page+=action==='next'?1:-1;
      const edge=ui.page===0||ui.page===Math.ceil(items.length/pageSize)-1;
      render(edge?(action==='prev'?'next':'prev'):action);
      status.textContent=rows.map(item=>item.why).join(', ');
    }else if(action.startsWith('pick:')){
      ui.selected=action.slice(5);
      items=library;
      ui.page=Math.floor(items.findIndex(item=>item.role===ui.selected)/pageSize);
      ui.browse=false;
      render('review:0');
      status.textContent=ui.selected+' practice shown first';
    }else{
      const task=action.startsWith('edit:')?tasks.find(t=>t.id===action.slice(5)):null;
      const i=action.startsWith('review:')?Number(action.slice(7)):-1;
      ui.edit={from:action,task,idea:rows[i],number:i+1};
      render('title');
    }
  });

  update();
  render();
  // Existing tasks and the full role directory work without a model download.
  // A late response must never replace a draft, search, or focused suggestion.
  loadCareerModel().then(loaded=>{
    if(!active())return;
    model=loaded;
    if(ui.edit||ui.browse||ui.selected||ui.page||root.dataset.saving||list.contains(document.activeElement))return;
    update();
    render();
  },()=>{ /* Keep the locally available practice tasks. */ });
}
