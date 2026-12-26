// Presence of dated ads does not establish a representative sample.
export function coverage(data, table) {
  if (!data?.firms?.length || !data.quarters) return '<p>Employer coverage unavailable.</p>';
  const {firms, quarters, first, last} = data;
  const rows = firms.map(({employer, gaps, scopes}) => {
    const missing = gaps ?? [];
    const n = quarters - missing.length;
    return [employer, n + '/' + quarters, (100*n/quarters).toFixed(2)+'%',
      Object.entries(scopes ?? {}).map(([scope,k]) => scope+' · '+k+'/'+quarters).join(', ') || 'No import',
      missing.length === quarters ? 'All quarters' : missing.join(', ') || 'None'];
  });
  const empty = firms.filter(f => f.gaps?.length === quarters).length;
  const full = firms.filter(f => !f.gaps?.length).length;
  const label = date => date.slice(0,4)+' Q'+Math.ceil(Number(date.slice(5,7))/3);
  return '<h3>Employer coverage · '+firms.length+' employers</h3>'+
    '<p>'+label(first)+' to '+label(last)+' · '+full+' with evidence every quarter · '+
    (firms.length-full-empty)+' partial · '+empty+' without dated ads</p>'+
    '<p>One dated ad marks a quarter as observed. Gaps mean unknown activity. Licensed coverage includes confirmed zeros and counts each quarter once per scope. Coverage alone does not establish forecast accuracy.</p>'+
    '<details><summary>Review missing quarters by employer</summary>'+
    table(['Employer','Observed','Coverage','Licensed quarters','Missing ad evidence'],rows)+'</details>';
}
