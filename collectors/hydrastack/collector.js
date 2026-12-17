
'use strict';

require('dotenv').config();

const crypto = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');

const SAVE = process.argv.includes('--save');
const DELAY_MS = 1200;
const BATCH_SIZE = 100;

const COMPANIES = [
  {
    name: 'Anduril Industries',
    website: 'https://www.anduril.com',
    industry: 'Defence Technology',
    board: 'andurilindustries'
  },
  {
    name: 'MobilityWare',
    website: 'https://www.mobilityware.com',
    industry: 'Gaming',
    board: 'mobilityware'
  },
  {
    name: 'MediaAlpha',
    website: 'https://www.mediaalpha.com',
    industry: 'Marketing Technology',
    board: 'mediaalpha'
  },
  {
    name: 'AEG Worldwide',
    website: 'https://www.aegworldwide.com',
    industry: 'Entertainment',
    board: 'aegworldwide'
  },
  {
    name: 'Divergent Technologies',
    website: 'https://www.divergent3d.com',
    industry: 'Manufacturing Technology',
    board: 'divergent'
  },
  {
    name: 'Fanatics Collectibles',
    website: 'https://www.fanatics.com',
    industry: 'Sports Technology',
    board: 'fanaticscollectibles'
  }
];

const LOCAL_CITIES = [
  'Irvine', 'Costa Mesa', 'Newport Beach',
  'Santa Ana', 'Anaheim', 'Orange County',
  'Huntington Beach', 'Tustin', 'Lake Forest',
  'Aliso Viejo', 'Laguna Hills', 'Laguna Niguel',
  'Mission Viejo', 'Fullerton', 'Brea',
  'Cypress', 'Foothill Ranch',
  'Los Angeles', 'Santa Monica', 'Culver City',
  'El Segundo', 'Torrance', 'Long Beach',
  'Pasadena', 'Glendale', 'Burbank',
  'Beverly Hills', 'Marina del Rey',
  'Manhattan Beach', 'Hawthorne',
  'Inglewood', 'Playa Vista', 'West Hollywood',
  'Woodland Hills', 'Calabasas',
  'Carson', 'Gardena'
];

const TRACKS = [
  {
    name: 'Business Analytics',
    pattern: /business analyst|business intelligence|analytics analyst|insights analyst|strategy analyst/i
  },
  {
    name: 'Data & AI',
    pattern: /data analyst|data scientist|data engineer|machine learning|analytics engineer|AI engineer/i
  },
  {
    name: 'Marketing Analytics',
    pattern: /marketing analyst|growth analyst|marketing analytics|customer insights|market research|growth marketing/i
  },
  {
    name: 'Finance',
    pattern: /financial analyst|finance analyst|FP&A|investment analyst|pricing analyst|risk analyst/i
  },
  {
    name: 'Consulting & Strategy',
    pattern: /consultant|consulting|corporate strategy|business strategy/i
  },
  {
    name: 'Operations & Supply Chain',
    pattern: /operations analyst|supply chain|logistics analyst|procurement analyst|business operations/i
  },
  {
    name: 'Product Analytics',
    pattern: /product analyst|product analytics|product manager|product operations|product insights/i
  }
];

function isLocal(location) {
  const text = String(location || '').toLowerCase();

  return LOCAL_CITIES.some(city =>
    text.includes(city.toLowerCase())
  );
}

function classifyJob(job) {
  const title = String(job.title || '');

  const tracks = TRACKS
    .filter(track => track.pattern.test(title))
    .map(track => track.name);

  let seniority = 'unknown';

  if (/intern|internship|co-op/i.test(title)) {
    seniority = 'internship';
  } else if (/director|principal|vice president|chief|head of|staff/i.test(title)) {
    seniority = 'senior';
  } else if (/senior|manager|lead|sr\./i.test(title)) {
    seniority = 'experienced';
  } else if (/analyst|associate|junior|graduate|coordinator|specialist/i.test(title)) {
    seniority = 'early_career';
  }

  let relevance = 'low';

  if (tracks.length > 0) {
    relevance = ['internship', 'early_career'].includes(seniority)
      ? 'high'
      : 'possible';
  }

  return {
    msba_tracks: tracks,
    msba_relevance: relevance,
    seniority,
    classification_version: 1
  };
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function hashJob(job) {
  const content = JSON.stringify([
    job.title,
    job.location?.name || '',
    job.content || ''
  ]);

  return crypto
    .createHash('sha256')
    .update(content)
    .digest('hex');
}

function check(result, action) {
  if (result.error) {
    throw new Error(`${action}: ${result.error.message}`);
  }

  return result.data;
}

async function fetchJobs(company) {
  const endpoint =
    `https://boards-api.greenhouse.io/v1/boards/${company.board}/jobs?content=true`;

  const response = await fetch(endpoint, {
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    throw new Error(`Greenhouse HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!Array.isArray(data.jobs)) {
    throw new Error('Unexpected job feed response');
  }

  if (data.jobs.length === 0) {
    throw new Error('Empty feed - skipping this employer');
  }

  return data.jobs;
}

async function getCompanyId(db, company) {
  const existing = check(
    await db
      .from('companies')
      .select('id')
      .eq('website', company.website)
      .limit(1),
    'Find company'
  );

  if (existing.length > 0) {
    return existing[0].id;
  }

  const inserted = check(
    await db.from('companies')
      .insert({
        name: company.name,
        website: company.website,
        industry: company.industry,
        career_page_url:
          `https://job-boards.greenhouse.io/${company.board}`
      })
      .select('id')
      .single(),
    'Create company'
  );

  return inserted.id;
}

async function getExistingJobs(db, companyId) {
  const all = [];
  let start = 0;

  while (true) {
    const page = check(
      await db
        .from('jobs')
        .select('id,source_url,description_hash,last_changed_at,is_active')
        .eq('company_id', companyId)
        .order('id')
        .range(start, start + 499),
      'Read existing jobs'
    );

    all.push(...page);

    if (page.length < 500) break;

    start += page.length;
  }

  return all;
}

async function saveCompanyJobs(db, company, jobs) {
  const companyId = await getCompanyId(db, company);
  const now = new Date().toISOString();

  const existing = await getExistingJobs(db, companyId);

  const existingByUrl = new Map(
    existing.map(job => [job.source_url, job])
  );

  const uniqueJobs = Array.from(
    new Map(
      jobs.map(job => [job.absolute_url, job])
    ).values()
  );

  const run = check(
    await db.from('collector_runs')
      .insert({
        company_id: companyId,
        source_type: 'greenhouse',
        status: 'running',
        total_feed_jobs: jobs.length,
        local_jobs: uniqueJobs.length
      })
      .select('id')
      .single(),
    'Create collection run'
  );

  let written = 0;

  try {
    for (
      let start = 0;
      start < uniqueJobs.length;
      start += BATCH_SIZE
    ) {
      const batch = uniqueJobs.slice(
        start,
        start + BATCH_SIZE
      );

      const records = batch.map(job => {
        const old = existingByUrl.get(job.absolute_url);
        const hash = hashJob(job);

        const changed =
          !old ||
          old.description_hash !== hash ||
          !old.is_active;

        return {
          company_id: companyId,
          title: job.title,
          location: job.location?.name || '',
          description: job.content || '',
          source_url: job.absolute_url,
          source_job_id: String(job.id),
          description_hash: hash,
          last_seen_at: now,
          last_changed_at: changed
            ? now
            : old.last_changed_at || now,
          is_active: true,
          inactive_since: null,
          ...classifyJob(job)
        };
      });

      const saved = check(
        await db.from('jobs')
          .upsert(records, {
            onConflict: 'source_url'
          })
          .select(
            'id,title,location,description_hash,msba_tracks,msba_relevance,seniority'
          ),
        'Save jobs'
      );

      const snapshots = saved.map(job => ({
        run_id: run.id,
        job_id: job.id,
        observed_at: now,
        title: job.title,
        location: job.location,
        description_hash: job.description_hash,
        msba_tracks: job.msba_tracks,
        msba_relevance: job.msba_relevance,
        seniority: job.seniority,
        is_active: true
      }));

      check(
        await db.from('job_snapshots')
          .insert(snapshots),
        'Save historical snapshots'
      );

      written += saved.length;
    }

    check(
      await db.from('collector_runs')
        .update({
          status: 'success',
          finished_at: new Date().toISOString(),
          records_written: written
        })
        .eq('id', run.id),
      'Complete collection run'
    );

    return written;

  } catch (error) {
    await db.from('collector_runs')
      .update({
        status: 'failed',
        finished_at: new Date().toISOString(),
        error_message: error.message
      })
      .eq('id', run.id);

    throw error;
  }
}

async function main() {
  console.log('================================');
  console.log(' HYDRASTACK COLLECTOR v3.0');
  console.log('================================');
  console.log('Mode:', SAVE ? 'SAVE' : 'PREVIEW');

  let db = null;

  if (SAVE) {
    if (
      !process.env.SUPABASE_URL ||
      !process.env.SUPABASE_SECRET_KEY
    ) {
      throw new Error('Missing Supabase credentials');
    }

    db = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SECRET_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      }
    );
  }

  let totalLocal = 0;
  let totalSaved = 0;
  let failed = 0;

  for (const company of COMPANIES) {
    console.log(`\nChecking ${company.name}...`);

    try {
      const allJobs = await fetchJobs(company);

      const localJobs = allJobs.filter(job =>
        job.id &&
        job.title &&
        job.absolute_url &&
        isLocal(job.location?.name)
      );

      const classified = localJobs.map(classifyJob);

      const high = classified.filter(
        job => job.msba_relevance === 'high'
      ).length;

      console.log('Total jobs:', allJobs.length);
      console.log('OC/LA jobs:', localJobs.length);
      console.log('High relevance:', high);

      totalLocal += localJobs.length;

      if (SAVE && localJobs.length > 0) {
        const count = await saveCompanyJobs(
          db,
          company,
          localJobs
        );

        totalSaved += count;
        console.log('Saved/updated:', count);
      } else if (!SAVE) {
        for (const job of localJobs.slice(0, 3)) {
          console.log(
            `- ${job.title} | ${job.location?.name}`
          );
        }
      }

    } catch (error) {
      failed++;
      console.error('Error:', error.message);
    }

    await sleep(DELAY_MS);
  }

  console.log('\n================================');
  console.log(' COLLECTION SUMMARY');
  console.log('================================');
  console.log('Local jobs found:', totalLocal);
  console.log('Jobs saved/updated:', totalSaved);
  console.log('Employers failed:', failed);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error('Collector failed:', error.message);
  process.exitCode = 1;
});
