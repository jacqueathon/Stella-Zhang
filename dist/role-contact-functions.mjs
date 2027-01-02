const norm = s => String(s ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
const fraud = t => /\bfraud\b/i.test(t)&&/\b(?:analyst|analytics|analysis|payments?|risk|prevention|detection|investigations?)\b/i.test(t);
// Order matters where the title names stakeholders, a product or a target audience.
const patterns=[
  ['Recruiting',/\b(?:recruit(?:er|ers|ment|ing)?|talent acquisition|campus sourcer|talent sourc(?:er|ing))\b/i],
  ['People',/\b(?:human resources|hrbp|hr|people (?:business|operations|strategy|officer)|talent (?:management|experience|officer))\b/i],
  ['Payroll',/\bpayroll\b/i],
  ['Supply chain',/\b(?:supply chain|logistics|procurement|sourcing|fulfil[l]?ment|merchandising|buying)\b/i],
  ['Information security',/\b(?:cyber(?:security)?|(?:information|it) security|security operations)\b/i],
  ['Research',/\bintelligence analyst\b/i],
  ['Studio',/\bstudio\b/i],
  ['Data science',/\b(?:data scien(?:tist|ce)|machine learning|ml|computer vision|applied ai)\b/i],
  ['Data engineering',/\b(?:data engineer(?:ing)?|sql dba|database engineer(?:ing)?|data platform)\b/i],
  ['Analytics',/\b(?:analytics|business intelligence|data (?:analyst|analysis)|product analyst|bi analyst|business analyst|social analyst)\b/i],
  ['Marketing',/\b(?:marketing|brand|campaign|martech|growth|influencer|user acquisition|consumer lifecycle|advertising|digital media|media strategy)\b/i],
  ['Product design',/\b(?:product design(?:er)?|ux|user experience|ui)\b/i],
  ['Product',/\bproduct (?:manager|management|lead|owner|officer)|\b(?:head|director|manager|vp) of product\b/i],
  ['Finance',/\b(?:finance|financial|accounting|fp&a|accounts receivable|investment(?:s)?|banking|wealth|portfolio strategist|tax)\b/i],
  ['Compliance',/\b(?:compliance|regulatory|legal|counsel)\b/i],
  ['Software',/\b(?:software|developer|web engineer|qa analyst|qa engineer|test automation|platform engineering)\b/i],
  ['Business systems',/\b(?:erp|sap|systems analyst|enterprise architect(?:ure)?|(?:business|it) systems)\b/i],
  ['Hardware',/\b(?:avionics|structural|structures|mechanical|thermal|electrical|dynamics|satellite|robotics|motor designer)\b/i],
  ['Manufacturing',/\b(?:production|manufacturing|machined components|additive)\b/i],
  ['Sales',/\b(?:sales|business development|partnerships)\b/i],
  ['Operations',/\b(?:operations|deployment|launch manager)\b/i],
  ['Strategy',/\b(?:strategy|corporate development|strategist)\b/i],
  ['Commerce',/\b(?:ecommerce|e-commerce|commerce)\b/i],
  ['Creative',/\b(?:creative|design|designer)\b/i],
  ['Communications',/\b(?:communications|publicity|public relations)\b/i],
  ['Technology',/\b(?:technology|it|ai|engineering)\b/i],
];
export function functionsFor(title){
  if(fraud(title))return ['Fraud analysis'];
  const s=norm(title).replace(/[-–—]/g,' ');
  if(/\bcreative production\b/.test(s))return [/marketing/.test(s)?'Marketing':'Media','Creative'];
  if(/\bpeople business partner\b|\bhrbp\b/.test(s))return ['People'];
  if(/\b(?:talent acquisition|recruiter|recruiting|recruitment)\b/.test(s))return ['Recruiting'];
  if(/\b(?:growth|marketing|product|performance) analytics\b/.test(s))return ['Analytics',...(/data scientist/.test(s)?['Data science']:[])];
  if(/\bpayroll\b/.test(s))return ['Payroll'];
  if(/\b(?:supply chain|strategic sourcing)\b/.test(s))return ['Supply chain'];
  if(/\b(?:product marketing|marketing tech(?:nology)?|martech)\b/.test(s))return ['Marketing'];
  if(/\b(?:product manager|product management)\b/.test(s))return ['Product'];
  if(/\b(?:data engineer|machine learning|ml engineer|computer vision|data scien)/.test(s))
    return patterns.filter(([f,r])=>['Data engineering','Data science','Analytics'].includes(f)&&r.test(s)).map(([f])=>f);
  if(/\b(?:growth|marketing|brand) analyst\b/.test(s))return ['Marketing','Analytics'];
  if(/\b(?:financial|data) analyst\b/.test(s)&&/\bfinancial\b/.test(s))return ['Finance',...(/\bdata analyst\b/.test(s)?['Analytics']:[])];
  if(/\b(?:partner|partnerships)\b/.test(s)&&/\bmarketing\b/.test(s))return ['Marketing'];
  let hits=patterns.filter(([,re])=>re.test(s)).map(([f])=>f);
  if(hits.length>1)hits=hits.filter(f=>!['Technology','Creative'].includes(f));
  if(hits.some(f=>['Hardware','Manufacturing','Commerce','Finance','Marketing','Sales','Information security','Business systems'].includes(f)))
    hits=hits.filter(f=>f!=='Operations');
  if(hits.includes('Marketing'))hits=hits.filter(f=>f!=='Product');
  return hits.slice(0,2);
}

const specialty=s=>norm(s).match(/\b(?:avionics|structur(?:es|al)|thermal|satellite|electrical|dynamics|robotics|mechanical)\b/g)?.map(s=>s.replace(/^structur(?:es|al)$/,'structure'))||[];
const quality=t=>/\b(?:qa|quality assurance|quality engineering|software test|test automation|sdet)\b/i.test(t);
export function specialtyMismatch(field,contactTitle,jobTitle){
  if(/\bpayroll\b/i.test(contactTitle)&&/\bpayroll\b/i.test(jobTitle)&&
     ((/implementation/i.test(contactTitle)&&/tax|compliance/i.test(jobTitle))||(/implementation/i.test(jobTitle)&&/tax|compliance/i.test(contactTitle))))
    return true;
  if(quality(jobTitle)&&!quality(contactTitle))return true;
  if(/\b(?:product marketing|martech|marketing technology)\b/i.test(jobTitle)&&!/product marketing|martech|marketing technology/i.test(contactTitle))
    return true;
  if(/\b(?:pacific northwest|northeast|southwest|midwest|southeast|regional)\b/i.test(contactTitle)&&/\b(?:national|global|worldwide)\b/i.test(jobTitle))
    return true;
  return (
    (field==='Hardware'&&!specialty(contactTitle).some(s=>specialty(jobTitle).includes(s)))||
    (field==='Finance'&&/\b(?:wealth|financial planner|advisor|portfolio strategist)\b/i.test(contactTitle)&&!/\b(?:wealth|advisor|financial planning|portfolio)\b/i.test(jobTitle))||
    (field==='Marketing'&&/user acquisition/i.test(contactTitle)&&!/acquisition|growth|performance|digital/i.test(jobTitle))||
    (field==='Operations'&&/launch manager|deployment manager|field operations/i.test(contactTitle)&&!/deployment|launch|field/i.test(jobTitle)));
}
