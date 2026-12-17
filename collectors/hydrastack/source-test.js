
'use strict';

// HydraStack Multi-Source Adapter Test
// Read-only: does not modify Supabase

const [provider, board] = process.argv.slice(2);

const supported = ['greenhouse', 'lever', 'ashby'];

if (!supported.includes(provider) || !board) {
  console.log(
    'Usage: node source-test.js <provider> <board>'
  );
  console.log('Providers: greenhouse, lever, ashby');
  process.exit(1);
}

async function getJSON(url) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json'
    },
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.json();
}

async function getJobs(provider, board) {
  const token = encodeURIComponent(board);

  if (provider === 'greenhouse') {
    const data = await getJSON(
      `https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`
    );

    return data.jobs.map(job => ({
      provider,
      external_id: String(job.id),
      title: job.title,
      location: job.location?.name || '',
      description: job.content || '',
      url: job.absolute_url
    }));
  }

  if (provider === 'lever') {
    const results = [];
    let skip = 0;
    const limit = 100;

    while (true) {
      const data = await getJSON(
        `https://api.lever.co/v0/postings/${token}?mode=json&skip=${skip}&limit=${limit}`
      );

      if (!Array.isArray(data)) {
        throw new Error('Unexpected Lever response');
      }

      results.push(...data);

      if (data.length < limit) break;

      skip += data.length;

      if (skip >= 10000) {
        throw new Error('Lever pagination safety limit reached');
      }
    }

    return results.map(job => ({
      provider,
      external_id: String(job.id),
      title: job.text,
      location: job.categories?.location || '',
      description: job.descriptionPlain || '',
      url: job.hostedUrl
    }));
  }

  if (provider === 'ashby') {
    const data = await getJSON(
      `https://api.ashbyhq.com/posting-api/job-board/${token}?includeCompensation=true`
    );

    return data.jobs
      .filter(job => job.isListed !== false)
      .map(job => ({
        provider,
        external_id: String(job.id || job.jobUrl),
        title: job.title,
        location: job.location || '',
        description: job.descriptionPlain || '',
        url: job.jobUrl
      }));
  }
}

async function main() {
  console.log(`Testing ${provider}: ${board}`);

  const jobs = await getJobs(provider, board);

  console.log('Jobs returned:', jobs.length);
  console.log('First five listings:');

  for (const job of jobs.slice(0, 5)) {
    console.log(`\n${job.title}`);
    console.log(`Location: ${job.location}`);
    console.log(`URL: ${job.url}`);
  }

  console.log('\nRead-only test completed.');
}

main().catch(error => {
  console.error('Test failed:', error.message);
  process.exitCode = 1;
});
