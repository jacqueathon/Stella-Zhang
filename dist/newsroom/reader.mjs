import {escapeText as esc,parsePost} from './markdown.mjs';

function illustration(){
  // The ridges are decorative. They do not encode hiring or forecast data.
  const paths=Array.from({length:38},(_,i)=>{
    const points=Array.from({length:121},(_,j)=>{
      const x=j*4;
      const y=156+2*i-(88-i*1.45)*Math.exp(-Math.pow((x-238+i*2)/77,2))
        -(37+i*.4)*Math.exp(-Math.pow((x-391-i*.6)/68,2))+Math.sin(x/35+i*.1)*9;
      return x+','+y.toFixed(1);
    });
    return '<polyline points="'+points.join(' ')+'"/>';
  });
  return `<svg viewBox="0 0 480 240" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
    <defs><pattern id="grid" patternUnits="userSpaceOnUse" width="32" height="32"><path d="M32 0H0V32" fill="none" stroke="#9cdcff" opacity=".17"/></pattern>
    <linearGradient id="wash"><stop stop-color="#2d3948"/><stop offset=".35" stop-color="#2d3948" stop-opacity="0"/></linearGradient></defs>
    <rect width="480" height="240" fill="url(#grid)"/>
    <circle cx="307" cy="100" r="57" fill="#ffdc9a"/>
    <g stroke="#95d8ff" fill="#2d3948" stroke-width=".85">${paths.join('')}</g>
    <rect width="480" height="240" fill="url(#wash)"/></svg>`;
}

function body(post){
  const {title,sections,html}=parsePost(post.body);
  const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(post.published));
  const minutes=Math.max(1,Math.ceil(post.body.trim().split(/\s+/).length/220));
  return `<header><div class="banner"><small>Product update &nbsp; / &nbsp; ${esc(date)}</small>
    <h1>${esc(title)}</h1><div class="meta">HydraStack team &nbsp; · &nbsp; ${minutes} min read</div></div>${illustration()}</header>
    <div class="layout"><aside><nav aria-label="Article sections"><small>In this update</small>
    ${sections.map((s,i)=>'<button data-index="'+i+'"><span>'+String(i+1).padStart(2,'0')+'</span>'+esc(s)+'</button>').join('')}</nav></aside>
    <article>${html}<button id="top">Back to top ↑</button></article></div>`;
}

function draw(story,post){
  story.innerHTML=body(post);
  const headings=story.querySelectorAll('h2');
  story.querySelectorAll('button[data-index]').forEach((button,i)=>button.onclick=()=>{
    headings[i].focus({preventScroll:true});
    headings[i].scrollIntoView({block:'start'});
  });
  story.querySelector('#top').onclick=()=>story.getRootNode().querySelector('.mast a').focus();
}

export async function mountNewsroom(host,client,active){
  const shell=document.createElement('div');
  host.replaceChildren(shell);
  const root=shell.attachShadow({mode:'open'});
  root.innerHTML=`<link rel="stylesheet" href="/newsroom/reader.css">
    <main><div class="mast"><a href="/account/" aria-label="HydraStack dashboard"><img src="/logo.svg" width="32" height="32" alt="">hydrastack</a>
    <i>Newsroom</i><a href="/account/">← Dashboard</a></div>
    <div class="tools"></div>
    <div id="story"><p role="status">Loading updates…</p></div></main>`;
  const story=root.getElementById('story'), tools=root.querySelector('.tools');
  const rpc=(method,args)=>client.rpc(method,args).abortSignal(AbortSignal.timeout(15000));
  try{
    const {data,error}=await rpc('newsroom_posts');
    if(!active())return;
    if(error||!Array.isArray(data?.posts))throw Error();
    const posts=data.posts, editor=data.editor===true;
    const button=(label,fn)=>{
      const el=document.createElement('button');
      el.type='button';el.textContent=label;el.onclick=fn;
      tools.append(el);
    };
    function read(post){
      tools.innerHTML='<small>'+(post&&!post.visible?'Private draft':'Member edition')+'</small>';
      if(posts.length>1){
        const select=document.createElement('select');
        select.setAttribute('aria-label','Choose an update');
        posts.forEach((p,i)=>select.add(new Option((p.visible?'':'Draft · ')+parsePost(p.body).title,String(i))));
        select.value=String(posts.indexOf(post));
        select.onchange=()=>read(posts[Number(select.value)]);
        tools.append(select);
      }
      if(editor){
        if(post)button('Edit update',()=>edit(post));
        button('New update',()=>edit(null));
      }
      if(post)draw(story,post);
      else story.textContent='No updates have been published.';
    }
    function edit(post){
      tools.innerHTML='<small>Newsroom editor</small>';
      story.innerHTML=`<section class="compose">
        <label>Edition date (Pacific)<input type="date" required></label>
        <label>Paste your update<textarea rows="14" maxlength="60000" placeholder="# Headline&#10;&#10;Introduction&#10;&#10;### Section&#10;- First point"></textarea></label>
        <p>The first line is the title. Use ### for sections, **bold** for emphasis and - for lists. Preview below.</p>
        <div class="actions"><button id="publish"></button><button id="draft"></button><button id="cancel">Cancel</button></div>
        <p role="status"></p></section><small>Preview</small><div id="preview"></div>`;
      const get=id=>root.getElementById(id);
      const date=story.querySelector('input'), area=story.querySelector('textarea'), status=story.querySelector('[role=status]');
      date.value=post?.published||new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(new Date());
      area.value=post?.body||'';
      const update=()=>{
        const source=area.value.trim();
        if(!source||!date.value){get('preview').replaceChildren();return;}
        draw(get('preview'),{published:date.value,body:source});
      };
      let timer;
      area.oninput=date.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(area.isConnected)update()},160)};
      update();
      get('cancel').onclick=()=>read(post||posts[0]);
      get('publish').textContent=post?.visible?'Publish changes':'Publish to members';
      get('draft').textContent=post?.visible?'Unpublish and save draft':'Save draft';
      async function save(visible){
        const source=area.value.trim();
        if(!active())return;
        if(!date.value||source.length<3||!parsePost(source).title){
          status.textContent='Choose a date and add a title and text.';return;
        }
        if(visible&&!confirm('Publish this update to all signed-in HydraStack members?'))return;
        if(!visible&&post?.visible&&!confirm('Remove this update from member view and keep it as a draft?'))return;
        const controls=story.querySelectorAll('.compose button,input,textarea');
        controls.forEach(el=>el.disabled=true);
        status.textContent='Saving…';
        try{
          const {data:result,error}=await rpc('newsroom_save',{p_slug:post?.slug??null,p_revision:post?.revision??0,
            p_day:date.value,p_body:source,p_visible:visible});
          if(!active())return;
          const saved=Array.isArray(result)?result[0]:result;
          if(error||!saved?.slug){
            status.textContent=error?.code==='40001'?'Another edit was saved. Copy your text and reload before editing again.':
              'Unable to save. Check your access and date. Future dates are for drafts only.';return;
          }
          if(post)posts.splice(posts.indexOf(post),1);
          posts.unshift(saved);
          posts.sort((a,b)=>b.published.localeCompare(a.published));
          read(saved);
        }catch{if(active())status.textContent='Save unconfirmed. Copy your text and reload before trying again.';}
        finally{controls.forEach(el=>el.disabled=false);}
      }
      get('publish').onclick=()=>save(true);
      get('draft').onclick=()=>save(false);
      area.focus();
    }
    read(posts[0]);
  }catch{
    if(!active())return;
    story.innerHTML='<p role="alert">Updates are unavailable right now. <a href="/account/?view=newsroom">Try again</a></p>';
  }
}
