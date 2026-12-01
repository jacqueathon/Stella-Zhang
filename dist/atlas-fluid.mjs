const reduced=()=>typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease='cubic-bezier(.19,.78,.23,1)';
export function reshape(from,to) {
 if(!from||!to||reduced()||!to.animate)return;
 const previous=from,next=[...to.querySelectorAll('[data-band]')];
 next.forEach((el,i)=>{if(!previous[i])return;
 const d=previous[i];
 if(!d||d==="none")return;const initial=d;
 el.animate([{d:initial},{d:'path("'+el.getAttribute('d')+'")'}],{duration:760+i*4,easing:ease});
 });
}
export function sampleSkill(button){
 const figure=button.closest('figure');if(!figure)return;
 for(const key of figure.querySelectorAll('[data-skill]'))key.setAttribute('aria-pressed',String(key===button));
 for(const section of figure.querySelectorAll('[data-section-cut]'))section.classList.toggle('is-lit',section.dataset.sectionCut===button.dataset.skill);
 const caption=figure.querySelector('.sample-caption');if(caption)caption.textContent=button.dataset.caption;
}
export function illuminate(el){
 if(reduced()||!el?.animate)return;
 el.animate([{transform:'scale(.91)',opacity:.65},{transform:'scale(1.06)',offset:.58},{transform:'scale(1)',opacity:1}],{duration:610,easing:ease});
}
