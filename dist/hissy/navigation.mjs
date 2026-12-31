// Shared 24px icons for both Jobs disclosures.
export const brain=`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <path d="M12 5a3 3 0 0 0-6 0v.5A4 4 0 0 0 3 12a4.1 4.1 0 0 0 2 6.5A3.6 3.6 0 0 0 12 18V5a3 3 0 0 1 6 0v.5a4 4 0 0 1 3 6.5 4.1 4.1 0 0 1-2 6.5A3.6 3.6 0 0 1 12 18"/>
 <path d="M6 5.5q0 2 2 2.5m10-2.5q0 2-2 2.5M3 12q1-1 2.5-1m15.5 1q-1-1-2.5-1M8 16q0-3 4-3 4 0 4 3"/>
</svg>`
export const dish=`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <path d="M4 5a9 9 0 0 0 13 13L4 5Zm6.5 6.5 4-4M14 3a7 7 0 0 1 7 7m-7-4a4 4 0 0 1 4 4M6 16l-3 5h9l-1-2"/>
 <circle cx="14" cy="8" r="1" fill="currentColor" stroke="none"/>
</svg>`

// Shared disclosure controls for the guest shadow root and the account header.
export function menu(id,label,icon,items){
 return `<div class="hs-group"><button type="button" data-menu="${id}" aria-expanded="false" aria-controls="hs-${id}-links">${icon}<span>${label}</span></button>
   <div id="hs-${id}-links" class="hs-links" hidden>${items}</div></div>`
}

export function installMenus(root){
 const opened=()=>root.querySelector('.hs-group [aria-expanded="true"]')
 function set(button,expanded){
   button.setAttribute('aria-expanded',String(expanded))
   button.nextElementSibling.hidden=!expanded
 }
 function close(){
   const button=opened()
   if(button)set(button,false)
 }
 document.addEventListener('click',event=>{
   const button=event.composedPath().find(el=>el.matches?.('.hs-group [data-menu]')&&el.getRootNode()===root)
   const expand=button&&button!==opened()
   close()
   if(expand)set(button,true)
 },true)
 document.addEventListener('focusin',event=>{
   const button=opened()
   if(button&&!event.composedPath().includes(button.parentElement))close()
 },true)
 document.addEventListener('keydown',event=>{
   const button=opened()
   if(!button||event.key!=='Escape')return
   event.preventDefault()
   close()
   button.focus()
 },true)
 document.addEventListener('hs-appearance',close)
 window.addEventListener('hashchange',close)
}
