// Discovery uses only the title stated by the source. A role can span several
// functions, so keep every matching label in a consistent display order.
const functionRules = [
  ['Sales', /\b(sales|account (executive|manager|director)|business development|partnerships?|sdr|bdr|revenue (officer|operations|enablement))\b/],
  ['Marketing', /\b(marketing|brand|communications?|public (relations|affairs)|social media|advertising|seo|demand generation|growth (officer|manager|lead)|content strateg(?:y|ist))\b/],
  ['Finance', /\b(finance|financial|account(?:ants?|ancy|ing)|investment|banking|banker|treasur(?:er|y)|wealth|portfolio|fixed income|credit|private equity|equity research|capital markets|controller|tax|audit(?:or|ing)?|cfo|fp\s*&\s*a)\b/],
  ['Data & analytics', /\b(data|analyst|analytics|business intelligence|bi|quantitative|statistic(?:s|ian)|machine learning|insights)\b/],
  ['Consulting', /\b(consulting|consultant|advisory|advis[eo]r)\b/],
  ['Operations', /\b(operations|logistics|supply chain|procurement|manufacturing|project manager|program(?:me)? manager|coo)\b/],
  ['Technology', /\b(technology|software|engineer(?:ing)?|developer|cloud|it|information systems|cybersecurity|information security|artificial intelligence|machine learning|ai|cto)\b/],
  ['Human resources', /\b(human resources|hr|hrbp|chro|recruit(?:er|ing|ment)|talent acquisition|people (officer|operations|partner)|sourcer|staffing)\b/],
  ['Product & design', /\b(product (manager|management|owner|officer)|head of product|design(?:er)?|ux|ui)\b/],
  ['Education & research', /\b(education|professor|lecturer|dean|faculty|instructor|teacher|research(?:er)?)\b/],
  ['Healthcare', /\b(health ?care|clinical|nurse|physician|medical|pharmacist)\b/],
  ['Legal & policy', /\b(legal|lawyer|counsel|attorney|public policy|compliance|paralegal)\b/]
];

// These groups describe title wording, not authority to hire. Specific roles
// take precedence over words such as "associate" in "associate manager".
const levelRules = [
  ['Students & interns', /\b(intern|internship|student|trainee|apprentice)\b/],
  ['Academics', /\b(professor|lecturer|faculty|dean|provost|chancellor|postdoc)\b/],
  ['Leaders', /\b(chief|ceo|cfo|coo|cto|cio|cmo|chro|ciso|president|[es]?vp|director|head of|founder|chair(?:man|woman)?)\b/],
  ['Managers', /\b(manager|supervisor|team lead)\b/],
  ['Practitioners', /\b(analyst|associate|specialist|coordinator|account executive|representative|sdr|bdr|engineer|developer|scientist|designer|consultant|advis[eo]r|recruiter|accountant|strategist|researcher|officer|marketer|hr business partner|human resources business partner)\b/]
];

export const FUNCTIONS = Object.freeze(functionRules.map(([label]) => label));
export const LEVELS = Object.freeze(['Practitioners', 'Managers', 'Leaders', 'Students & interns', 'Academics', 'Unspecified']);

export function classifyTitle(title) {
  // Some speaker biographies include an employer after the job title.
  let role = typeof title === 'string' ? title.toLowerCase().split(/\s+(?:at|@|\|)\s+/, 1)[0] : '';
  role = role.replace(/[\s\-–—]+/g, ' ').trim();
  if (/^(?:the )?(university|college|school|institute) of\b/.test(role)) role = '';
  return {
    functions: functionRules.filter(([, pattern]) => pattern.test(role)).map(([label]) => label),
    level: levelRules.find(([, pattern]) => pattern.test(role))?.[0] ?? 'Unspecified'
  };
}
