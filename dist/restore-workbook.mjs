import {isZip,zipEntries,zipRead} from './zip.mjs';
import {crc32} from './progress-workbook.mjs';

const invalid=()=>Error('Choose a HydraStack Excel workbook with its original four sheets and column headings.');
const sheets=['Summary','Saved items','Tasks','Conversations'];
const columns=[
  ['HydraStack progress','Value'],
  ['Type','Name or title','Role','Company','Stage','Application','Referral','Next step','Saved on'],
  ['Task','Status','Priority','Due date'],
  ['Person','Topic','Date','Status']
];
const sheetPath=i=>'xl/worksheets/sheet'+(i+1)+'.xml';

// Open only these known XML parts. No links, macros or formulas are evaluated.
export async function workbookParts(bytes){
  if(!isZip(bytes))throw invalid();
  const wanted=['xl/workbook.xml',...sheets.map((_,i)=>sheetPath(i))];
  const parts=new Map(), view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let available=16*1024*1024;
  for(const entry of zipEntries(bytes)){
    const {name,us,cs,lho,flags}=entry;
    if(!wanted.includes(name) && name!=='xl/sharedStrings.xml')continue;
    if(parts.has(name) || (flags&1) || us>available || cs>bytes.length || !Number.isSafeInteger(lho))throw invalid();
    available-=us;
    const data=await zipRead(bytes,entry);
    if(data.length!==us || (!(flags&8) && view.getUint32(lho+14,true)!==crc32(data)))throw invalid();
    const xml=new TextDecoder('utf-8',{fatal:true}).decode(data);
    if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw invalid();
    parts.set(name,xml);
  }
  if(wanted.some(path=>!parts.has(path)))throw invalid();
  return parts;
}

const elements=(parent,tag)=>Array.from(parent.getElementsByTagNameNS('*',tag));
const valueOf=node=>elements(node,'t').map(t=>t.textContent).join('').replace(/_x005f_(?=x[\da-f]{4}_)/gi,'_');

export async function readWorkbook(bytes){
  try {
    const parts=await workbookParts(bytes);
    function xml(path){
      const doc=new DOMParser().parseFromString(parts.get(path),'application/xml');
      if(elements(doc,'parsererror').length || elements(doc,'f').length)throw invalid();
      return doc;
    }
    const names=elements(xml('xl/workbook.xml'),'sheet').map(s=>s.getAttribute('name'));
    if(names.length!==4 || sheets.some((name,i)=>names[i]!==name))throw invalid();
    const path='xl/sharedStrings.xml';
    const strings=parts.has(path)?elements(xml(path),'si').map(valueOf):[];
    let budget=16000000;
    const [summary,saved,tasks,plans]=columns.map((headers,index)=>{
      const rows=elements(xml(sheetPath(index)),'row');
      if(!rows.length || rows.length>10001)throw invalid();
      const table=rows.map(row=>{
        const values=Array(headers.length).fill('');
        let col=0;
        for(const cell of elements(row,'c')){
          const ref=cell.getAttribute('r'), type=cell.getAttribute('t');
          if(ref){
            if(!/^[A-I]\d+$/.test(ref) || ref.charCodeAt(0)-65<col)throw invalid();
            col=ref.charCodeAt(0)-65;
          }
          if(col>=values.length)throw invalid();
          const raw=elements(cell,'v')[0]?.textContent ?? '';
          const text=type==='s'?strings[raw]:type==='inlineStr'?valueOf(cell):raw;
          if(typeof text!=='string' || (budget-=text.length)<0)throw invalid();
          values[col++]=text;
        }
        return values;
      });
      const heading=table.shift();
      if(headers.some((label,i)=>heading[i]!==label))throw invalid();
      return table.filter(row=>row.some(Boolean));
    });
    if(summary[0]?.[0]!=='Profile' || !summary[0][1].trim())throw invalid();
    return {
      name:summary[0][1],
      saved:saved.map(([type,name,role,company,stage,application,referral,next,date])=>
        ({type,name,role,company,stage,application,referral,next,date})),
      tasks:tasks.map(([title,status,priority,due])=>({title,status,priority,due})),
      plans:plans.map(([person,topic,date,status])=>({person,topic,date,status}))
    };
  } catch { throw invalid(); }
}
