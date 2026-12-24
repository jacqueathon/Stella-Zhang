// Navigational state only: never store profile data, answers, contacts or auth tokens in history.
const views = new Set(['home','jobs','network','tasks','progress']);
const jobTabs = new Set(['live','feed','jobs','companies','package']);
const networkTabs = new Set(['people','events','mentors','capital']);
export function routeForHistory(route) {
  if (!views.has(route?.view)) return null;
  return {view:route.view, jobTab:jobTabs.has(route.jobTab)?route.jobTab:'live',
    networkTab:networkTabs.has(route.networkTab)?route.networkTab:'people',
    dossierId:route.view==='network'&&route.networkTab==='events'&&typeof route.dossierId==='string'
      ? route.dossierId.slice(0,200):null};
}
export function dashboardHistory(history, sessionKey) {
  const read = entry => entry?.hydraDashboard===sessionKey ? routeForHistory(entry.route):null;
  const write = (route, replace=false) => {
    const next=routeForHistory(route);
    if(!next||!history)return;
    const previous=read(history.state);
    if(!replace&&JSON.stringify(previous)===JSON.stringify(next))return;
    const entry={hydraDashboard:sessionKey,route:next};
    // Leave the entry URL unchanged, including account query parameters.
    try {
      if(replace)history.replaceState(entry,'');
      else history.pushState(entry,'');
    } catch { /* A restricted browser can still use the dashboard's in-app navigation. */ }
  };
  return {read,write};
}
