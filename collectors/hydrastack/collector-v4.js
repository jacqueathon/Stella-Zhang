
'use strict';

// =============================================
// HYDRASTACK COLLECTOR v4.0
// Greenhouse + Lever + Ashby
// Supabase-driven employer registry
//
// Preview:
//   node collector-v4.js
//
// Preview all locations:
//   node collector-v4.js --all-regions
//
// Save OC/LA jobs:
//   node collector-v4.js --save
// =============================================

require('dotenv').config();

const crypto = require('node:crypto');
const expansion = require('./expansion.cjs');
const {createBoardRun} = require('./board-reads.cjs');
const { createClient } = require('@supabase/supabase-js');

const SAVE = process.argv.includes('--save');
const ALL_REGIONS = process.argv.includes('--all-regions');

const BATCH_SIZE = 100;
const REQUEST_DELAY_MS = 1200;

const URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SECRET_KEY;

if (!URL || !KEY) {
  console.error('Missing Supabase credentials in .env');
  process.exit(1);
}

const db = createClient(URL, KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false
  }
});

// =============================================
// 1. LOCATION FILTER
// =============================================

const LOCAL_CITIES = [
  'Irvine',
  'Costa Mesa',
  'Newport Beach',
  'Santa Ana',
  'Anaheim',
  'Orange County',
  'Huntington Beach',
  'Tustin',
  'Lake Forest',
  'Aliso Viejo',
  'Laguna Hills',
  'Laguna Niguel',
  'Mission Viejo',
  'Fullerton',
  'Brea',
  'Cypress',
  'Foothill Ranch',
  'Los Angeles',
  'Santa Monica',
  'Culver City',
  'El Segundo',
  'Torrance',
  'Long Beach',
  'Pasadena',
  'Glendale',
  'Burbank',
  'Beverly Hills',
  'Marina del Rey',
  'Manhattan Beach',
  'Hawthorne',
  'Inglewood',
  'Playa Vista',
  'West Hollywood',
  'Woodland Hills',
  'Calabasas',
  'Carson',
  'Gardena'
];

function isLocal(location) {
  const value = String(location || '').toLowerCase();

  // Match complete city names, not substrings
  const safe = value.replace(/[^a-z0-9]+/g, ' ');

  return LOCAL_CITIES.some(city => {
    const target = city.toLowerCase();
    const normalised = target.replace(/[^a-z0-9]+/g, ' ');

    return (` ${safe} `).includes(` ${normalised} `);
  });
}

function isRemote(location) {
  return /\bremote\b/i.test(location || '');
}

// =============================================
// 2. CAREER CLASSIFICATION
// =============================================

const TRACKS = [
  {
    name: 'Business Analytics',
    regex: /business analyst|business intelligence|insights analyst|analytics analyst/i
  },
  {
    name: 'Data & AI',
    regex: /data analyst|data scientist|data engineer|machine learning|analytics engineer/i
  },
  {
    name: 'Marketing Analytics',
    regex: /marketing analyst|marketing analytics|growth analyst|customer insights|market research/i
  },
  {
    name: 'Finance',
    regex: /financial analyst|finance analyst|FP&A|investment analyst|pricing analyst|risk analyst/i
  },
  {
    name: 'Consulting & Strategy',
    regex: /consultant|consulting|corporate strategy|strategy analyst/i
  },
  {
    name: 'Operations & Supply Chain',
    regex: /operations analyst|supply chain|logistics analyst|procurement analyst|business operations/i
  },
  {
    name: 'Product Analytics',
    regex: /product analyst|product analytics|product operations|product insights/i
  }
];

function classifyJob(job) {
  const title = String(job.title || '');

  const tracks = TRACKS
    .filter(item => item.regex.test(title))
    .map(item => item.name);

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
    relevance =
      ['internship', 'early_career'].includes(seniority)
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

// =============================================
// 3. UTILITIES
// =============================================

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function check(result, action) {
  if (result.error) {
    throw new Error(`${action}: ${result.error.message}`);
  }

  return result.data;
}

function hashJob(job) {
  const content = JSON.stringify([
    job.title,
    job.location,
    job.description
  ]);

  return crypto
    .createHash('sha256')
    .update(content)
    .digest('hex');
}

// =============================================
// 4. GREENHOUSE ADAPTER
// =============================================

async function fetchGreenhouse(board, audit, getJSON) {
  const token = encodeURIComponent(board);

  const data = await getJSON(
    `https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`
  );

  if (!Array.isArray(data.jobs)) {
    throw new Error('Invalid Greenhouse response');
  }

  audit.complete = !data.next && !data.more &&
    (data.meta?.total == null || data.meta.total === data.jobs.length);

  expansion.validateExpansion(audit, data.jobs);
  return data.jobs.map(job => ({
    provider: 'greenhouse',
    external_id: String(job.id),
    title: job.title,
    location: job.location?.name || '',
    description: job.content || '',
    source_url: job.absolute_url,
    employment_type: null
  }));
}

// =============================================
// 5. LEVER ADAPTER
// =============================================

async function fetchLever(board, audit, getJSON) {
  const token = encodeURIComponent(board);
  const all = [];

  let skip = 0;
  const limit = 100;

  while (true) {
    const data = await getJSON(
      `https://api.lever.co/v0/postings/${token}?mode=json&skip=${skip}&limit=${limit}`
    );

    if (!Array.isArray(data)) {
      throw new Error('Invalid Lever response');
    }

    all.push(...data);

    if (data.length < limit) break;

    skip += data.length;

    if (skip >= 10000) {
      throw new Error('Lever safety pagination limit reached');
    }

    await sleep(250);
  }

  audit.complete = true;
  expansion.validateExpansion(audit, all);
  return all.map(job => ({
    provider: 'lever',
    external_id: String(job.id),
    title: job.text,
    location:
      job.categories?.location ||
      job.categories?.allLocations?.join('; ') ||
      '',
    description: require('./descriptions.cjs').lever(job),
    source_url: job.hostedUrl,
    employment_type: job.categories?.commitment || null
  }));
}

// =============================================
// 6. ASHBY ADAPTER
// =============================================

async function fetchAshby(board, audit, getJSON) {
  const token = encodeURIComponent(board);

  const data = await getJSON(
    `https://api.ashbyhq.com/posting-api/job-board/${token}?includeCompensation=true`
  );

  if (!Array.isArray(data.jobs)) {
    throw new Error('Invalid Ashby response');
  }

  audit.complete = !data.next && !data.more &&
    (data.meta?.total == null || data.meta.total === data.jobs.length);
  expansion.validateExpansion(audit, data.jobs);
  return data.jobs
    .filter(job => job.isListed !== false)
    .map(job => ({
      provider: 'ashby',
      external_id: String(job.id || job.jobUrl),
      title: job.title,
      location: job.location || '',
      description: require('./descriptions.cjs').ashby(job),
      source_url: job.jobUrl,
      employment_type: job.employmentType || null
    }));
}

// =============================================
// 7. AUTOMATIC ADAPTER SELECTION
// =============================================

async function fetchFromProvider(source, audit, read) {
  switch (source.provider) {
    case 'workday':
      return require('./extended.cjs')(source, isLocal);
    case 'smartrecruiters':
      return require('./extended.cjs')(source, isLocal, async url => {
        await sleep(REQUEST_DELAY_MS);
        return read(url);
      });

    case 'greenhouse':
      return fetchGreenhouse(source.board_token, audit, read);

    case 'lever':
      return fetchLever(source.board_token, audit, read);

    case 'ashby':
      return fetchAshby(source.board_token, audit, read);

    default:
      throw new Error(
        `Unsupported provider: ${source.provider}`
      );
  }
}

// =============================================
// 8. LOAD EMPLOYER REGISTRY
// =============================================

async function loadSources() {
  if (process.argv.includes('--preview-extended')) {
    if (SAVE || ALL_REGIONS) throw Error('Use --preview-extended by itself.');
    return check(await db.from('collector_sources').select('*')
      .in('provider',['smartrecruiters','workday']).eq('enabled',false)
      .eq('validation_status','source_pending').order('employer_name'), 'Preview new boards');
  }
  const sources = check(
    await db
      .from('collector_sources')
      .select('*')
      .eq('enabled', true)
      .eq('validation_status', 'verified')
      .order('employer_name'),
    'Load employer sources'
  );

  return sources;
}

// =============================================
// 9. FIND OR CREATE COMPANY
// =============================================

async function getCompanyId(source) {
  const existing = check(
    await db
      .from('companies')
      .select('id')
      .eq('website', source.company_website)
      .limit(1),
    'Find company'
  );

  if (existing.length > 0) {
    return existing[0].id;
  }

  const company = check(
    await db
      .from('companies')
      .insert({
        name: source.employer_name,
        website: source.company_website,
        industry: source.industry,
        career_page_url: source.board_url
      })
      .select('id')
      .single(),
    'Create company'
  );

  return company.id;
}

// =============================================
// 10. READ EXISTING COMPANY JOBS
// =============================================

async function getExistingJobs(companyId) {
  const all = [];
  let start = 0;

  while (true) {
    const page = check(
      await db
        .from('jobs')
        .select(
          'id,source_url,description_hash,last_changed_at,is_active'
        )
        .eq('company_id', companyId)
        .order('id')
        .range(start, start + 499),
      'Read existing jobs'
    );

    all.push(...page);

    if (page.length < 500) break;

    start += page.length;
  }

  return new Map(
    all.map(job => [job.source_url, job])
  );
}

// =============================================
// 11. SAVE COMPANY JOBS
// =============================================

async function saveJobs(source, jobs, totalFeedJobs) {
  const companyId = await getCompanyId(source);
  const now = new Date().toISOString();

  const previousJobs = await getExistingJobs(companyId);

  const uniqueJobs = Array.from(
    new Map(
      jobs.map(job => [job.source_url, job])
    ).values()
  );

  // Each source run is logged separately
  const run = check(
    await db
      .from('collector_runs')
      .insert({
        company_id: companyId,
        source_type: source.provider,
        status: 'running',
        total_feed_jobs: totalFeedJobs,
        local_jobs: uniqueJobs.length
      })
      .select('id')
      .single(),
    'Create collection run'
  );

  let savedCount = 0;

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
        const previous = previousJobs.get(job.source_url);
        const hash = hashJob(job);

        const changed =
          !previous ||
          previous.description_hash !== hash ||
          !previous.is_active;

        return {
          company_id: companyId,
          title: job.title,
          location: job.location,
          description: job.description,
          source_url: job.source_url,
          source_job_id: job.external_id,
          employment_type: job.employment_type,
          description_hash: hash,
          last_seen_at: now,
          last_changed_at: changed
            ? now
            : previous.last_changed_at || now,
          is_active: true,
          inactive_since: null,
          ...classifyJob(job)
        };
      });

      const saved = check(
        await db
          .from('jobs')
          .upsert(records, {
            onConflict: 'source_url'
          })
          .select(
            'id,source_url,title,location,description_hash,msba_tracks,msba_relevance,seniority'
          ),
        'Save jobs'
      );

      // Record original source attribution
      const byUrl = new Map(batch.map(record=>[record.source_url, record]));
      const sources = saved.map(job => ({
        job_id: job.id,
        provider: byUrl.get(job.source_url).provider,
        source_url: job.source_url,
        external_id: byUrl.get(job.source_url).external_id,
        attribution_url: job.source_url,
        capture_method: 'public_api',
        permission_status: 'verified',
        last_seen_at: now,
        last_status: 'observed'
      }));

      check(
        await db
          .from('job_source_records')
          .upsert(sources, {
            onConflict: 'source_url'
          }),
        'Save source records'
      );

      // Historical observation per job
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
        await db
          .from('job_snapshots')
          .insert(snapshots),
        'Save historical snapshots'
      );

      savedCount += saved.length;
    }

    check(
      await db
        .from('collector_runs')
        .update({
          status: 'success',
          finished_at: new Date().toISOString(),
          records_written: savedCount
        })
        .eq('id', run.id),
      'Complete collection run'
    );

    return savedCount;

  } catch (error) {
    await db
      .from('collector_runs')
      .update({
        status: 'failed',
        finished_at: new Date().toISOString(),
        error_message: error.message
      })
      .eq('id', run.id);

    throw error;
  }
}

// =============================================
// 12. MAIN COLLECTOR
// =============================================

async function main() {
  console.log('====================================');
  console.log(' HYDRASTACK COLLECTOR v4.0');
  console.log('====================================');

  console.log(
    'Mode:',
    SAVE ? 'SAVE TO DATABASE' : 'PREVIEW ONLY'
  );

  console.log(
    'Region:',
    ALL_REGIONS ? 'ALL LOCATIONS' : 'ORANGE COUNTY + LA'
  );

  const sources = await loadSources();

  console.log('Employer sources:', sources.length);

  let totalJobs = 0;
  let localJobs = 0;
  let savedJobs = 0;
  const boards = createBoardRun();
  const zeroSelections = [];

  for (const source of sources) {
    console.log('\n------------------------------------');
    console.log('Employer:', source.employer_name);
    console.log('Provider:', source.provider);

    let stage = 'board';
    try {
      const audit = {
        expansion: !ALL_REGIONS && expansion.forSource(source),
        cap: source.max_jobs || 5000
      };
      const all = await fetchFromProvider(source, audit, boards.reader());

      // Reject malformed records
      const valid = all.filter(job =>
        job.title &&
        job.source_url &&
        job.external_id
      );

      const selected = audit.eligible
        ? valid.filter(job => audit.eligible.has(job.external_id))
            .map(job => ({...job, source_url: audit.eligible.get(job.external_id)}))
        : valid.filter(job => ALL_REGIONS || source.region_filter === 'all' || isLocal(job.location));
      if (audit.eligible && (selected.length !== audit.eligible.size ||
          selected.some(job => !job.description?.trim()))) {
        throw Error('Incomplete regional expansion response');
      }

      totalJobs += valid.length;
      localJobs += selected.length;

      console.log('Total jobs:', valid.length);
      console.log('Selected jobs:', selected.length);

      console.log(
        'Remote-only listings in feed:',
        valid.filter(job => isRemote(job.location)).length
      );

      const high = selected.filter(
        job => classifyJob(job).msba_relevance === 'high'
      ).length;

      console.log('High MSBA relevance:', high);

      // Show first 5 results
      for (const job of selected.slice(0, 5)) {
        console.log(
          `  - ${job.title} | ${job.location}`
        );
      }

      // Only report fully parsed regional boards. Keep the original save path separate.
      if (SAVE && !ALL_REGIONS && !selected.length && source.id &&
          source.region_filter === 'oc_la' && audit.complete &&
          valid.length === all.length && all.length < (source.max_jobs || 5000) &&
          valid.every(job => String(job.location || '').trim() &&
            !['undefined','null'].includes(job.external_id)) &&
          new Set(valid.map(job => job.external_id)).size === valid.length) {
        zeroSelections.push({
          id: source.id, provider: source.provider, token: source.board_token,
          checked: new Date().toISOString(), listed: valid.length
        });
      }

      if (SAVE && selected.length > 0) {
        stage = 'save';
        const written = await saveJobs(
          source,
          selected,
          all.length
        );

        savedJobs += written;

        console.log('Saved/updated:', written);
      }

    } catch (error) {
      boards.failed(source, stage, error);
      console.error(
        'Collection failed:',
        error.message
      );
    }

    await sleep(REQUEST_DELAY_MS);
  }

  // One bounded, best-effort write after all employers. Missing telemetry
  // remains a gap. It cannot stop existing saves, change exit status or queue AI.
  if (zeroSelections.length) {
    try {
      const result = await db.rpc('hs_guard_zero_selections', {p_rows: zeroSelections})
        .abortSignal(AbortSignal.timeout(6000));
      if (result.error || result.data !== zeroSelections.length) {
        console.warn('Regional coverage incomplete. Check the guard report.');
      }
    } catch {
      console.warn('Regional coverage unavailable. Check the guard report.');
    }
  }

  console.log('\n====================================');
  console.log(' HYDRASTACK COLLECTION SUMMARY');
  console.log('====================================');

  console.log('Employers checked:', sources.length);
  console.log('Valid job postings:', totalJobs);
  console.log('Selected jobs:', localJobs);
  console.log('Saved/updated:', savedJobs);
  const failed = boards.report('Regional', sources.length);
  console.log('Failed sources:', failed);

  if (!SAVE) {
    console.log('Preview completed. No data written.');
  }

  if (failed > 0 || !sources.length) {
    process.exitCode = 1;
  }
}

main().then(async () => {
  if (SAVE && process.env.HYDRA_AI_MODEL && !process.exitCode) {
    await require('./analyse-jobs.cjs').run(db);
  }
}).catch(error => {
  console.error('Fatal error:', error.message);
  process.exitCode = 1;
});
