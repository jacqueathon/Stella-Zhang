// Navigate through the visible workspace controls in either theme.
export async function openView(page,view){
  const nav=page.locator('.h-nav');
  const group={jobs:'jobs',radar:'jobs',tasks:'tasks',progress:'tasks'}[view];
  if(group)await nav.locator('[data-menu="'+group+'"]').click();
  if(view==='events'||view==='network'){
    return nav.locator('[data-tab="'+(view==='events'?'events':'people')+'"]').click();
  }
  await nav.locator('[data-action="nav"][data-view="'+view+'"]').click();
}
