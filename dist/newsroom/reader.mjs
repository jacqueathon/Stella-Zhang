import {escapeText as esc,parsePost} from './markdown.mjs';

import {assignStyles,styles,artwork,pack,unpack} from './covers.mjs';

const home='/account/?view=newsroom';
const link=slug=>home+'&post='+encodeURIComponent(slug);

function details(post){
  const {style,text}=unpack(post.body);
  const {title,sections,html}=parsePost(text);
  const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(post.published));
  const minutes=Math.max(1,Math.ceil(text.trim().split(/\s+/).length/220));
  const {dark,mid,light,svg}=artwork(title,post.cover||style,post.slug);
  const colours=`style="--ink:${dark};--tone:${mid};--shine:${light}"`;
  return {title,sections,html,date,minutes,svg,colours,text};
}

function thumbnail(info){
  return `<div class="cover" aria-hidden="true" ${info.colours}>
    <b>hydrastack</b><strong>${esc(info.title)}</strong>${info.svg}</div>`;
}

function card(post){
  const info=details(post);
  const intro=info.text.split('\n').slice(1).map(line=>line.trim())
    .filter(line=>line&&!line.startsWith('#')).join(' ').replaceAll('**','').replace(/^[-*>] /,'');
  return `<a class="card" href="${esc(link(post.slug))}">
    ${thumbnail(info)}
    <small>${post.visible?'Product update':'Private draft'} · ${info.minutes} min read</small>
    <h2>${esc(info.title)}</h2><p>${esc(intro.slice(0,220))}</p>
    <footer>HydraStack team <time>${esc(info.date)}</time></footer></a>`;
}

function body(post){
  const {title,sections,html,date,minutes,svg,colours}=details(post);
  return `<header ${colours}><div class="banner"><small>Product update &nbsp; / &nbsp; ${esc(date)}</small>
    <h1>${esc(title)}</h1><div class="meta">HydraStack team &nbsp; · &nbsp; ${minutes} min read</div></div>${svg}</header>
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
    let choices;
    function refreshCovers(){
      choices=assignStyles(posts);
      for(const post of posts)post.cover=choices.get(post.slug);
    }
    refreshCovers();
    const button=(label,fn)=>{
      const el=document.createElement('button');
      el.type='button';el.textContent=label;el.onclick=fn;
      tools.append(el);
    };
    function read(post){
      tools.innerHTML=post?`<a href="${home}">← All articles</a>
        <small>${post.visible?'Member edition':'Private draft'}</small>`:'<h1>Latest articles</h1>';
      if(editor){
        if(post)button('Edit update',()=>edit(post));
        button('New update',()=>edit(null));
      }
      if(post)draw(story,post);
      else if(posts.length)story.innerHTML=`<div class="cards">${posts.map(card).join('')}</div>`;
      else story.textContent='No updates have been published.';
    }
    function edit(post){
      const previous=new URLSearchParams(location.search).get('post');
      tools.innerHTML='<small>Newsroom editor</small>';
      story.innerHTML=`<section class="compose">
        <div class="settings"><div><label>Edition date (Pacific)<input type="date" required></label>
        <label>Thumbnail style<select id="style"><option value="auto">Automatic</option>
        ${Object.entries(styles).map(([key,[name]])=>`<option value="${key}">${name}</option>`).join('')}
        </select></label></div><div id="sample"></div></div>
        <label>Paste your update<textarea rows="14" maxlength="60000" placeholder="# Headline&#10;&#10;Introduction&#10;&#10;### Section&#10;- First point"></textarea></label>
        <p>The first line is the title. Use ### for sections, **bold** for emphasis and - for lists. Preview below.</p>
        <div class="actions"><button id="publish"></button><button id="draft"></button><button id="cancel">Cancel</button></div>
        <p role="status"></p></section><small>Preview</small><div id="preview"></div>`;
      const get=id=>root.getElementById(id);
      const date=story.querySelector('input'), area=story.querySelector('textarea'), status=story.querySelector('[role=status]');
      date.value=post?.published||new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(new Date());
      const original=unpack(post?.body||'');
      const picker=get('style');
      const chosen=()=>picker.value==='auto'?choices.get(post?.slug??null):picker.value;
      area.value=original.text;
      picker.value=original.style;
      const update=()=>{
        const source=area.value.trim();
        area.maxLength=60000-pack('',chosen()).length;
        const sample={published:date.value||'2000-01-01',slug:post?.slug,body:pack(source||'Your headline',chosen())};
        get('sample').innerHTML=thumbnail(details(sample));
        if(!source||!date.value){get('preview').replaceChildren();return;}
        draw(get('preview'),sample);
      };
      let timer;
      picker.onchange=area.oninput=date.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(area.isConnected)update()},160)};
      update();
      get('cancel').onclick=()=>read(posts.find(p=>p.slug===previous));
      get('publish').textContent=post?.visible?'Publish changes':'Publish to members';
      get('draft').textContent=post?.visible?'Unpublish and save draft':'Save draft';
      async function save(visible){
        const source=area.value.trim();
        if(!active())return;
        if(!date.value||source.length<3||!parsePost(source).title){
          status.textContent='Choose a date and add a title and text.';return;
        }
        const payload=pack(source,chosen());
        if(payload.length>60000){status.textContent='Shorten the article or choose Automatic.';return;}
        if(visible&&!confirm('Publish this update to all signed-in HydraStack members?'))return;
        if(!visible&&post?.visible&&!confirm('Remove this update from member view and keep it as a draft?'))return;
        const controls=story.querySelectorAll('.compose button,input,textarea,select');
        controls.forEach(el=>el.disabled=true);
        status.textContent='Saving…';
        try{
          const {data:result,error}=await rpc('newsroom_save',{p_slug:post?.slug??null,p_revision:post?.revision??0,
            p_day:date.value,p_body:payload,p_visible:visible});
          if(!active())return;
          const saved=Array.isArray(result)?result[0]:result;
          if(error||!saved?.slug){
            status.textContent=error?.code==='40001'?'Another edit was saved. Copy your text and reload before editing again.':
              'Unable to save. Check your access and date. Future dates are for drafts only.';return;
          }
          if(post)posts.splice(posts.indexOf(post),1);
          posts.unshift(saved);
          posts.sort((a,b)=>b.published.localeCompare(a.published));
          history.replaceState(history.state,'',link(saved.slug));
          refreshCovers();
          read(saved);
          window.scrollTo(0,0);
        }catch{if(active())status.textContent='Save unconfirmed. Copy your text and reload before trying again.';}
        finally{controls.forEach(el=>el.disabled=false);}
      }
      get('publish').onclick=()=>save(true);
      get('draft').onclick=()=>save(false);
      area.focus();
    }
    const selected=new URLSearchParams(location.search).get('post');
    read(posts.find(p=>p.slug===selected));
  }catch{
    if(!active())return;
    story.innerHTML='<p role="alert">Updates are unavailable right now. <a href="/account/?view=newsroom">Try again</a></p>';
  }
}
