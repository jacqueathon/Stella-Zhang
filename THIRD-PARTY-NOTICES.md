# Source acknowledgements

PDF report import uses Mozilla [PDF.js](https://github.com/mozilla/pdf.js) under the Apache License 2.0. The build copies the reader, worker and license from the pinned pdfjs-dist package into `dist/pdfjs/`.

On-demand job search uses the public [Greenhouse Job Board API](https://boards-api.greenhouse.io/) for the employers listed in `research/boards.py`. The bundled search model contains term weights learned from public postings. Results identify each employer and link to its original posting. Employers retain rights to their content.

Zal Career Command / ATLAS.ai original source supplied by Shaun, revision 17bc653487399fba62bc2c40c06eee24d9af1e28. Private original source archives are excluded from this repository.

Brian Uong's BDashh public repository https://github.com/Brian-Uong/bdashh-Personal-Dashboard supplied the curated job/recruiter snapshot, last checked in that dataset 28 October 2026. Retrieved for this build 10 November 2026 Pacific. No private records, credentials or backend storage were accessed. No repository-wide licence was identified in the repository metadata; this handover does not grant a new licence to Brian's software. Hydra's interface is newly authored. Third-party source URLs and employers remain attributed in the data.

Google Fonts serves DM Sans and Manrope with system-font fallbacks. No legacy vendor files are included in this standalone demo.

Company marks use Google’s favicon service for explicitly mapped employer domains, with no-referrer image requests. They identify employers without implying endorsement. Joint UCI / Habitat OC retains neutral initials. Unavailable images fall back to initials.
