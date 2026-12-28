import {escapeHtml as esc} from './core.mjs';
import {maxBackupBytes,readWorkspaceBackup} from './workspace-backup.mjs';
import {readWorkbook} from './restore-workbook.mjs';
import {readPdf} from './restore-pdf.mjs';

const formats={
  pdf:{label:'PDF report', detail:'Import items from a text-based PDF.', accept:'.pdf,application/pdf',
    glyph:'M9 15h7M9 21h14M9 27h11'},
  xlsx:{label:'Excel workbook', detail:'Add saved items, tasks and plans.',
    accept:'.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    glyph:'M9 15h14v12H9zM9 19h14M9 23h14M14 15v12'},
  json:{label:'JSON backup', detail:'Restore all progress for this profile.', accept:'.json,application/json',
    glyph:'M13 14c-4 0 0 7-5 7 5 0 1 7 5 7M19 14c4 0 0 7 5 7-5 0-1 7-5 7'}
};

function fileIcon(format){
  return `<svg class="restore-file restore-${format}" width="32" height="38" viewBox="0 0 32 38" aria-hidden="true">
    <path d="M6 1.5h13.5l10 10V33a3.5 3.5 0 0 1-3.5 3.5H6A3.5 3.5 0 0 1 2.5 33V5A3.5 3.5 0 0 1 6 1.5Z" fill="currentColor" fill-opacity=".06"/>
    <path d="M19.5 1.5V9A2.5 2.5 0 0 0 22 11.5H29.5" fill="currentColor" fill-opacity=".15"/>
    <path d="${formats[format].glyph}"/>
  </svg>`;
}
const errorBox='<p id="restoreError" class="warning-text" role="alert"></p>';

export function restoreOptions(){
  return `<div class="progress-restore">
    ${Object.entries(formats).map(([format,{label,detail}])=>`
      <button type="button" class="restore-option" data-action="restore-format" data-format="${format}"
        aria-labelledby="restore-${format}-label" aria-describedby="restore-${format}-detail">
        ${fileIcon(format)}
        <span><strong id="restore-${format}-label">${label}</strong><span id="restore-${format}-detail">${detail}</span></span>
        <svg class="restore-upload" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 15V3m-5 5 5-5 5 5M4 16v3a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-3"/>
        </svg>
      </button>`).join('')}
    <input id="backupFile" type="file" hidden>
    <p id="restoreStatus" role="status"></p>${errorBox}
  </div>`;
}

export function chooseFile(modal,format){
  const input=modal.querySelector('#backupFile');
  if(!modal.open || !input || !Object.hasOwn(formats,format))return;
  input.dataset.format=format;
  input.accept=formats[format].accept;
  input.value='';
  input.click();
}

export async function readFile(file,format,profile){
  if(!Object.hasOwn(formats,format) || !file.name.toLowerCase().endsWith('.'+format) || file.size>maxBackupBytes){
    throw Error('Choose a HydraStack .'+format+' file up to 10 MB.');
  }
  if(format==='json')return readWorkspaceBackup(await file.text(),profile);
  const bytes=new Uint8Array(await file.arrayBuffer());
  return format==='pdf'?readPdf(bytes):readWorkbook(bytes);
}

export const restoreBack=`<button class="icon-button restore-back" type="button" data-action="restore" aria-label="Back to formats">
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>
</button>`;
const addLabel=n=>'Add '+n+(n===1?' item':' items');

export function restoreReview({format,fileName,backup,preview},customer){
  const {leads,tasks,meetings,drafts}=preview || backup.state;
  const rows=[['leads','Saved items',Object.keys(leads).length],['tasks','Tasks',tasks.length],
    ['meetings','Conversation plans',meetings.length]];
  if(backup)rows.push(['drafts','Contacts with drafts',Object.keys(drafts).length]);
  const count=rows.reduce((n,row)=>n+row[2],0);
  const profile=preview?.name || backup.state.profile.name;
  const date=backup?' · '+new Date(backup.exportedAt).toLocaleString():'';
  const sync=customer?' This pauses cloud sync on this device. Resume sync to merge changes with your account. Your career profile stays unchanged.':'';
  const note=preview?
    [preview.duplicates?`Skipped ${preview.duplicates} duplicate${preview.duplicates===1?'':'s'}.`:'',
      preview.skipped?`Couldn’t match ${preview.skipped} item${preview.skipped===1?'':'s'}.`:'',
      count?'Existing entries stay unchanged.':'No new entries to add.'].filter(Boolean).join(' '):
    (customer?'This replaces progress on this device.':'Replace this demo workspace? This replaces your current profile and progress.');
  return `<div class="progress-restore restore-review">
    <div class="restore-info">${fileIcon(format)}<div><strong>${esc(fileName)}</strong><small>${esc(profile+date)}</small></div></div>
    <div class="restore-summary">
      ${rows.map(([field,label,n])=>`<label class="restore-line">
        ${preview?`<input type="checkbox" data-restore-field="${field}" data-count="${n}" ${n?'checked':'disabled'}>`:''}
        <span>${label}</span><b>${n}</b></label>`).join('')}
    </div>
    <p class="restore-note">${esc(note+(count || backup?sync:''))}</p>${errorBox}
    <div class="restore-actions">
      <button class="btn outline" type="button" data-action="close">Cancel</button>
      <button class="btn" type="button" data-action="confirm-restore" ${preview && !count?'disabled':''}>
        ${preview?addLabel(count):'Replace progress'}
      </button>
    </div>
  </div>`;
}

export function selectedFields(modal){
  return Array.from(modal.querySelectorAll('[data-restore-field]:checked'));
}
export function updateReview(modal){
  const count=selectedFields(modal).reduce((sum,box)=>sum+Number(box.dataset.count),0);
  const button=modal.querySelector('[data-action="confirm-restore"]');
  button.disabled=!count;
  button.textContent=addLabel(count);
}
