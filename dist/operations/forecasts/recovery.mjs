const quarter = date => Math.ceil(Number(date.slice(5,7))/3);
const label = date => date.slice(0,4)+' Q'+quarter(date);
const groups = ['Professional','Intern / graduate','All roles'];

export function estimate(series, peers, column, season) {
  const missing = series.slice(-4).filter(row => !(row[column]>0));
  if (missing.length) return 'Missing '+missing.map(row => label(row[0])).join(', ');
  function evidence(rows) {
    const pairs = rows.slice(1).flatMap((r,i) => {
      const prior = rows[i][column], count = r[column];
      const distance = Date.parse(r[0])-Date.parse(rows[i][0]);
      if (distance<89*86400000 || distance>93*86400000 || quarter(r[0])!==season ||
          !(prior>0 && count>0)) return [];
      return [Number(count>=5 && count>=1.25*prior)];
    });
    return {n:pairs.length, hits:pairs.reduce((a,b)=>a+b,0)};
  }
  const own = evidence(series);
  if (!own.n) return 'No seasonal pair';
  const sample = peers.map(evidence).filter(x=>x.n);
  if (sample.length<5) return 'Below 5 peers';
  const rate = (1+sample.reduce((sum,x)=>sum+x.hits/x.n,0))/(sample.length+2);
  const pct = 100*(own.hits+2*rate)/(own.n+2);
  return pct.toFixed(2)+'% · '+own.hits+'/'+own.n+' · '+sample.length+' peers';
}

export function renderRecovery(data,table) {
  const order = [...data.companies].sort((a,b)=>
    (a.production===4?5:4-a.production)-(b.production===4?5:4-b.production) ||
    a.employer.localeCompare(b.employer));
  const dates = order[0]?.quarters.slice(-4) || [];
  const seasons = dates.map(row=>quarter(row[0]));
  const rows = order.map(c=>[c.employer,c.production+'/4',...[1,2,3].map(i=>
    c.quarters.slice(-4).map(row=>row[i]||'·').join(' / '))]);
  return '<h3>Regional history · '+order.length+' employers</h3>'+
    '<p>'+data.scans+' completed snapshots · '+data.finds+' new source IDs. '+
    (data.capacity?'':'Storage limit reached. Collection paused. ')+
    'New evidence changes these research estimates on refresh. Production eligibility is tracked separately.</p>'+
    table(['Employer','Production quarters',...groups],rows)+
    '<p>Counts in order for '+dates.map(row=>label(row[0])).join(', ')+
    '. A dot means no qualifying evidence. All roles also covers jobs outside these two groups. Internships and graduate roles require explicit title signals. Production uses its own professional rules.</p>'+
    '<h3>Experimental posting waves · separate from production</h3>'+
    '<p>Current quarter and following three. Production has a different volume and role breadth threshold. A wave means at least five observed adverts and a rise of at least 25% on the previous quarter. These estimates describe posting activity, not confirmed hires. Gaps in archive coverage can distort the rates.</p>'+
    '<p>Each percentage shows company waves / observed seasonal pairs and the number of other employers. The peer rate is smoothed towards 50% and counts as two additional observations. Four recent quarters, one seasonal pair and five peers are required. These estimates have not been calibrated.</p>'+
    groups.map((name,j)=>{
      const cells = order.map(c=>{
        const peers = order.filter(other=>other!==c).map(other=>other.quarters);
        const values = seasons.map(q=>estimate(c.quarters,peers,j+1,q));
        return [c.employer,...(values[0]?.startsWith('Missing')?[values[0],'—','—','—']:values)];
      });
      return '<details><summary>'+name+' · '+cells.filter(r=>r.some(v=>String(v).includes('%'))).length+
        ' employers with estimates</summary>'+table(['Employer',...dates.map(row=>
          (Number(row[0].slice(0,4))+1)+' Q'+quarter(row[0]))],cells)+'</details>';
    }).join('')+
    '<h3>Recent recovery attempts</h3>'+
    (data.events?.length?table(['UTC','Source','Snapshot cutoff','Result'],data.events.map(e=>
      [new Date(e.stamp).toISOString().slice(0,16),e.provider,e.cutoff,e.result])):'<p>No scans recorded.</p>')+
    '<p>Download or rate limit failures, unavailable revisions and unexpected file formats are retried after seven days, up to three attempts per snapshot. Check GitHub Actions for failures before logging.</p>';
}
