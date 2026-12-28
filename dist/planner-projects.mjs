// The order keeps related roles together in the three-row practice browser.
// Role names match career-paths.mjs and remain stable when a student edits a task.
export const projects = [
  ['Simplify a sign-up form','Have someone try signing up. Watch where they get stuck, change that step and let them try again.','UX designer'],
  ['Decide what to build next','Pick three features people have asked for. Choose one to build first and explain why the other two can wait.','Associate product manager'],
  ['Fix a bug and keep it fixed','Find a bug in a small app. Write a test that catches it, fix the bug and run the test again.','Software engineer'],
  ['Map a slow process','Identify what’s slowing a process down and propose a change that saves time or cuts costs.','Business analyst'],
  ['Build a dashboard with public data','Pick an industry and build a dashboard around a current issue. Use the data to show how you could help solve it as an analyst.','Data analyst'],
  ['Model three revenue scenarios','Compare how rising, falling and steady sales affect a company’s revenue and the decisions it should make.','Financial analyst'],
  ['Compare two campaigns','Find two ads for similar products. Compare who each one reached and explain where you’d spend the next $1,000.','Marketing coordinator'],
  ['Design a campaign people can recognize','Create a poster and a social post for the same event. Use the same colors and type so people can tell they go together.','Graphic designer'],
  ['Edit a one-minute story','Show a rough cut to a few people. Find the part that lost their attention and recut it.','Media producer'],
  ['Compare three competitors','Look at pricing, features and customer reviews. Use five slides to show one thing the company should do differently.','Strategy analyst'],
  ['Plan a first sales call','Pick a company you’d like to sell to. Outline how you’d find out what’s costing them time or money before pitching anything.','Sales development representative'],
  ['Plan a community event','Pick a group you want to reach. Plan how you’ll get the word out and track which invites bring people in.','Community outreach coordinator'],
  ['Find the missing money','Compare a sample ledger with a bank statement. Flag duplicate charges and missing entries, then account for the difference.','Accountant'],
  ['Turn a policy into a checklist','Pick a published company policy. List what you’d check and what records would show the team followed it.','Compliance analyst'],
  ['Write a one-page policy brief','Use two public sources to explain a local issue. Recommend one change and spell out who it would affect.','Policy analyst'],
  ['Forecast stock for a busy season','Use last year’s sales to estimate how much a store should order and when it needs to arrive.','Supply chain coordinator'],
  ['Cut waste on an assembly line','Map out how a product gets made. Find a step that wastes material and estimate the cost per batch.','Manufacturing engineer'],
  ['Work backward from an event date','Pick a campus event. Set deadlines for the venue, vendors and promotion, then flag anything that could hold up the rest.','Project coordinator'],
  ['Compare two floor plans','Draw two layouts for the same space. Trace the route from the entrance to each room and flag any barriers to access.','Architectural designer'],
  ['Find a way to cut energy use','Chart a building’s monthly energy use. Compare the cost and expected savings of two changes.','Sustainability analyst'],
  ['Prepare for a supervised workshop','Use your training handbook to draft a safety checklist. Review it with your instructor before the exercise.','Electrical apprentice'],
  ['Make a research chart easy to read','Pick a public study with data you can use. Chart one finding, label the units and explain what the chart shows in one sentence.','Laboratory assistant'],
  ['Compare three studies','Find three papers on the same topic. Compare how they collected their data and explain why their results might differ.','Research assistant'],
  ['Test a sales forecast','Use past sales to predict monthly orders. Check how often your forecast beats simply using the previous month’s total.','Machine learning engineer'],
  ['Plan a service outage drill','Draw how a small website works. Pick one service that could go down and outline how you’d get the site running again.','Cloud engineer'],
  ['Put together an incident checklist','Imagine someone lost their work laptop. List who to notify, what to document and how you’d confirm the issue was resolved.','Security analyst'],
  ['Make new patient check-in easier','Walk through a fictional appointment from booking to check-in. Find where patients repeat themselves and cut that step.','Patient care coordinator'],
  ['Keep applicants in the loop','Write an interview invite, a delay update and a decision email for one opening. Make the next step clear in each.','Recruiting coordinator'],
  ['Teach one concept in five minutes','Explain a concept using an everyday example. Give students a short exercise that shows whether they understood it.','Teaching assistant']
].map(([title,detail,role])=>({title,detail,role,why:role+' practice'}));

export const projectByRole = new Map(projects.map(project=>[project.role,project]));
