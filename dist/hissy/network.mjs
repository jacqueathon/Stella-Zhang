// Only Hissy's presentation uses this compact card list. The full collection
// still drives search, industry counts and the existing mind map.
export const contactBatch=6;

export function contactTools(coach, evidence, industries, icon, layouts){
  return `<section class="hs-contact-tools" aria-label="Networking shortcuts">
    <div class="hs-intro">
      <img src="/hissy/Hissy-Research.svg" width="72" height="72" alt="">
      <div><strong>Who could you learn from?</strong>
        <p>Try someone doing the job you want. Check their role before you write.</p></div>
      <div class="hs-shortcuts">
        <button class="btn outline" type="button" data-action="discover-shortcut" data-filter="peer">${icon('people')}Find practitioners</button>
        <button class="btn outline" type="button" data-action="discover-shortcut" data-filter="direct">LinkedIn profiles ${icon('arrow')}</button>
      </div>
    </div>
    <details class="hs-contact-details"><summary>Saved roles, match details and industries</summary>
      ${evidence}${industries}
    </details>
    <div class="hs-layout-row">
      <div class="coach-actions">${coach}</div>
      ${layouts}
    </div>
  </section>`;
}

// Leave focused controls intact on a bookmark toggle. On a changed filter,
// rebuild only the small visible slice instead of the whole directory.
export function showContactBatch(grid, people, card, limit, map, more, status){
  const shown=map?[]:people.slice(0,limit);
  const ids=JSON.stringify(shown.map(person=>person.id));
  if(grid.dataset.slice!==ids){
    grid.dataset.slice=ids;
    grid.querySelectorAll('.contact-card').forEach(node=>node.remove());
    grid.insertAdjacentHTML('afterbegin',shown.map(card).join(''));
  }
  more.hidden=map||shown.length===people.length;
  const total=people.length+' '+(people.length===1?'contact':'contacts');
  const message=map||shown.length===people.length?total:'Showing '+shown.length+' of '+total;
  if(status.textContent!==message)status.textContent=message;
}
