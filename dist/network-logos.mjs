import {companyLogo} from './company-logos.mjs';

// Exact employer names from Explore Jobs and reviewed directory sources.
// Never send free text, profile URLs or event hosts to the logo service.
const employerDomains = new Map([
  ['AEG Worldwide', 'aegworldwide.com'],
  ['ALO', 'aloyoga.com'],
  ['Alteryx', 'alteryx.com'],
  ['Amyris', 'amyris.com'],
  ['AXS', 'axs.com'],
  ['Ayco', 'ayco.com'],
  ['CalMatters', 'calmatters.org'],
  ['Canvas Worldwide', 'canvasworldwide.com'],
  ['CesiumAstro', 'cesiumastro.com'],
  ['CIM Group', 'cimgroup.com'],
  ['Considine & Considine', 'cccpa.com'],
  ['Contact Government Services', 'cgsfederal.com'],
  ['Cotality', 'cotality.com'],
  ['Crunchyroll', 'crunchyroll.com'],
  ['Divergent Technologies', 'divergent3d.com'],
  ['DoorDash', 'doordash.com'],
  ['e.l.f. Beauty', 'elfbeauty.com'],
  ['EP Wealth Advisors', 'epwealth.com'],
  ['Fanatics Collectibles', 'fanatics.com'],
  ['Faraday Future', 'ff.com'],
  ['Fashion Nova', 'fashionnova.com'],
  ['Figma', 'figma.com'],
  ['Google', 'google.com'],
  ['Grant Thornton', 'grantthornton.com'],
  ['Hadrian', 'hadrian.co'],
  ['ITT Inc.', 'itt.com'],
  ['Johns Hopkins Bloomberg School of Public Health', 'publichealth.jhu.edu'],
  ['K2 Space', 'k2space.com'],
  ['Kaiser Permanente', 'healthy.kaiserpermanente.org'],
  ['KFF Health News', 'kffhealthnews.org'],
  ['LA28', 'la28.org'],
  ['Life-Assist', 'life-assist.com'],
  ['Masimo', 'masimo.com'],
  ['Match Group', 'mtch.com'],
  ['Mattel', 'corporate.mattel.com'],
  ['Mehlman Consulting', 'mehlmanconsulting.com'],
  ['MemorialCare', 'memorialcare.org'],
  ['Mercer Advisors', 'merceradvisors.com'],
  ['Metropolis', 'metropolis.io'],
  ['MobilityWare', 'mobilityware.com'],
  ['Modern Woodmen of America', 'modernwoodmen.org'],
  ['Movers+Shakers', 'moversshakers.co'],
  ['NBCUniversal', 'nbcuniversal.com'],
  ['New York University', 'nyu.edu'],
  ['Omnicom Media', 'omnicommedia.com'],
  ['Reddit', 'reddit.com'],
  ['Relativity Space', 'relativityspace.com'],
  ['Restaurant365', 'restaurant365.com'],
  ['Rocket Lab', 'rocketlabcorp.com'],
  ['SAP', 'sap.com'],
  ['Skyline Investors', 'skylineinv.com'],
  ['Social Media Examiner', 'socialmediaexaminer.com'],
  ['Southern California Permanente Medical Group', 'permanente.org'],
  ['SpaceX', 'spacex.com'],
  ['Stanford University', 'stanford.edu'],
  ['The Trade Desk', 'thetradedesk.com'],
  ['The Wonderful Company', 'wonderful.com'],
  ['Tradeoffs', 'tradeoffs.org'],
  ['True Anomaly', 'trueanomaly.space'],
  ['Tubi', 'tubitv.com'],
  ['UC Irvine Paul Merage School of Business', 'merage.uci.edu'],
  ['UC Irvine School of Medicine', 'medschool.uci.edu'],
  ['University of California', 'universityofcalifornia.edu'],
  ['University of California, Irvine', 'uci.edu'],
  ['WEBTOON Entertainment', 'careers.webtoon.com'],
  ['Western Digital', 'westerndigital.com'],
  ['Your Local Epidemiologist', 'yourlocalepidemiologist.substack.com']
]);

// These domains returned generic globe images with successful HTTP responses.
// Keep local assets and their fallback initials independent of user input.
const localMarks=new Map([
  ['Hyundai Capital America',['hyundai-capital','HC']],
  ['Metropolitan Water District of Southern California',['metropolitan-water','MW']],
  ['National Academy for State Health Policy',['nashp','NA']],
  ['Rockwell Automation',['rockwell-automation','RA']],
  ['US Army',['us-army','UA']]
]);
export function networkLogo(company){
  const mark=localMarks.get(company);
  if(!mark)return companyLogo(company,employerDomains.get(company));
  const [file,initials]=mark;
  const wide=file==='hyundai-capital';
  return '<span class="company-logo company-mark'+(wide?' nd-wordmark':'')+'" aria-hidden="true">'+
    '<span class="company-initials">'+initials+'</span>'+
    '<img class="company-mark-image" src="/discovery-logos/'+file+'.png" alt="" width="'+(wide?76:36)+'" height="36" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>';
}
