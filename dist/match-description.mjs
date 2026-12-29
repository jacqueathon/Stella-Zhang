// Greenhouse returns either raw or entity-encoded HTML. Reduce it to plain
// text, never mounting employer markup or loading resources from it.
const entities = {
  amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ',ndash:'–',mdash:'—',
  lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',hellip:'…',bull:'•',middot:'·',
  copy:'©',reg:'®',trade:'™',plusmn:'±',euro:'€',pound:'£',rarr:'→'
};
function decode(text){
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(original,key)=>{
    if(key[0]!=='#')return Object.hasOwn(entities,key)?entities[key]:original;
    const hex=key[1].toLowerCase()==='x';
    const n=parseInt(key.slice(hex?2:1),hex?16:10);
    return n>0 && n<=0x10ffff && !(n>=0xd800 && n<=0xdfff)?String.fromCodePoint(n):original;
  });
}

const qualification=/^(?:(?:minimum|basic|required|preferred|desired|additional|technical|essential|key|ideal|bonus) )*(?:qualifications?|requirements?|experience|skills|education|background|skills and experience|experience and qualifications|education and experience|qualifications and skills|what (?:you bring|you['’]ll bring|you['’]ll need|we['’]re looking for|we are looking for)|who you are|about you|you might (?:be a good fit|thrive in this role) if|we['’]re excited about you because|you should have|nice to have|must have|bonus points(?: if)?)$/i;
const endSection=/^(?:about (?!you\b)|what (?:we offer|you['’]ll do)|responsibilities\b|perks\b|benefits\b|(?:pay|salary|compensation) (?:range|and benefits|information)|equal (?:employment |opportunity)|our (?:commitment|mission|values)|how to apply|the role\b)/i;
const cleanTitle=s=>s.replace(/[:.?!…\s]+$/,'').replace(/\s*&\s*/g,' and ').trim();

// Extract only verbatim lines from labelled sections. No inference from
// profile skills, years mentioned in company history or other unrelated text.
export function postingText(content){
  let html=content;
  if(!/<[a-z][\w-]*(?:\s|>)/i.test(html) && /&(?:lt|#60|#x3c);\/?[a-z]/i.test(html))html=decode(html);
  const text=decode(html
    .replace(/<!--[\s\S]*?-->/g,'')
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'')
    .replace(/<li\b[^>]*>\s*(?:<p\b[^>]*>)?/gi,'\n• ')
    .replace(/<h[1-6]\b[^>]*>/gi,'\n## ')
    .replace(/<\/?(?:br|p|div|hr|section|article|ul|ol|li|h[1-6]|tr|td|blockquote)\b[^>]*>/gi,'\n')
    .replace(/<\/?[a-z][\w:-]*(?:\s[^>]*)?\/?>/gi,''));
  const lines=text.split(/\r\n?|\n/).map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean);
  const selected=[];
  let heading='',active=false;
  for(const line of lines){
    const title=line.replace(/^#{1,6}\s+|^\*\*|\*\*$/g,'');
    const key=cleanTitle(title);
    if(key.length<100 && qualification.test(key)){
      heading=title;
      active=true;
      continue;
    }
    if(/^#{1,6}\s/.test(line)||endSection.test(title)||(/:$/.test(title)&&title.length<80)){
      active=false;
    }
    if(active){
      if(heading)selected.push('## '+heading);
      heading='';
      selected.push(line);
    }else if(/^(?:experience|education|(?:minimum |preferred |required )?(?:skills|qualifications|requirements)):\s+\S/i.test(line)){
      selected.push(line);
    }
  }
  return {description:lines.join('\n'),qualifications:selected.join('\n')};
}
