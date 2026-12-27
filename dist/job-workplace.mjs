import {escapeHtml as esc} from './core.mjs';

// Editorial interview prompts only. No reviews, source records, ratings or user data.
const guidance = {
  schedule:['Working hours','Ask for a typical week and a busy one. The difference tells you how predictable your time would be.'],
  growth:['Career development','Listen for a recent example and clear criteria. If the answer is vague, ask who would coach you.'],
  load:['Workload','Listen for what the team put on hold. If everything stayed urgent, ask who provided cover.'],
  change:['Changing priorities','Look for a clear decision and a revised plan. Ask how the team found out what had changed.'],
  tools:['Day-to-day support','Ask for a recent example. Find out who resolved the issue and how long the team waited.'],
  voice:['Speaking up','Listen for what changed after someone spoke up. A specific example gives you more to go on than a values statement.'],
  control:['Decision-making','Listen for where your authority ends and who helps when a decision gets stuck.'],
  pay:['Pay and progression','Ask which terms are guaranteed, which depend on performance and where you can confirm them in writing.'],
  staff:['Team capacity','Listen for how responsibilities were reassigned and whether deadlines changed with them.']
};
const questions = new Map([
  ["[solidcore]",["schedule","How far ahead would I know my schedule, and how are weekend commitments shared?"]],
  ["Action Property Management",["schedule","Which parts of this job require being on site, and who covers urgent issues outside those hours?"]],
  ["AEG Worldwide",["growth","After a busy event season, how do you decide who takes on a bigger assignment?"]],
  ["Anduril Industries",["load","During the last delivery push, how often did this team work late and what work was postponed?"]],
  ["Applied Intuition",["schedule","What does a normal week on site look like for this team, and how does that change near delivery?"]],
  ["Aprio",["load","How do you redistribute work when several client deadlines fall in the same week?"]],
  ["Aventon",["change","When a launch date changes, who adjusts the priorities for this role?"]],
  ["AXS",["tools","If a ticketing issue comes up close to an event, who helps this team resolve it?"]],
  ["Buck Mason",["voice","What’s a recent example of a suggestion from a new hire changing how the team works?"]],
  ["Certified Group",["load","How do you keep quality checks in place when the volume of work spikes?"]],
  ["CHAOS Industries",["control","How would my manager and I agree on what a successful first month looks like?"]],
  ["CIM Group",["voice","How do junior colleagues raise a concern before a major decision is made?"]],
  ["Complex",["tools","What tends to hold up a project between the initial idea and final approval?"]],
  ["CourtAvenue",["change","When a client changes the brief, how do you agree on a revised deadline?"]],
  ["CrossCountry Consulting",["growth","How are people assigned to projects that teach them a new skill?"]],
  ["Discord",["change","How do you decide whether to finish existing work or switch to a new product priority?"]],
  ["Discovery Cube",["load","How do you cover peak visitor periods without dropping the team’s other commitments?"]],
  ["DoorDash",["load","If a position is unfilled, how do you adjust targets for the people covering it?"]],
  ["Eggs Unlimited",["growth","What would I need to demonstrate to take on a larger area of responsibility here?"]],
  ["Experian",["pay","How are increases within the same job level decided and communicated?"]],
  ["Fanatics Collectibles",["control","How does this team settle competing requests around a major release?"]],
  ["FieldAI",["tools","How are decisions made in the field documented for colleagues working elsewhere?"]],
  ["Figma",["tools","When a new product launches, what guidance is ready for this team on day one?"]],
  ["FIGS",["change","Can you walk me through a recent change in priorities and what the team stopped doing?"]],
  ["Fluxergy",["staff","Which responsibilities have moved between people on this team in the past year?"]],
  ["GoodLeap",["pay","What determines a pay rise in this role without a change of title?"]],
  ["Hadrian",["load","When production deadlines move, how does that affect this team’s hours and recovery time?"]],
  ["Holthouse (HCVT)",["load","How does the team plan cover during busy season and make time for recovery afterwards?"]],
  ["ICEYE US",["change","How does this US team find out about changes that affect work across locations?"]],
  ["IPSY",["control","Which decisions could I make independently during a campaign or project?"]],
  ["LA28",["voice","When a deadline is tight, how do people raise concerns about the impact on colleagues?"]],
  ["Liquid I.V.",["control","Can you give an example of a decision someone in this role made without senior approval?"]],
  ["Mach Industries",["load","When several urgent tasks arrive together, who decides what can wait?"]],
  ["Madhappy",["growth","What would a manager do to help a new hire build skills in the first few months?"]],
  ["Match Group",["schedule","How is coverage handled when someone in another time zone is away?"]],
  ["MediaAlpha",["tools","What gets documented when work passes from one team to another?"]],
  ["Mercer Advisors",["growth","What opportunities are there to move from routine tasks into more complex assignments?"]],
  ["MG Properties",["growth","How does someone in this position progress to managing a wider portfolio?"]],
  ["Million Dollar Baby Co.",["change","When more teams get involved in a decision, how do you keep the work moving?"]],
  ["MobilityWare",["tools","What does it take to get a small improvement approved and into production?"]],
  ["Naughty Dog",["pay","What makes up the total compensation package for this position beyond base pay?"]],
  ["Olsson",["load","How is routine work shared when several client projects overlap?"]],
  ["OpenX",["control","When two senior stakeholders disagree, who gives this team a final decision?"]],
  ["Outpost",["staff","If a project changes direction, what happens to the people assigned to it?"]],
  ["Philz Coffee",["pay","Which parts of the compensation package depend on location or hours worked?"]],
  ["PlayStation Global",["growth","What did the last person who moved up from this role demonstrate?"]],
  ["Point B",["staff","How do you transition people between assignments when a client engagement ends?"]],
  ["Quick Release",["pay","How are salary bands explained to new hires, and what changes with each level?"]],
  ["RCLCO",["load","How do you balance recurring work with development opportunities when deadlines overlap?"]],
  ["Red Bull",["load","During a peak week, how much time goes to reporting compared with the core work of this role?"]],
  ["Reddit",["tools","How do people here get a recurring technical obstacle prioritised for a fix?"]],
  ["Reformation",["schedule","How much notice does this team get when working hours need to change?"]],
  ["Relativity Space",["tools","What practical support does the team have when equipment or facilities slow a project down?"]],
  ["Restaurant365",["change","When a department changes direction, how are goals for individual roles updated?"]],
  ["Rexford Industrial",["load","How is work divided when the property portfolio grows faster than planned?"]],
  ["Rivian and Volkswagen Group Technologies",["tools","How does this team resolve a handover that spans sites or time zones?"]],
  ["Rocket Lab",["growth","What is an example of someone taking on more responsibility without leaving this team?"]],
  ["RPA",["growth","How does someone earn a chance to work on a more ambitious client brief?"]],
  ["Saviynt",["schedule","Who covers urgent customer issues outside normal hours, and how often does that happen?"]],
  ["Sensor Tower",["change","When a target changes mid-quarter, how do you update expectations for this role?"]],
  ["Service Champions",["load","What support is available when several jobs take longer than scheduled?"]],
  ["SingerLewak",["load","How do actual hours outside busy season compare with the busiest weeks?"]],
  ["SpaceX",["control","How do I get feedback early enough to correct course before a major milestone?"]],
  ["Sweet James",["pay","How are performance incentives calculated, and which parts would I directly influence?"]],
  ["TAE Power Solutions",["change","How do longer-term priorities translate into the next few months of work here?"]],
  ["TCL North America",["pay","How are performance reviews linked to salary changes for this location?"]],
  ["Tenant Inc.",["voice","What happened the last time someone raised a concern about how the team operates?"]],
  ["Terran Orbital Corporation",["staff","How does the team preserve knowledge when an experienced colleague moves on?"]],
  ["Tevora",["growth","Who reviews work when a newer team member first handles a complex assignment?"]],
  ["The Trade Desk",["control","Which decisions would I own, and which would need director or executive approval?"]],
  ["Trace3",["tools","If an internal system slows down a customer request, what support can the team call on?"]],
  ["Tripalink",["load","How do you plan staffing around the busiest parts of the property cycle?"]],
  ["True Anomaly",["load","When delivery dates compete, what did this team deprioritise most recently?"]],
  ["Twitch",["change","How does the team adapt wider company policies to the work it does locally?"]],
  ["Vast",["schedule","What are the expectations for on-site work on this team, and how are exceptions handled?"]],
  ["Veeva Systems",["schedule","How do teams cover client commitments when someone takes leave?"]],
  ["Verkada",["growth","What evidence do managers look for when recommending someone for promotion?"]],
  ["VeSync",["voice","How can someone challenge a decision that affects their day-to-day work?"]],
  ["Viant Technology",["load","When client demand spikes, how does the team share urgent requests?"]],
  ["Ware Malcomb",["tools","Who would help me find specialist support during my first project?"]],
  ["ZipRecruiter",["staff","How do changes in recruitment demand affect the work this team takes on?"]],
  ["Zoox",["growth","What does the path from training to independent responsibility look like here?"]],
]);

export function workplace(name,title=''){
  const entry=questions.get(name);
  if(!entry)return '';
  const [key,base]=entry;
  const [label,advice]=guidance[key];
  let question=base;
  if(name==='Figma'&&/\b(sales|account executive)\b/i.test(title))
    question='When a new product launches, which materials are ready for sales and what does each rep build?';
  if(name==='Red Bull'&&/\b(field sales|account sales|territory sales)\b/i.test(title))
    question='In a busy week, how much time goes to reporting compared with customer visits?';
  if(name==='Anduril Industries'&&/\b(software|engineer|engineering)\b/i.test(title))
    question='During the last release or test cycle, how often did engineers work late and what changed afterwards?';
  return '<details class="z94-workplace"><summary>What I’d check at '+esc(name)+' · '+esc(label)+'</summary>'+
    '<p>“'+esc(question)+'”</p><small>'+esc(advice)+'</small>'+
    '<small>Ask about this team and location. Practices can vary across the company.</small></details>';
}
