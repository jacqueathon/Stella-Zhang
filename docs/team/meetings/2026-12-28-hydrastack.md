# HydraStack team meeting | 28 December 2026

**Discord · 11.00 am to 12.30 pm**

**Present** · Jordan, Garry, Mike, Joe, Zal, Brian

## MSBA pilot actions

The team discussed inviting the wider UCI MSBA cohort in **mid-January 2027**. The date is tentative. Confirm proposed responsibilities before inviting students. All checks below are proposed.

| Owner | Action before the pilot | Proposed readiness check |
| --- | --- | --- |
| Zal | Prioritise the remaining job descriptions. Check delayed collections and database timeouts. | Verify that a fresh collection completes and that sample job briefs match the employer postings. |
| Mike and Joe | Update “Upload Resume” and review existing GitHub tools for collecting LinkedIn data. | Test the résumé, questionnaire and LinkedIn export together. Confirm students can continue without LinkedIn data. |
| Mike (proposed) | Check how the combined profile informs event and networking recommendations. | Use two test profiles to verify that relevant changes to skills or career goals affect the suggestions. |
| Joe (proposed) | Prototype the LinkedIn mind map scores and agree whether to include them in the pilot. | Show why one contact ranks above another. If scoring is deferred, verify that the existing map still works. |
| Jordan | Review Networking AI drafts for accuracy, relevance and consent. Keep Qwen4 testing separate. | Test a sample event plan. Verify that only the requesting student can see an approved draft and that cancellation stops delivery. |
| Brian (proposed) | Test profile-based job matching and the transition from a vacancy to interview practice. | Change a career preference, check the matches and open interview practice for the selected job. |
| Garry | Locate the three-page concept paper submitted by last year’s Stella Zhang New Venture Competition winner. | Share the paper or a link with the team, or report how to request a copy. |
| Garry (proposed) | Check navigation, saved jobs and follow-ups using Hissy’s compact layout as a reference. | Save a role, add a follow-up, sign in again and reopen the correct role from My Progress. |
| All members (proposed) | Run a student walkthrough, resolve issues that block testing and agree on the pilot date, invitation list and feedback contact. | Before sending invitations, confirm a new student can sign up, complete a profile, explore jobs, try networking and submit feedback. |

## Meeting record

Figures and progress reflect the 28 December update. The ranking change in item 13 was merged after the meeting.

### 1. HydraStack development update

Zal reported 119 merged pull requests from his development branches between 14 and 28 December. The work covered job collection, employer research, hiring forecasts and AI-generated job briefs with employer timelines.

### 2. Employment data

As at 28 December, HydraStack had 5,417 active job listings across 96 employers. The archive contained 9,125 records. The professional vacancy dataset covered 3,995 roles across 72 employers from February 2024 to December 2026. These datasets overlap.

### 3. Employer and sponsorship research

Atlas collected 2,844 news and filing documents and 1,644 economic and financial indicators. Students can also use 9,603 regional H-1B records from fiscal years 2024 to 2026 to research past sponsorship activity. Past approvals do not guarantee future sponsorship.

### 4. Data collection and automation

HydraStack has 18 GitHub Actions workflows and 20 scheduled Supabase jobs. The proposed follow-up is to investigate delays in historical and professional vacancy collection and monitor database timeouts.

**Action by** · Zal

### 5. AI job descriptions and briefs

Qwen 2.5 extracts job requirements, Gemma 4 drafts the brief and GPT-OSS checks it against the source material. The system had released 1,456 job stories at the latest check. Zal will prioritise the remaining job descriptions.

**Action by** · Zal

### 6. Hiring forecasts

Atlas issued 28 quarterly forecasts for 2027 across seven employers. The proposed next step is to compare the forecasts with actual recruitment activity as each quarter concludes. Forecast accuracy remains unverified.

**Action by** · Zal

### 7. Networking AI ownership

Jordan has ongoing responsibility for model selection, testing and fine-tuning. The 2 January 2027 access expiry was removed. Pull request #189 was merged after all 83 networking tests passed. Member requests still require consent and individual review.

**Action by** · Jordan

### 8. Qwen4 evaluation for networking

Jordan can now test Qwen4 independently against the Qwen 2.5 baseline. The proposed comparison covers the relevance of networking advice, unsupported claims, response times and memory use.

**Action by** · Jordan

### 9. Qwen4 evaluation for Atlas

Zal will wait until the current job descriptions are processed before testing Qwen4. The 24 test cases cover corporate developments, conflicting hiring signals, financial reports, company timelines, cases similar to earlier rejections and personalised recommendations.

**Action by** · Zal

### 10. Student profiles and interview preparation

Brian expanded student profiles and added live job searches based on saved career goals. Students can compare a vacancy with their skills, review relevant examples and practise an interview question. The dashboard now retains search filters when students switch tabs.

### 11. Student dashboard and progress tracking

Garry redesigned the For You, To-do and My Progress views. Students can compare skills across saved roles, link follow-ups to saved items and reopen the exact vacancy. They can also export and restore progress in PDF, Excel or JSON format.

### 12. Career questionnaire and networking tools

Mike linked the career questionnaire to job and event recommendations. He added event itineraries, speaker details and follow-up reminders. Students can map imported LinkedIn connections by company, industry, role, contact type and date.

### 13. Networking AI and priority contacts

Jordan added a mind map that opens by industry and improved checks for vague or irrelevant networking advice. After the meeting, Jordan’s update to Priority contacts added rankings and a breakdown of leads by industry (PR #190).

### 14. LinkedIn data collection

Mike and Joe outlined their networking plans and reported difficulties scraping LinkedIn data. Zal asked them to review existing GitHub repositories for approaches to collecting the data. The current maps use files exported by students.

**Action by** · Mike and Joe

### 15. Upload Resume

Mike and Joe will update “Upload Resume” so that networking recommendations can draw on the student’s résumé, questionnaire responses and LinkedIn connections together.

**Action by** · Mike and Joe

### 16. Proposed scoring for LinkedIn connections

Joe proposed displaying a match score beside each LinkedIn connection in the mind map. This would help students decide whom to approach first for a conversation.

### 17. Hissy interface demonstration

Zal demonstrated the Hissy website. The team agreed that its compact layout was easier to navigate and could guide future design work. Members suggested a toggle for a less playful appearance during investor presentations.

### 18. Proposed MSBA pilot and next review

The team discussed inviting the wider UCI MSBA cohort to test HydraStack in mid-January 2027. The date remains tentative. Proposed review items include testing the student journey, reviewing AI results and preparing the Stella Zhang competition demonstration.

**Action by** · All to note

### 19. Stella Zhang concept paper

Garry will find out how to obtain the three-page concept paper submitted by last year’s Stella Zhang New Venture Competition winner for the team to review.

**Action by** · Garry
