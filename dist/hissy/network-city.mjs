import {escapeHtml as esc} from '../core.mjs';
import {groupByIndustry} from '../network-map.mjs';
import {cityBlocks} from './city-blocks.mjs';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const controls=[['out','Zoom out','−'],['home','Fit city','100%'],['in','Zoom in','+']];
export function networkCity(people){
  const groups=groupByIndustry(people);
  if(!groups.length)return '<div id="contactMap" class="notice">No contacts match these filters. Try another search.</div>';
  const cols=Math.ceil(Math.sqrt(groups.length)),rows=Math.ceil(groups.length/cols);
  const slots=groups.map(({industry},i)=>({industry,x:(i%cols-Math.floor(cols/2))*2,y:(Math.floor(i/cols)-Math.floor(rows/2))*2}));
  const signs=groups.map(({industry,people},i)=>
    `<button type="button" class="nc-sign" data-lot="${i}" aria-expanded="false" style="left:${slots[i].x*120}px;top:${slots[i].y*67.2+34}px">
       <strong>${esc(industry)}</strong><span>${people.length}</span></button>`).join('');
  const lists=groups.map(({industry,people},i)=>
    `<section hidden aria-label="${esc(industry)}"><h3>${esc(industry)}</h3>
    ${people.map(p=>`<button type="button" data-action="person" data-id="${esc(p.id)}"><strong>${esc(p.name)}</strong><small>${esc(p.title)} · ${esc(p.company)}</small></button>`).join('')}</section>`).join('');
  return `<hs-network-city id="contactMap" role="region" aria-label="Network city" data-cols="${cols}" data-rows="${rows}">
    <div class="nc-view" tabindex="0" aria-label="Drag to pan, scroll to zoom, or use arrow keys and plus or minus">
      <div class="nc-world">${cityBlocks(slots)}${signs}</div>
    </div>
    <div class="nc-toolbar"><img src="/hissy/logo.svg" width="42" height="32" alt=""><b>Network City</b>
      <span>Drag to move · Scroll to zoom</span>
      ${controls.map(([key,label,content])=>`<button type="button" data-camera="${key}" aria-label="${label}" title="${label}">${content}</button>`).join('')}
    </div>
    <aside hidden><button type="button" class="nc-close" aria-label="Close contacts">×</button>${lists}</aside>
  </hs-network-city>`;
}

if(globalThis.customElements && !customElements.get('hs-network-city')){
  customElements.define('hs-network-city',class extends HTMLElement{
    connectedCallback(){
      // The dashboard inserts the custom element as part of a larger HTML string.
      queueMicrotask(()=>{if(this.isConnected&&!this.observer)this.mount()});
    }
    disconnectedCallback(){
      this.observer?.disconnect();
      this.observer=null;
      this.events?.abort();
    }
    mount(){
      this.events=new AbortController();
      const on=(node,name,fn,options={})=>node.addEventListener(name,fn,{...options,signal:this.events.signal});
      const view=this.querySelector('.nc-view'),world=this.querySelector('.nc-world');
      const panel=this.querySelector('aside'),close=panel.querySelector('.nc-close');
      const cols=Number(this.dataset.cols),rows=Number(this.dataset.rows);
      const cx=cols%2?0:-120,cy=(rows%2?0:-67.2)-18;
      const width=cols*240,height=rows*134.4+50;
      const button=k=>this.querySelector('[data-camera="'+k+'"]');
      let scale=1,x=0,y=0,min=.5,active=null;
      const draw=()=>{
        x=clamp(x,-width*scale/2,width*scale/2);
        y=clamp(y,-height*scale/2,height*scale/2);
        world.style.transform='translate('+x+'px,'+y+'px) scale('+scale+') translate('+(-cx)+'px,'+(-cy)+'px)';
        button('home').textContent=Math.round(scale*100)+'%';
        button('in').disabled=scale>=2.6;
        button('out').disabled=scale<=min;
      };
      const fit=()=>{
        x=y=0;
        const overview=Math.min(1.3,view.clientWidth/width,view.clientHeight/height);
        min=Math.min(.65,overview);
        scale=Math.max(.78,overview);
        draw();
      };
      const zoom=(factor,px=0,py=0)=>{
        const next=clamp(scale*factor,min,2.6);
        x=px-(px-x)*next/scale;
        y=py-(py-y)*next/scale;
        scale=next;
        draw();
      };
      this.observer=new ResizeObserver(fit);
      this.observer.observe(view);
      fit();
      on(button('in'),'click',()=>zoom(1.25));
      on(button('out'),'click',()=>zoom(.8));
      on(button('home'),'click',()=>{fit();scale=Math.min(scale,view.clientWidth/width,view.clientHeight/height);draw()});
      on(view,'wheel',e=>{
        if(e.ctrlKey||e.metaKey||!e.deltaY)return;
        const rect=view.getBoundingClientRect();
        const before=scale;
        zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-180,180)*.002),e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2);
        if(before!==scale)e.preventDefault();
      },{passive:false});
      const release=()=>{
        if(active)active.setAttribute('aria-expanded','false');
        active=null;panel.hidden=true;
      };
      const dismiss=()=>{const last=active;release();last?.focus({preventScroll:true})};
      on(close,'click',dismiss);
      on(this,'keydown',e=>{
        if(e.key==='Escape'&&active){dismiss();return}
        if(!view.contains(e.target))return;
        if(e.key==='+'||e.key==='=')zoom(1.25);
        else if(e.key==='-')zoom(.8);
        else if(e.key==='ArrowLeft')x+=65;
        else if(e.key==='ArrowRight')x-=65;
        else if(e.key==='ArrowUp')y+=65;
        else if(e.key==='ArrowDown')y-=65;
        else return;
        e.preventDefault();draw();
      });
      const open=sign=>{
        if(active===sign){dismiss();return}
        release();active=sign;
        sign.setAttribute('aria-expanded','true');
        panel.querySelectorAll('section').forEach((s,i)=>s.hidden=i!==Number(sign.dataset.lot));
        panel.hidden=false;panel.scrollTop=0;close.focus({preventScroll:true});
      };
      on(view,'focusin',e=>{
        if(!e.target.matches('.nc-sign')||!e.target.matches(':focus-visible')||drag)return;
        const r=e.target.getBoundingClientRect(),v=view.getBoundingClientRect();
        if(r.left>=v.left&&r.top>=v.top&&r.right<=v.right&&r.bottom<=v.bottom)return;
        x=(cx-e.target.offsetLeft)*scale;y=(cy-e.target.offsetTop+34)*scale;draw();
      });
      let drag=null,moved=false,pinch=null;
      const touches=new Map();
      const distance=()=>{
        const [a,b]=touches.values();
        return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      };
      on(view,'pointerdown',e=>{
        if(e.pointerType==='touch'){
          touches.set(e.pointerId,e);
          if(touches.size===2){
            const [a,b]=touches.values(),rect=view.getBoundingClientRect();
            pinch={distance:distance(),x:(a.clientX+b.clientX-rect.left-rect.right)/2,y:(a.clientY+b.clientY-rect.top-rect.bottom)/2};
            moved=true;drag=null;return;
          }
        }
        if(e.button!==0||!e.isPrimary)return;
        moved=false;drag={id:e.pointerId,x,y,px:e.clientX,py:e.clientY};
      });
      on(view,'pointermove',e=>{
        if(touches.has(e.pointerId))touches.set(e.pointerId,e);
        if(pinch){
          const next=distance();
          if(next&&pinch.distance)zoom(next/pinch.distance,pinch.x,pinch.y);
          pinch.distance=next;return;
        }
        if(!drag||drag.id!==e.pointerId)return;
        const dx=e.clientX-drag.px,dy=e.clientY-drag.py;
        if(!moved&&Math.hypot(dx,dy)<5)return;
        if(!moved){view.setPointerCapture(e.pointerId);view.classList.add('moving');moved=true}
        x=drag.x+dx;y=drag.y+dy;draw();
      });
      const end=e=>{
        touches.delete(e.pointerId);
        if(touches.size<2)pinch=null;
        if(drag?.id===e.pointerId||!touches.size){drag=null;view.classList.remove('moving')}
      };
      on(window,'pointerup',end);on(window,'pointercancel',end);
      on(view,'click',e=>{
        if(moved&&e.detail)return;
        const sign=e.target.closest('.nc-sign');
        if(sign)open(sign);else release();
      });
    }
  });
}
