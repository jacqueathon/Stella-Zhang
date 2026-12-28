import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState} from '../dist/core.mjs';
import {profiles, jobs, people} from '../dist/data.mjs';
import {progressFile, progressReport} from '../dist/progress-export.mjs';
import {readProgress} from '../dist/workspace-backup.mjs';
import {progressWorkbook} from '../dist/progress-workbook.mjs';
import {reportImport, applyImport} from '../dist/progress-import.mjs';
import {parsePdfReport} from '../dist/restore-pdf.mjs';
import {workbookParts} from '../dist/restore-workbook.mjs';
import {readFile,restoreReview} from '../dist/progress-restore.mjs';

const [profile] = profiles;
const [job] = jobs, [person] = people;
const records = [job,person];
const day = '2026-03-29';
const lead = {stage:'In progress', savedAt:day+'T12:00:00.000Z', notes:'Ask about roles'};
function source(){
  return {...initialState(profile), leads:{
    [job.id]:{...lead,type:'job',application:'Interviewing'},
    [person.id]:{...lead,type:'person',referral:'Advice received'},
    'company:Acme':{...lead,type:'company'}
  }, tasks:[{title:'Review notes',due:day,completed:true,priority:'High',id:'t',createdAt:lead.savedAt}],
  meetings:[{person:'Sam',topic:'Find a mentor',date:'',status:'Ready to ask',id:'m'}]};
}
function report(){
  return progressReport(source(), id=>records.find(item=>item.id===id) || {title:'Acme'},day);
}

test('review resolves catalog identities, checks the profile and omits invalid or ambiguous rows',()=>{
  const data=report(), next=initialState(profile);
  data.tasks.push({...data.tasks[0],status:'Unknown'},{...data.tasks[0],due:'2026-02-31'});
  data.saved.push({...data.saved[0],company:'Different'}, {...data.saved[1],stage:'Invalid'});
  data.plans.push({...data.plans[0],status:'Sent'});
  const preview=reportImport(data,next,records);
  assert.equal(preview.skipped,5);
  assert.deepEqual(next,initialState(profile));
  assert.equal(preview.leads[job.id].application,'Interviewing');
  assert.equal(preview.leads[person.id].referral,'Advice received');
  assert.equal(preview.leads['company:Acme'].notes,'Ask about roles');
  assert.equal(preview.tasks[0].completed,true);
  assert.equal(preview.meetings[0].status,'Ready to ask');
  assert.throws(()=>reportImport(data,initialState(profiles[1]),records),/profile/i);
  const ambiguous=reportImport(report(),next,[...records,{...job,id:'other'}]);
  assert.equal(ambiguous.skipped,1);
  assert.equal(ambiguous.leads[job.id],undefined);
});

test('only reviewed categories are added and concurrent edits and private data survive repeated imports',()=>{
  const next=initialState(profile), data=report();
  next.drafts[person.id]={connection:'Keep this'};
  data.tasks.push(data.tasks[0]);
  const preview=reportImport(data,next,records);
  assert.equal(preview.duplicates,1);
  next.leads[job.id]={...lead,type:'job',notes:'Newer note'};
  assert.equal(applyImport(next,preview,['leads','tasks']),3);
  assert.equal(next.leads[job.id].notes,'Newer note');
  assert.equal(next.meetings.length,0);
  assert.equal(next.drafts[person.id].connection,'Keep this');
  next.tasks[0].completed=false;
  assert.equal(applyImport(next,preview,['leads','tasks','meetings']),1);
  assert.equal(next.tasks[0].completed,false);
  assert.equal(applyImport(next,preview,['leads','tasks','meetings']),0);
  assert.equal(reportImport(report(),next,records).duplicates,5);
  assert.deepEqual(readProgress(next).tasks,next.tasks);
  assert.throws(()=>applyImport(initialState(profiles[1]),preview,['tasks']),/profile/i);
});

test('printed reports preserve stages, notes, tasks and undated conversations, skipping unmatched records',()=>{
  const parsed=parsePdfReport(['HYDRASTACK / CAREER ATLAS','Progress report',profile.name+' · '+day,
    'Saved jobs Active applications Interviewing Open tasks','1 1 1 0','Saved items 2',job.title,
    job.company+' · job · In progress · Interviewing · Saved '+day,'Next step — Ask about roles',
    'Missing','Another · job · Saved · Interested · Saved '+day,'Tasks 1','Review notes',
    'Completed · High priority · Due '+day,'Conversation plans 1','Sam','Find a mentor · Ready to ask']);
  const next=initialState(profile), preview=reportImport(parsed,next,records);
  assert.equal(preview.skipped,1);
  assert.equal(applyImport(next,preview,['leads','tasks','meetings']),3);
  assert.equal(next.leads[job.id].notes,'Ask about roles');
  assert.equal(next.tasks[0].due,day);
  assert.equal(next.meetings[0].date,'');
  assert.throws(()=>parsePdfReport(['Tasks 1','Do not import','Open · Low priority']),/HydraStack/);
  assert.throws(()=>parsePdfReport([]),/HydraStack/);
});

test('Excel reader opens real HydraStack workbook parts and rejects unrelated or damaged ZIP data',async()=>{
  const {blob}=progressFile('xlsx',source(),id=>records.find(item=>item.id===id),day);
  const bytes=new Uint8Array(await blob.arrayBuffer());
  const parts=await workbookParts(bytes);
  assert.match(parts.get('xl/worksheets/sheet3.xml'),/Review notes/);
  assert.match(parts.get('xl/worksheets/sheet4.xml'),/Find a mentor/);
  await assert.rejects(workbookParts(bytes.slice(0,-10)));
  const other=progressWorkbook([{name:'Unrelated',columns:['Hi'],rows:[],widths:[8]}]);
  await assert.rejects(workbookParts(new Uint8Array(await other.arrayBuffer())));
});

test('printed section counts and the profile date can land on separate PDF text lines',()=>{
  const parsed=parsePdfReport(['HYDRASTACK / CAREER ATLAS','Progress report',profile.name,'· '+day,
    'Saved items','0','No saved items yet.','Tasks','1','Review notes','Open · Low priority',
    'Conversation plans','0','No conversation plans yet.']);
  assert.equal(parsed.name,profile.name);
  assert.equal(parsed.tasks[0].title,'Review notes');
  assert.equal(parsed.tasks[0].due,'');
});

test('restore rejects mismatched or oversized files and escapes filenames in the review',async()=>{
  await assert.rejects(readFile(new File(['{}'],'report.json'),'xlsx',profile),/xlsx/);
  await assert.rejects(readFile({name:'report.pdf',size:10485761},'pdf',profile),/10 MB/);
  await assert.rejects(readFile(new File(['not a PDF'],'report.PDF'),'pdf',profile),/text-based/);
  const fileName='<img src=x>.json';
  const {blob}=progressFile('json',source(),()=>null,day);
  const backup=await readFile(new File([blob],fileName),'json',profile);
  const review=restoreReview({format:'json',fileName,backup},true);
  assert.match(review,/&lt;img src=x&gt;/);
  assert.match(review,/pauses cloud sync/);
  assert.doesNotMatch(review,/<img|data-restore-field/);
});
