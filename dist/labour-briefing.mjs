import {escapeHtml as esc} from './core.mjs';

// Dated reports complement the rolling BLS headline. The timestamp is the
// release time, not the observation period. Only include a recent edition.
const reports=[
  {
    issued:'2026-12-30T15:00:00Z',source:'US Bureau of Labor Statistics',
    title:'Los Angeles–Long Beach–Anaheim added 55,100 payroll jobs in a year',
    detail:'The metro area had 0.9% more nonfarm jobs in November 2026 than a year earlier, before seasonal adjustment.',
    url:'https://www.bls.gov/news.release/metro.htm'
  },
  {
    issued:'2026-12-29T13:41:00Z',source:'Express / Harris Poll',survey:true,
    title:'60% of US hiring managers surveyed expect their companies to add staff',
    detail:'The survey asked 1,001 decision-makers about the first half of 2027. The figure was 66% a year earlier.',
    url:'https://www.prnewswire.com/news-releases/2027-hiring-forecast-84-of-us-hiring-managers-remain-positive-despite-persistent-talent-shortages-302975372.html'
  },
  {
    issued:'2026-12-22T15:00:00Z',source:'The Conference Board',survey:true,
    title:'More US consumers say jobs are hard to find',
    detail:'In December, 20.4% of respondents said jobs were difficult to get, up from 17.9% in November.',
    url:'https://www.prnewswire.com/news-releases/us-consumer-confidence-retreated-in-december-302973651.html'
  }
];
const day=86400000;
const stamp=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});

export function dailyArticle(article,now){
  if(typeof article?.title!=='string'||typeof article.date!=='string'||typeof article.url!=='string')return null;
  const title=article.title.trim(),time=Date.parse(article.date);
  if(title.length<12||title.length>200||title.split(/\s+/).length>25||/[<>\x00-\x1f]/.test(title))return null;
  if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==article.date||time>now||now-time>=7*day)return null;
  const url=article.url;
  if(!/^https:\/\/www\.bls\.gov\/opub\/ted\/20\d\d\/[a-z0-9-]+\.htm$/.test(url)||!url.includes('/ted/'+article.date.slice(0,4)+'/'))return null;
  return {issued:article.date,source:'US Bureau of Labor Statistics',title,detail:'The Economics Daily',url};
}

let cached;
export function fetchDailyArticle(now=Date.now()){
  // Shared public news only. No profiles, cookies, searches or referrers.
  if(cached&&now<cached.until)return cached.value;
  const value=fetch('/api/labour-news',{credentials:'omit',referrerPolicy:'no-referrer',
    redirect:'error',signal:AbortSignal.timeout(2800)})
    .then(r=>r.ok&&r.headers.get('content-type')?.includes('application/json')?r.json():null)
    .then(data=>data?.item||null).catch(()=>null);
  cached={until:now+3600000,value};
  return value;
}

export function labourItems(now,article){
  const recent=reports.filter(r=>Date.parse(r.issued)<=now&&now-Date.parse(r.issued)<(r.survey?28:14)*day);
  const daily=dailyArticle(article,now);
  if(daily)recent.push(daily);
  return recent.sort((a,b)=>Date.parse(b.issued)-Date.parse(a.issued)).map(r=>{
    const description=r.source+' · '+stamp.format(Date.parse(r.issued))+' · '+r.detail;
    return '<li><div><strong>'+esc(r.title)+'</strong><small>'+esc(description)+'</small></div>'+
      '<a class="mr-source" data-topic="'+(r.survey?'survey':'source')+'" href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer" aria-label="Read '+esc(r.source)+' report, opens in a new tab">'+
      (r.survey?'Read survey':'Read report')+' ↗</a></li>';
  });
}
