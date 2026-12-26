// Only the operator's aggregate RPC feeds this panel. All cell text uses the shared escaped table.
export function renderSupplement(data, table) {
  if (!data.cells.length) return '<p>No additional regional evidence yet.</p>';
  const leads = data.cells.filter(c => c.state === 'Gap with a lead');
  const count = rows => new Set(rows.map(r => r.employer)).size;
  const headline = '<h3>'+leads.length+' missing employer-quarters with leads across '+
    count(leads)+' priority employers</h3>';
  const description = '<p>These leads do not affect forecast eligibility or published percentages. '+
    'Local observations can overlap across sources. A dash means no extra evidence in this sample.</p>'+
    '<p>Analytics counts use employer, title, city and reported day because original IDs are missing. '+
    'Archive IDs exclude entries already in the same source in the vault. Neither sample measures actual hires.</p>';
  const sources = '<p>Sources · <a href="https://huggingface.co/datasets/lukebarousse/data_jobs" target="_blank" rel="noopener noreferrer">Luke Barousse, data_jobs (Apache 2.0)</a> · '+
    '<a href="https://www.kaggle.com/datasets/arshkon/linkedin-job-postings" target="_blank" rel="noopener noreferrer">Arsh Koneru, LinkedIn Job Postings v13 (CC BY-SA 4.0)</a>. '+
    'Filtered and grouped by HydraStack. Last import '+new Date(data.imported).toISOString().slice(0,10)+' UTC.</p>';
  const rows = data.cells.map(c=>[c.employer,c.q.slice(0,4)+' Q'+Math.ceil(Number(c.q.slice(5,7))/3),
    c.analytics||'—',c.archive||'—',c.state]);
  return headline+description+sources+table(['Employer','Quarter','Analytics observations','Extra archive IDs','Priority history'],rows);
}
