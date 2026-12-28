import {escapeHtml as esc} from './core.mjs';
import {advice,companyNote} from './job-intelligence.mjs';

// The URL is the same stable key used by Saved jobs. No profile enters this call.
export async function requestReport(save,send) {
  if(!await save())return null;
  return send();
}

export function opportunity(name,title,description,verified,reason,now=Date.now()){
  const tips=advice(title,description,[],companyNote(name,title,now));
  const heading='<div class="z9-kicker">Z2.0ai · Opportunity overview</div>';
  if(verified?.context && verified.question)
    return {html:heading+'<p>'+esc(verified.context)+'</p>',ask:verified.question};
  const specific=tips.lead || (tips.hypothesis.startsWith('My read is')?tips.hypothesis.replace('My read is that the team may need someone','The posting suggests the team may need someone'):null);
  const terms=['forecasting','budgeting','product launches','campaign management','project management','data analysis','financial reporting','customer acquisition','business development','risk management','quality assurance','inventory management','machine learning','software development','process improvement','stakeholder management','testing','procurement','recruiting','operations'];
  const focus=terms.filter(term=>description.toLowerCase().includes(term)).slice(0,3);
  const detail=specific || (focus.length?
    'The posting mentions '+new Intl.ListFormat('en-GB').format(focus)+'. Ask which of these areas takes up most of the team’s time.' :
    'For this '+title+' opportunity at '+name+', the hiring reason is unclear. Ask what the new hire will own in their first month.');
  const next=tips.watch || 'Check which responsibilities the team expects you to take on first and how it measures success.';
  return {html:heading+'<p>'+esc(detail)+'</p>'+(reason?'<p>'+reason+'</p>':'')+
    '<p>'+esc(next)+'</p>',ask:tips.ask};
}

export function reportControl(job) {
  return '<div class="z12-request" hidden><button class="btn" type="button" data-action="request-report" data-listing="'+
    esc(job.id)+'">Save &amp; request my personalised report</button>'+
    '<small>Use my saved skills and career goals for this job. HydraStack’s AI worker and reviewer will process them. No résumé file is sent. Check My progress for the result or to cancel.</small></div>';
}
export function reportBody(result,link) {
  const state=result?.state;
  const message={
    queued:'Queued. You can leave this page and check My progress later.',
    processing:'Your report is being prepared.',
    review:'Your report is awaiting review.',
    held:'This draft was withheld. The job overview is still available.',
    stale:'The inputs changed or the report expired. Open the current job to request a fresh report.',
    none:'No report requested. Open this job in Jobs to request one.',
    busy:'You have ten reports in progress. Wait for a result or cancel one before requesting another.',
    unavailable:'The current posting or profile is unavailable.',
    paused:'Requests are paused. Your saved jobs are still available.',
    cancelled:'Report removed. Your job remains saved.'
  }[state];
  const report=state==='ready' && result.report;
  const sections=[['What the role involves','role'],['How your experience fits','fit'],
    ['Application strategy','strategy'],['Interview preparation','interview'],
    ['Who to contact','contacts'],['Ask the hiring manager','question']];
  const body=report ? sections.filter(([,key])=>report[key]).map(([heading,key])=>
    '<h3>'+heading+'</h3><p>'+esc(report[key])+'</p>').join('') :
    '<p role="status">'+esc(message || 'Could not confirm your report status. Check again in My progress.')+'</p>';
  const button=(action,label)=>'<button class="btn outline" type="button" data-action="'+action+'" data-id="'+esc(link)+'">'+label+'</button>';
  return body+(['queued','processing','review'].includes(state)?button('report-status','Check status'):'')+
    (['processing','queued','review','held','ready','stale','unavailable'].includes(state)?
      button('report-remove',report?'Delete report':'Cancel and remove request'):'');
}
