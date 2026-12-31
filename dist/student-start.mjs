// These are navigation choices, not profile answers. No personal information is
// saved here. The host owns each destination and every explicit task save.
const choices = [
  ['explore','I have no idea what I want to do.','Explore roles using skills from a class or project.'],
  ['practice','I know the role but lack experience.','Choose one skill to practise with a portfolio project.'],
  ['internship','I’m looking for an internship.','Check internship openings and recruiting windows.'],
  ['graduate','I’m graduating soon.','Shortlist openings and plan this week’s applications.'],
  ['sponsorship','I’m an international student.','Check the employer’s history. Past sponsorship is no guarantee.'],
  ['switch','I want to change careers.','Find roles that use your transferable skills.'],
  ['applications','I keep applying with no interviews.','Review one application and compare similar roles.'],
  ['interview','I have an interview coming up.','Use company news to prepare a question.']
];

export function startHere({expanded=true}={}) {
  return `<details class="sj-start"${expanded?' open':''}>
    <summary><span><small>Start here</small>What brings you here today?</span>
      <span class="sj-toggle"><span>Skip for now</span><span>Choose a goal</span></span>
    </summary>
    <p>Choose a starting point. You can come back and change it at any time.</p>
    <div class="sj-choices">${choices.map(([key,goal,hint])=>
    `<button type="button" data-action="journey-start" data-intent="${key}">
      <strong>${goal}</strong><span>${hint}</span></button>`).join('')}</div>
  </details>`;
}

// The dated observations in the Student Journey Review (30 December 2026,
// pp. 3–5) must never be included in live listings or personal fit calculations.
export const alexTask = 'Map one campaign workflow and show what changed after automating a step.';

export function alexGuide({publicPage=false, expanded=true}={}) {
  return `<details class="sj-guide"${expanded?' open':''}>
    <summary><span>Follow Alex’s example</span><small>5 steps</small></summary>
    <ol>
      <li><strong>Meet Alex Rivera</strong>In this fictional example, Alex graduates in eight months and wants a marketing analytics role.</li>
      <li><strong>Check the signal</strong>DoorDash went from 102 to 103 local adverts between 22 and 29 December 2026. The extra advert alone can’t explain why a team is recruiting.</li>
      <li><strong>Check the fit</strong>The archived <a href="https://job-boards.greenhouse.io/doordashusa/jobs/8510190" target="_blank" rel="noopener noreferrer">GTM Engineer role</a> asks for at least five years of relevant experience, including two in production automation. Alex built an Excel tracker for campaign costs. That shows analytical skill, but leaves automation experience unconfirmed.</li>
      <li><strong>Find a person</strong>Look for a recent graduate in marketing operations. Ask “Which workflow did you automate first, and what did your team measure?”</li>
      <li><strong>Prepare an example</strong>${alexTask} Review the task, then save it in the demo. Find it again in Tasks.</li>
    </ol>
    <div class="sj-end">${publicPage
      ? '<a href="/demo/?guide=alex">Try it as Alex</a><span>No sign-up needed.</span>'
      : '<button type="button" data-action="alex-task">Review sample task</button><span>Demo progress stays in this browser.</span>'}
    </div>
  </details>`;
}

// Only fixed copy and controls. Intent names and profile values are never inserted.
export function goalPrompt(intent,account){
  const button=(action,label,attributes='')=>'<button type="button" class="text-button" data-action="'+action+'" '+attributes+'>'+label+'</button>';
  const paths=account?button('coach','Explore related paths','data-tool="paths"'):button('radar-matches','Explore sample roles');
  const prompts=new Map([
    ['explore',['Start with a project','Pick a skill you enjoyed using in class. Search these examples for that skill and check which duties use it.']],
    ['switch',['Find a transferable skill','Choose one problem you solved at work. Look for the same problem in a different industry and compare the tools used.']],
    ['internship',['Check recruiting windows',account?'Review internship dates and deadlines in the original advert. Compare past hiring activity to decide when to check back.':'Use these archived roles for practice. Check current openings and internship dates with the employer.',button('radar-open','Compare hiring periods')]],
    ['graduate',['Plan this week’s applications','Save two openings, check the minimum experience and prepare one example for each. Try “analyst” or “associate” if the search is too narrow.',button('plan-week','Plan this week')]],
    ['sponsorship',['Check the specific vacancy','Past H-1B approvals do not guarantee sponsorship. Check the advert and ask the recruiter whether the role is eligible.',account?button('radar-open','Compare employer histories'):'']],
    ['applications',['Review one application','Open a recent application and compare your strongest example with the first requirement. Try a related role if the experience gap is large.',(account?button('coach','Compare a job description','data-tool="compare"'):'')+paths]],
    ['interview',['Turn company news into a question','Choose the employer, check the source and date, then ask how the development affects this team. Save a question for your interview.',button('radar-open','Compare company news')]]
  ]);
  if(!prompts.has(intent))return '';
  const [title,copy,actions='']=prompts.get(intent);
  return '<aside class="sj-goal"><strong>'+title+'</strong><p>'+copy+'</p><div class="sj-actions">'+actions+button('dismiss-goal','Dismiss')+'</div></aside>';
}
