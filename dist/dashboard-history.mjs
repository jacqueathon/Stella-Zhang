// Navigational state only: never store profile data, answers, contacts or auth tokens in history.
const views = new Set(['home','jobs','radar','network','tasks','progress']);
const jobTabs = new Set(['live','feed','jobs','companies','saved','package']);
const networkTabs = new Set(['people','events','mentors','capital','discover']);
export function routeForHistory(route) {
  if (!views.has(route?.view)) return null;
  return {view:route.view, jobTab:jobTabs.has(route.jobTab)?route.jobTab:'live',
    networkTab:networkTabs.has(route.networkTab)?route.networkTab:'people',
    dossierId:route.view==='network'&&route.networkTab==='events'&&typeof route.dossierId==='string'
      ? route.dossierId.slice(0,200):null};
}
export function dashboardHistory(history, sessionKey) {
  // Job URLs and searches belong to this mount only. History gets an opaque number.
  const places=new Map();
  let sequence=0;
  const read = entry => entry?.hydraDashboard===sessionKey ? routeForHistory(entry.route):null;
  const remember = place => {
    const entry=history?.state;
    if(!read(entry))return;
    places.set(entry.position,place);
    if(places.size>40)places.delete(places.keys().next().value);
  };
  const recall = entry => read(entry) ? places.get(entry.position) : undefined;
  const write = (route, replace=false) => {
    const next=routeForHistory(route);
    if(!next||!history)return;
    const previous=read(history.state);
    if(!replace&&JSON.stringify(previous)===JSON.stringify(next))return;
    const entry={hydraDashboard:sessionKey,route:next,position:++sequence};
    // Leave the entry URL unchanged, including account query parameters.
    try {
      if(replace)history.replaceState(entry,'');
      else history.pushState(entry,'');
    } catch { /* A restricted browser can still use the dashboard's in-app navigation. */ }
  };
  return {read,write,remember,recall};
}
