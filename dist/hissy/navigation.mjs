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
