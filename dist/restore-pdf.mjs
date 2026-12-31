const invalid=()=>Error('Choose a text-based HydraStack progress report saved as PDF. Scans and protected files cannot be imported.');

// The print view uses separate text styles for the article title, detail line
// and next step. Reassemble wrapped lines before parsing the visible fields.
function pageLines(items,height){
  const lines=[];
  for(const item of items){
    if(!item.str)continue;
    const [, , , ,x,y]=item.transform;
    if(y<24 || y>height-24)continue; // browser print headers and footers
    let line=lines.at(-1);
    if(!line || Math.abs(line.y-y)>2){
      line={text:'',y,font:item.fontName,size:item.height};
      lines.push(line);
    }else if(x>line.end+1.5)line.text+=' ';
    line.text+=item.str;
    line.end=x+item.width;
  }
  const blocks=[];
  for(const line of lines){
    line.text=line.text.trim().replace(/\s+/g,' ');
    if(!line.text)continue;
    const last=blocks.at(-1);
    if(last && last.font===line.font && Math.abs(last.size-line.size)<0.3 &&
        Math.abs(last.y-line.y)<line.size*1.8){
      last.text+=' '+line.text;
      last.y=line.y;
    }else blocks.push(line);
  }
  return blocks.map(line=>line.text);
}

// Both readers use the same local PDF.js worker. Each caller owns its loading task.
export async function openPdf(data,unavailable='The PDF reader is unavailable. Reload the page or choose Excel or JSON.'){
  const pdf=await import('./pdfjs/pdf.min.mjs').catch(()=>{throw Error(unavailable);});
  pdf.GlobalWorkerOptions.workerSrc=new URL('./pdfjs/pdf.worker.min.mjs',import.meta.url).href;
  return pdf.getDocument({data,isEvalSupported:false,useWorkerFetch:false,disableFontFace:true,
    useSystemFonts:false,stopAtErrors:true});
}

export async function readPdf(bytes){
  if(new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw invalid();
  const task=await openPdf(bytes);
  const lines=[];
  try {
    const doc=await task.promise;
    if(doc.numPages>100)throw invalid();
    let remaining=2000000;
    for(let i=1;i<=doc.numPages;i++){
      const page=await doc.getPage(i);
      const {items}=await page.getTextContent();
      if((remaining-=items.reduce((n,item)=>n+(item.str?.length || 0),0))<0)throw invalid();
      lines.push(...pageLines(items,page.getViewport({scale:1}).height));
      page.cleanup();
    }
    return parsePdfReport(lines);
  } catch { throw invalid(); }
  finally { await task.destroy(); }
}

function savedItem(name,details,note){
  const fields=details.split(/\s*·\s*/);
  const date=fields.pop()?.match(/^Saved (\d{4}-\d\d-\d\d)$/)?.[1];
  const index=fields.findLastIndex(field=>['job','company','person','event'].includes(field));
  if(!date || index<0 || index>2 || fields.length>index+3)return;
  const [type,stage,extra]=fields.slice(index);
  const company=index?fields[index-1]:'', role=index===2?fields[0]:'';
  return {type,name,role,company,stage,date,application:type==='job'?extra:'',
    referral:type==='person'?extra:'',next:note?.replace(/^Next step\s*—\s*/,'')};
}

export function parsePdfReport(blocks){
  // Some print drivers emit the small count beside a heading as its own line.
  const lines=[];
  for(const text of blocks){
    if(/^(Saved items|Tasks|Conversation plans)$/.test(lines.at(-1)) && /^\d+$/.test(text)){
      lines[lines.length-1]+=' '+text;
    }else lines.push(text);
  }
  const title=lines.indexOf('Progress report');
  const header=lines.slice(title+1,title+4).join(' ');
  const name=header.match(/^(.+?)\s*·\s*\d{4}-\d\d-\d\d(?:\s|$)/)?.[1];
  // Accept the previous masthead so saved progress reports remain restorable.
  const masthead=lines[title-1]?.replace(/\s/g,'');
  if(title<1 || !['HYDRASTACK/CAREERWORKSPACE','HYDRASTACK/CAREERATLAS'].includes(masthead) || !name)throw invalid();
  const result={name,saved:[],tasks:[],plans:[],skipped:0};
  let start=title+2;
  const sections=[/^Saved items\s*(\d+)$/, /^Tasks\s*(\d+)$/, /^Conversation plans\s*(\d+)$/];
  for(const [index,heading] of sections.entries()){
    const at=lines.findIndex((line,i)=>i>=start && heading.test(line));
    if(at<0)throw invalid();
    const count=Number(lines[at].match(heading)[1]);
    if(count>10000)throw invalid();
    const end=index===2?lines.length:lines.findIndex((line,i)=>i>at && sections[index+1].test(line));
    if(end<0)throw invalid();
    const target=[result.saved,result.tasks,result.plans][index];
    for(let i=at+1;i+1<end && target.length<count;i++){
      const label=lines[i],details=lines[i+1];
      let row;
      if(index===0){
        const note=i+2<end && /^Next step\s*—/.test(lines[i+2])?lines[i+2]:null;
        row=savedItem(label,details,note);
        if(row && note)i++;
      }else if(index===1){
        const match=details.match(/^(Open|Completed)\s*·\s*(High|Medium|Low) priority(?:\s*·\s*Due (\d{4}-\d\d-\d\d))?$/);
        if(match)row={title:label,status:match[1],priority:match[2],due:match[3] || ''};
      }else {
        const pieces=details.split(/\s*·\s*/);
        const status=pieces.pop(), date=/^\d{4}-\d\d-\d\d$/.test(pieces.at(-1))?pieces.pop():'';
        if(pieces.length)row={person:label,topic:pieces.join(' · '),date,status};
      }
      if(row){target.push(row);i++;}
    }
    result.skipped+=count-target.length;
    start=end;
  }
  return result;
}
