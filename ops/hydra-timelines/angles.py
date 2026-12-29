"""Editorial hypotheses pinned to specific dated records and classified adverts.

The full fingerprint is computed in stories.py. Each excerpt key is its first
16 hexadecimal digits. No inference follows from financial movements alone.
"""
ANGLES = {
    'Relativity Space': (
        '7374bdf39b743d01','engineering',
        'Preparing for the contracted launches could involve repeated testing of the Terran R vehicle.',
        'Engineers could also be replacing colleagues on programmes that predate the agreement.',
        'A role tied to launch readiness could involve translating test results into changes on the production line.',
        'Which launch milestone would this role support, and who signs off on test results?'),
    'Discord': (
        'e25b0d847dc8de18','sales',
        'Sales teams may need to show advertisers how to combine promotions in a single campaign.',
        'The vacancies could equally cover existing accounts across other advertising products.',
        'A campaign-facing role could involve designing trials with clients and agreeing how to measure participation.',
        'How much time would I spend on new campaign formats compared with existing accounts?'),
    'FIGS': (
        'd52e4e3c3c8b3752','operations',
        'Store openings can create work in stock allocation and fitting services.',
        'The operations adverts could instead relate to online orders or existing shops.',
        'A retail operations role might involve using fitting data to plan which sizes each store carries.',
        'Does this team plan stock for stores, online orders or both?'),
    'Match Group': (
        'd59bc67a4f777c3d','product',
        'One possibility is that product teams are testing which features bring people back to an app.',
        'The vacancies could also be for other brands. The audience figure relates to Tinder alone.',
        'Someone in this area might compare repeat usage with changes in paid subscriptions.',
        'Which app and which customer behaviour would this role focus on?'),
    'ZipRecruiter': (
        '1e2b783f0752eaae','product',
        'Product teams may be testing ways to help new customers use more of the service.',
        'The roles could also focus on the job seeker experience, independently of employer spending.',
        'The work could involve tracing where a first-time customer encounters difficulty posting an advert.',
        'Which side of the marketplace would I work on, and how does the team measure repeat use?'),
    'The Trade Desk': (
        '3b47d1ff0bc96040','engineering',
        'The measurement launch could require engineers to test how advertising data passes between systems.',
        'Engineering vacancies might also support other parts of the advertising platform.',
        'Work on measurement could involve reconciling differences between campaign reports.',
        'Would I work on measurement, ad delivery or another part of the platform?'),
    'CX2': (
        '87d9395a835088f2','engineering',
        'Supporting additional drone protocols could increase the range of tests needed before a software release.',
        'Other engineering work could focus on the hardware already in service.',
        'A testing role could involve reproducing field conditions and analysing which signals the system detects.',
        'How does the team divide testing between the laboratory and the field?'),
    'Trace3': (
        'f8ef5789cb335e35','sales',
        'A new recovery service could require account teams to explain which incidents it covers.',
        'The roles could also involve renewing contracts for existing services.',
        'A client-facing role could bring sales staff into recovery planning discussions with technical teams.',
        'What part of a customer recovery plan would this role help develop?'),
    'Tevora': (
        'fadcf20dd609888b','IT and security',
        'Mapping evidence across standards may require security specialists to check which controls overlap.',
        'Security vacancies could also support consulting work outside the product.',
        'Someone working on audits might help clients reuse evidence across several standards.',
        'How much of the work involves client audits compared with product development?'),
    'AEG Worldwide': (
        '372551c0991a6bcb','sales',
        'Sales teams may be coordinating sponsorship packages across multiple properties.',
        'The openings may also serve individual venues or events.',
        'A portfolio role could involve comparing audience reach and sponsor commitments across venues.',
        'Would my accounts cover a single venue or several properties?'),
    'Mach Industries': (
        '6779d1a551bae964','engineering',
        'A manufacturing collaboration could require engineers to adapt designs to shared production processes.',
        'The roles could also support independent development work.',
        'A production role might involve agreeing quality checks with a partner organisation.',
        'Would I be responsible for design, production testing or supplier coordination?'),
    'CIM Group': (
        'd26586e6f7f44cdd','finance',
        'A fund acquisition could create work in asset reporting and cash flow modelling.',
        'Finance roles may also cover other funds or internal accounts.',
        'Work on a property portfolio could involve comparing rental receipts with the original investment assumptions.',
        'Would this role cover an individual asset, a fund or corporate finance?'),
    'Reformation': (
        '55c554f9605648d4','operations',
        'Operations teams may be adjusting inventory plans as sales change.',
        'Revenue can change with pricing and product mix even when the number of orders is steady.',
        'Someone working in inventory planning could compare sales by size and channel with available stock.',
        'How does the team distinguish changes in unit demand from changes in selling prices?'),
    'Aprio': (
        'a6417f2ca2fff165','finance',
        'Combining advisory practices may create work in aligning reporting procedures.',
        'The roles may support existing client engagements that predate the acquisition.',
        'A role involving integration could include reconciling client records or reporting conventions.',
        'Which client group would I work with, and how much integration work remains?'),
}
