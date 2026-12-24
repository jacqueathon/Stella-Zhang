// Researched company packages. Every fact was read on the date in `checked` and carries
// its source. Interview questions say where they came from:
//   reported  - an interview candidate said it was asked
//   guide     - a third-party preparation guide listed it
//   practice  - written by the team from the job posting
// Add a company by adding an object of the same shape.
const glassdoorAnalyst = 'https://www.glassdoor.com/Interview/Anduril-Business-Operations-Analyst-Interview-Questions-EI_IE3546800.0,7_KO8,35.htm';
const glassdoorOps = 'https://www.glassdoor.com/Interview/Anduril-Business-Operations-Interview-Questions-EI_IE3546800.0,7_KO8,27.htm';
const glassdoorManager = 'https://www.glassdoor.com/Interview/Anduril-Business-Operations-Manager-Interview-Questions-EI_IE3546800.0,7_KO8,35.htm';
const glassdoorReviews = 'https://www.glassdoor.com/Reviews/Anduril-free-food-Reviews-EI_IE3546800.0,7_KH8,17.htm';
const dataford = 'https://dataford.io/interview-guides/anduril/operations-manager';
const datafordAnalyst = 'https://dataford.io/interview-guides/anduril/business-analyst';
const scoutify = 'https://scoutify.com/companies/andurilindustries/interview/';

export const companyPackages = [{
  id: 'anduril',
  name: 'Anduril Industries',
  short: 'Anduril',
  aliases: ['anduril', 'anduril industries'],
  checked: '2026-12-21',
  base: 'Costa Mesa, California',
  industry: 'Defense technology',
  track: 'Strategy & operations',
  summary: 'Anduril builds autonomous defense hardware on one software platform, Lattice, and is now trying to manufacture it at scale. That scaling problem is why its operations roles exist.',

  meet: [
    {who: 'Alumni of your university who work there', how: 'Open the company page on LinkedIn, choose People, then filter by school.', ask: 'How they got in, and what surprised them.'},
    {who: 'Business operations analysts and associates', how: 'Search "business operations" in the same tab.', ask: 'What a normal week looks like and which tools they use.'},
    {who: 'Production strategy and operations', how: 'Search "production strategy" in the same tab.', ask: 'Which problems the team takes on first.'},
    {who: 'Early career recruiters', how: 'Search "university recruiting" in the same tab.', ask: 'Whether the posting is still being filled, and in which location.'},
  ],

  research: {
    leadership: {
      title: 'Leadership',
      items: [
        {name: 'Brian Schimpf', role: 'Co-founder and chief executive', note: 'Former engineering lead at Palantir. Wrote the investor letter published with the 2026 raise.'},
        {name: 'Palmer Luckey', role: 'Founder', note: 'Founded Oculus VR. The public face of the company.'},
        {name: 'Trae Stephens', role: 'Co-founder and executive chairman', note: 'Also at the investment firm Founders Fund.'},
        {name: 'Matt Grimm', role: 'Co-founder and chief operating officer', note: 'Leads the operating side, so his public talks are worth hearing first.'},
        {name: 'Christian Brose', role: 'President and chief strategy officer', note: 'Leads the strategy side.'},
      ],
      source: 'https://www.forex.com/en-us/news-and-analysis/anduril-ipo-everything-you-need-to-know-about-anduril/',
    },
    vision: {
      title: 'Vision',
      text: 'Change how the United States and its allies make defense equipment. Anduril pays for its own research and sells finished products. Traditional contractors are often paid their costs plus a fee.',
      source: 'https://www.anduril.com/news/anduril-announces-usd5b-series-h-raise',
    },
    money: {
      title: 'Revenue and funding',
      rows: [
        ['2024 revenue', 'About $1 billion', 'Reported'],
        ['2025 revenue', '$2.2 billion', 'From the chief executive\'s letter'],
        ['2026 revenue', 'About $4.3 billion', 'Press projection, not confirmed'],
        ['2026 operating loss', 'About $1.2 billion', 'Press projection, not confirmed'],
        ['Latest raise', '$5 billion at a $61 billion valuation, May 2026', 'Announced by Anduril'],
        ['Army enterprise contract', 'Up to $20 billion over as long as 10 years', 'A ceiling, not guaranteed revenue'],
      ],
      source: 'https://www.tectonicdefense.com/anduril-raises-5b-series-h-at-61b-valuation/',
      more: [['2026 projections', 'https://okara.ai/blog/anduril-revenue-growth'], ['Army contract', 'https://www.battlepolicy.com/anduril/']],
    },
    products: {
      title: 'Main products',
      rows: [
        ['Software', 'Lattice, which joins sensor data and controls the systems'],
        ['Surveillance', 'Sentry towers'],
        ['Counter-drone', 'Roadrunner and Anvil interceptors, Pulsar electronic warfare'],
        ['Air', 'Ghost and Altius drones, Barracuda missiles, Fury uncrewed fighter'],
        ['Undersea', 'Dive and Ghost Shark vehicles'],
        ['Factories', 'Arsenal-1 in Ohio began producing Fury in March 2026, ahead of plan'],
      ],
      source: 'https://vishinary.substack.com/p/whats-priced-in-anduril-and-the-price',
    },
    culture: {
      title: 'Culture',
      list: [
        'Ownership and speed: small teams, high autonomy, and people expected to act without being told.',
        'Mission first: the "Don\'t work at Anduril" hiring campaign is meant to put off people who are not committed.',
        'Long hours: Glassdoor reviewers describe 50 to 60 hour weeks and rate work-life balance near 3 out of 5.',
        'Uneven between teams, according to the same reviews. Ask about the team you would join.',
      ],
      source: glassdoorReviews,
    },
    risks: {
      title: 'What an informed candidate also knows',
      list: [
        'The Wall Street Journal has reported product failures in tests and in Ukraine.',
        'The work is contested on ethical grounds. Decide what you think before the interview.',
      ],
      source: 'https://www.insidedeeptech.com/anduril-industries-lattice-fury-arsenal-full-guide/',
    },
    words: {
      title: 'Words to use when they are true of you',
      list: ['Ownership', 'Bias for action', 'Ambiguity', 'Scrappy analysis', 'Trade-offs', 'On time, with quality, at cost'],
      note: 'Attach each one to an example. A list of buzzwords reads as rehearsed.',
      source: 'https://jobs.thrivecap.com/companies/anduril/jobs/50561692-strategy-operations',
    },
  },

  roles: [
    {
      id: 'business-operations-analyst-2027', title: '2027 Early Career Business Operations Analyst', status: 'open', checked: '2026-10-26',
      place: 'Costa Mesa, Seattle or Washington DC', pay: '$78,000 to $104,000',
      url: 'https://job-boards.greenhouse.io/andurilindustries/jobs/5271811007?gh_jid=5271811007',
      note: 'The title has also appeared as Associate, and as Analyst - Connected Warfare. Use the wording on the page when you apply.',
      requirements: [
        {text: 'Build repeatable, automated analytics models and pipelines for business metrics', kind: 'duty', terms: ['Automation', 'Data analysis', 'Python', 'SQL']},
        {text: 'Create self-service dashboards for functional teams', kind: 'duty', terms: ['Dashboards']},
        {text: 'Turn complex analysis into presentations for senior leaders', kind: 'duty', terms: ['Presentations']},
        {text: 'Find bottlenecks and fix them with quantitative analysis', kind: 'duty', terms: ['Process improvement']},
        {text: 'Partner with leadership on trade-offs and decisions', kind: 'duty', terms: ['Stakeholders', 'Strategy']},
        {text: 'Exposure to Salesforce, Oracle, Palantir Foundry, Databricks or SQL', kind: 'preferred', any: true, terms: ['SQL', 'Salesforce', 'Oracle', 'Palantir Foundry', 'Databricks']},
        {text: 'Strong Excel modeling and pivot tables', kind: 'preferred', terms: ['Excel']},
        {text: 'Self-driven, organized and proactive about follow-through', kind: 'preferred', terms: ['Ownership']},
        {text: 'Studying for, or recently finished, a degree in business operations, business analytics or a related field', kind: 'check'},
        {text: 'U.S. person status, because the work uses export-controlled information', kind: 'check'},
        {text: 'Able to start full time in 2027', kind: 'check'},
      ],
    },
    {
      id: 'strategy-operations-production', title: 'Strategy & Operations, Production', status: 'open', checked: '2026-12-21',
      place: 'Costa Mesa', pay: '$147,000 to $196,000',
      url: 'https://job-boards.greenhouse.io/andurilindustries/jobs/4728436007?gh_jid=4728436007&gh_src=',
      warn: 'Asks for 2 to 5+ years',
      note: 'Asks for experience, so it is a stretch for most new graduates.',
      requirements: [
        {text: 'Solve ambiguous, cross-functional problems and research trade-offs', kind: 'duty', terms: ['Ambiguity', 'Strategy']},
        {text: 'Own operational projects from definition through implementation', kind: 'duty', terms: ['Project management', 'Ownership']},
        {text: 'Improve processes for inventory, asset tracking and quality data', kind: 'duty', terms: ['Inventory', 'Quality', 'Process improvement']},
        {text: 'Work with business systems such as ERP and MRP', kind: 'duty', terms: ['ERP', 'MRP']},
        {text: 'Run quick analyses in Excel, Palantir Foundry or similar tools', kind: 'required', any: true, terms: ['Excel', 'Palantir Foundry', 'Data analysis']},
        {text: 'Manage stakeholders and lead large meetings', kind: 'required', terms: ['Stakeholders', 'Leadership']},
        {text: 'Communicate clearly with senior leadership', kind: 'required', terms: ['Presentations']},
        {text: '2 to 5+ years in consulting, investment banking, internal operations, business analysis or similar work', kind: 'check'},
        {text: 'U.S. person status, because the work uses export-controlled information', kind: 'check'},
      ],
    },
    {
      id: 'test-evaluation-operations-2027', title: '2027 Early Career Test & Evaluation Operations Analyst', status: 'open', checked: '2026-12-21',
      place: 'Costa Mesa', pay: '$88,000 to $117,000',
      url: 'https://job-boards.greenhouse.io/andurilindustries/jobs/5296757007?gh_jid=5296757007',
      warn: 'Needs an engineering degree',
      note: 'Asks for a mechanical or computer engineering degree, or a related field. A business degree alone is likely to be screened out.',
      requirements: [
        {text: 'Own test coordination across programs and test sites', kind: 'duty', terms: ['Project management', 'Scheduling']},
        {text: 'Set up an intake process for test event requirements', kind: 'duty', terms: ['Process improvement', 'Scheduling']},
        {text: 'Keep range documents, manuals and safety protocols up to date', kind: 'duty', terms: ['Documentation']},
        {text: 'Work with engineers, facilities teams and outside test ranges', kind: 'duty', terms: ['Stakeholders']},
        {text: 'Project management experience in a technical setting', kind: 'preferred', terms: ['Project management']},
        {text: 'Degree in mechanical engineering, computer engineering or a related field', kind: 'check'},
        {text: 'U.S. person status, because the work uses export-controlled information', kind: 'check'},
        {text: 'Able to start full time in 2027', kind: 'check'},
      ],
    },
    {
      id: 'strategic-global-operations', title: 'Strategic Global Operations, US East', status: 'past', checked: '2026-09-01',
      place: 'Costa Mesa', pay: '$112,000 to $149,000',
      url: 'https://jobs.hardwarefyi.com/jobs/anduril-industries-strategic-global-operations-us-east',
      warn: 'Asks for 3 to 5 years',
      note: 'An older description seen on a job board. Use it to learn what this team looks for when nothing current fits.',
      requirements: [
        {text: 'Solve cross-functional process, analytics and system problems for production and product teams', kind: 'duty', terms: ['Process improvement', 'Data analysis']},
        {text: 'Focus on project management, operations and analytics', kind: 'required', terms: ['Project management', 'Operations', 'Data analysis']},
        {text: 'A very high bar for execution', kind: 'required', terms: ['Ownership']},
        {text: '3 to 5 years in defense, engineering, technology or finance', kind: 'check'},
      ],
    },
  ],

  process: {
    steps: [
      {title: 'Recruiter screen', text: 'Your background, your interest in the company, pay range and U.S. person status.'},
      {title: 'Hiring manager call, about 30 minutes', text: 'Mostly "tell me about a time when" questions.'},
      {title: 'Take-home assignment or case study', text: 'Due within a set number of days.'},
    ],
    note: 'This is what candidates for business operations analyst roles described. Only a few reports exist and some are several years old. Guides describe a longer route for strategy and operations, with back-to-back behavioral interviews and a case. Ask the recruiter which one you will get.',
    source: glassdoorAnalyst,
  },

  interview: [
    {
      id: 'informational', title: 'Informational', aim: 'The recruiter screen and any networking call. They want a clear story and a real reason for choosing the company.',
      questions: [
        {q: 'Why Anduril?', from: 'reported', source: glassdoorAnalyst, tip: 'Name one thing this company does that others do not, then the operations problem it creates.'},
        {q: 'Why defense?', from: 'reported', source: glassdoorAnalyst, tip: 'Your own view. Write it in two honest sentences.'},
        {q: 'Why business operations?', from: 'reported', source: glassdoorAnalyst, terms: ['Process improvement', 'Operations'], tip: 'Start from a process you improved, then say why you want to do more of it.'},
        {q: 'Tell me about yourself.', from: 'reported', source: glassdoorAnalyst, terms: ['Ownership', 'Leadership'], tip: 'Forty-five seconds: what you study, your strongest result, why this role.'},
        {q: 'Which location do you want, and when can you start?', from: 'practice', tip: 'Give one first choice and one date.'},
      ],
      ask: [
        'Arsenal-1 started production ahead of schedule. Which operations problem got harder once it began?',
        'The Army contract folded more than 120 purchases into one. How has that changed what this team tracks each week?',
        'When someone new does well here in their first 90 days, what have they usually taken on?',
      ],
    },
    {
      id: 'behavioral', title: 'Behavioral', aim: 'The part candidates report most. Prepare five stories and reuse them. Keep each under two minutes.',
      questions: [
        {q: 'Tell me about managing disagreement between cross-functional partners.', from: 'reported', source: glassdoorManager, terms: ['Stakeholders'], tip: 'Say what each side wanted, what you did, and what changed.'},
        {q: 'What are your greatest strengths, and your weaknesses?', from: 'reported', source: glassdoorOps, tip: 'Three or four strengths, each with proof. Real weaknesses, each with what you now do about it.'},
        {q: 'Where do you see yourself in 15 years?', from: 'reported', source: glassdoorAnalyst, tip: 'A direction, not a job title.'},
        {q: 'Tell me about a time you took ownership of a project that was not yours.', from: 'reported', source: scoutify, terms: ['Ownership'], tip: 'Reported by program manager candidates. Say why you stepped in.'},
        {q: 'When a risk derails a plan, how do you communicate it?', from: 'reported', source: scoutify, terms: ['Risk', 'Project management'], tip: 'Reported by program manager candidates. Early, plainly, and with options.'},
        {q: 'Tell me about persuading someone senior with data.', from: 'practice', terms: ['Dashboards', 'Presentations', 'Data analysis'], tip: 'What they believed first, what you showed them, what they decided.'},
      ],
      ask: [
        'Tell me about a time this team changed a decision because of an analyst\'s work. What made it land?',
        'When production, finance and engineering want different things, how does this team help them decide?',
        'What does a disagreement look like here when it goes well?',
      ],
    },
    {
      id: 'technical', title: 'Technical', aim: 'Expect a take-home case and questions about metrics. One candidate reported no technical questions, but the posting asks for SQL, Excel and dashboards.',
      questions: [
        {q: 'Take-home assignment or case study', from: 'reported', source: glassdoorAnalyst, terms: ['Data analysis', 'Presentations'], tip: 'Put the answer on the first page, then assumptions, analysis, risks and next step.'},
        {q: 'Design a set of measures for a hardware deployment.', from: 'guide', source: dataford, terms: ['Dashboards', 'Data analysis'], tip: 'One outcome, such as units delivered on time and working, then the three or four things that drive it.'},
        {q: 'What are early and late signs of a supply bottleneck?', from: 'guide', source: dataford, terms: ['Supply chain', 'Inventory'], tip: 'Early: supplier delays, part shortages, growing queues. Late: missed deliveries, extra cost.'},
        {q: 'A measure dropped suddenly. What do you do?', from: 'guide', source: dataford, terms: ['Data analysis', 'Quality'], tip: 'Check the data first. Then split by time, site, product and step.'},
        {q: 'In SQL, find the average lead time and its spread by vendor.', from: 'guide', source: dataford, terms: ['SQL'], tip: 'Join orders to receipts, take the date difference, group by vendor. Mention orders not yet received.'},
        {q: 'Should we expand in Region A or Region B?', from: 'guide', source: datafordAnalyst, terms: ['Strategy'], tip: 'Agree the goal, choose three or four criteria, estimate, recommend, and say what would change your mind.'},
      ],
      ask: [
        'Which number does leadership look at first each week, and how much do you trust the data behind it?',
        'When should a quick spreadsheet here become a lasting pipeline?',
        'What question about the business can you still not answer with the data you have?',
      ],
    },
    {
      id: 'culture', title: 'Team and culture fit', aim: 'They check that you believe in the mission, want the pace, and act without being told.',
      questions: [
        {q: 'How do you fit in a startup environment?', from: 'reported', source: scoutify, terms: ['Ambiguity', 'Ownership'], tip: 'Reported by program manager candidates. A time you worked without a clear brief.'},
        {q: 'What do you do in your spare time?', from: 'guide', source: dataford, tip: 'Be yourself. They want to know who they will work beside.'},
        {q: 'Are you comfortable with the work being used in combat?', from: 'practice', tip: 'An honest answer you have thought through. If you have limits, know them.'},
        {q: 'The hours are long. How do you stay effective?', from: 'practice', tip: 'A real example, not a promise.'},
      ],
      ask: [
        'What kind of person is impressive on paper but struggles on this team?',
        'What do people here disagree about that you think is healthy?',
        'What has kept you here, and what would you change if you could?',
      ],
    },
  ],
}];
