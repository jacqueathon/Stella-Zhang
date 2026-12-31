'use strict';
const {plain}=require('../../collectors/hydrastack/descriptions.cjs');
const {classifyJob,hashJob}=require('./classification.cjs');
const {requireValid}=require('../../collectors/hydrastack/expansion.cjs');

function prepare(board,row) {
  const [,provider,token]=board;
  requireValid(row.provider===provider);
  const {external_id,title,location,source_url,employment_type}=row;
  // Greenhouse frequently sends encoded HTML. Preserve the text, not embedded
  // images, style markup or tracking attributes, in the versioned job feed.
  let description=row.description;
  if(provider==='greenhouse') {
    if(/&lt;\/?[a-z]/i.test(description)) description=plain(description);
    description=plain(description);
  }
  for(const value of [external_id,title,location,source_url,description])
    requireValid(typeof value==='string' && value.trim() && !value.includes('\0') && value.isWellFormed());
  requireValid(description.trim().length>30 && description.length<=250000);
  const job={token,provider,external_id,title,location,description,source_url,employment_type};
  return {...job,description_hash:hashJob(job),...classifyJob(job)};
}
function* batches(rows) {
  let current=[], bytes=0;
  for(const row of rows) {
    const n=Buffer.byteLength(JSON.stringify(row))+1;
    if(current.length && (current.length>=100 || bytes+n>620000)) {
      yield current;
      current=[]; bytes=0;
    }
    current.push(row); bytes+=n;
  }
  if(current.length)yield current;
}
module.exports={prepare,batches};
