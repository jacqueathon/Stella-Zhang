'use strict';
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');

// Run the scheduled entry point in isolation with the real Supabase client.
// Emulate PostgREST projection and return the jobs in a different order.
if (process.argv[2] === '--save') {
  const jobs = [1, 2].map(id => ({
    id, title: 'Analyst ' + id, location: {name:'Irvine, CA'},
    absolute_url: 'https://job-boards.greenhouse.io/example/jobs/' + id
  }));
  global.fetch = async (input, init) => {
    const url = new URL(input.url || input);
    const table = url.pathname.split('/').pop();
    const body = init?.body && JSON.parse(init.body);
    if (url.hostname === 'boards-api.greenhouse.io') return Response.json({jobs});
    if (table === 'collector_sources') return Response.json([{
      employer_name:'Example', company_website:'https://example.org',
      provider:'greenhouse', board_token:'example', region_filter:'oc_la'
    }]);
    if (table === 'companies') return Response.json([{id:1}]);
    if (table === 'jobs') {
      if (!body) return Response.json([]);
      const keys = url.searchParams.get('select').split(',');
      return Response.json(body.map((row,i) => Object.fromEntries(
        keys.map(key => [key, key === 'id' ? i+101 : row[key]])
      )).reverse());
    }
    if (table === 'collector_runs') {
      if (body.status === 'success') console.log('Written',body.records_written);
      return Response.json({id:3});
    }
    if (table === 'job_source_records' || table === 'job_snapshots') {
      console.log(table,JSON.stringify(body));
      return new Response(null,{status:201});
    }
    throw Error('Unexpected request');
  };
  require('./collector-v5-local.cjs');
} else {
  require('node:test')('save matches returned rows by URL, including reordered responses', () => {
    const result = spawnSync(process.execPath,[__filename,'--save'],{
      encoding:'utf8',timeout:15000,
      env:{SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'mock',HYDRA_AI_MODEL:''}
    });
    assert.equal(result.status,0,result.stderr + result.stdout);
    const rows = table => JSON.parse(result.stdout.split('\n')
      .find(line=>line.startsWith(table+' ')).slice(table.length+1));
    const records = rows('job_source_records');
    assert.equal(records.length,2);
    for (const row of records) {
      assert.equal(row.provider,'greenhouse');
      assert.equal(row.external_id,String(row.job_id-100));
      assert.equal(row.source_url,'https://job-boards.greenhouse.io/example/jobs/'+row.external_id);
    }
    assert.deepEqual(rows('job_snapshots').map(row=>row.job_id).sort(),[101,102]);
    assert.match(result.stdout,/Written 2/);
  });
}
