# Shaun Version 24 - Personalise alumni searches and group job actions

Branch shaun/atlas-alumni based on a7c3515. See PR for checkpoint SHA.

Explore jobs groups the networking button under View job. The optional university field is available on the current basic matching schema. Choose a school manually or select one suggested from local plain text. No existing account is assigned a default. An override in the modal lasts for that search session. Only employer and selected school are used for alumni queries. Results are public leads, not verified alumni.

The nullable customer_workspaces.university migration is applied with authenticated column grants and existing owner RLS. The new website invokes atlas-people-v2, deployed alongside the current atlas-people function for cached clients. Both use the same quota RPC. V2 imports the updated handler from atlas-people. Deploy V2 by its own name, keeping the handler's Auth user verification and the same gateway setting as v1. Retain the prior production function until the old client is retired. Reverting the website is sufficient for rollback.

39 focused tests passed. Local browser checks used simulated accounts, search responses and provider requests. Checked 320, 375 and 1200 px layouts, résumé selection and save payload, no-school gating, override and draft. No real search or user profile change during these checks. After merge verify an authenticated search and resulting balance.
