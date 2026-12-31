'use strict';
// Pinned to the v4 title rules and hash. The CLI starts a save run on import.
const crypto=require('node:crypto');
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

module.exports={classifyJob,hashJob};
