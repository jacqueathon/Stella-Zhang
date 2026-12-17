'use strict';

function plain(html) {
  if (!html) return '';
  const {load} = require('./v52/node_modules/cheerio');
  const $ = load(String(html), null, false);
  $('script,style,noscript').remove();
  $('p,li,br,div,h1,h2,h3,h4').each((_,el)=>$(el).after('\n'));
  return $.root().text().replace(/[ \t]+/g,' ').replace(/\s*\n\s*/g,'\n').trim();
}

function lever(job) {
  const salary = job.salaryRange;
  const period = {'per-hour-wage':'per hour','per-year-salary':'per year'}[salary?.interval] || salary?.interval;
  const amount = salary?.min === salary?.max ? salary?.min : salary.min+' – '+salary.max;
  const range = salary && [salary.min,salary.max].every(Number.isFinite)
    ? [salary.currency, amount, period].filter(Boolean).join(' ') : '';
  const sections = [
    job.descriptionPlain || plain(job.description),
    ...(job.lists || []).flatMap(section=>[plain(section.text),plain(section.content)]),
    range, job.salaryDescriptionPlain || plain(job.salaryDescription),
    job.additionalPlain || plain(job.additional)
  ];
  return [...new Set(sections.map(s=>s?.trim()).filter(Boolean))].join('\n\n');
}

function ashby(job) {
  return [job.descriptionPlain || plain(job.descriptionHtml),job.compensation?.compensationTierSummary]
    .filter(x=>typeof x==='string' && x.trim()).join('\n\n');
}
module.exports = {lever,ashby,plain};
