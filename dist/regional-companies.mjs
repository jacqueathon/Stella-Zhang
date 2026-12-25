// Editorial selection of established employers and large business units with
// OC / LA evidence. No ranking by ad volume or inferred headcount.
const researchNames = [
  'AbbVie / Allergan Aesthetics', 'Capital Group', 'Disney / Disneyland Resort',
  'Edwards Lifesciences', 'Experian', 'Hyundai Motor America', 'ITT Cannon',
  'Ingram Micro', 'PIMCO', 'Pacific Life', 'Rivian', 'Taco Bell'
];

// Archived distinct job IDs observed per Pacific day in December 2026.
// Counts include multi-location ads with a local city. Missing days stay missing.
const observations = {
  'AEG Worldwide': {"17":47,"18":45,"19":45,"20":45,"21":45,"22":46,"23":46,"24":46},
  'DoorDash': {"19":100,"20":100,"21":100,"22":102,"23":104,"24":104},
  'Fanatics Collectibles': {"17":20,"18":21,"19":21,"20":20,"21":20,"22":19,"23":19,"24":17},
  'Match Group': {"18":17,"19":17,"20":17,"21":18,"22":18,"23":16,"24":16},
  'Naughty Dog': {"17":1,"18":1,"19":1,"20":1,"21":1,"22":1,"23":1,"24":1},
  'PlayStation Global': {"18":16,"19":16,"20":16,"21":17,"22":17,"23":17,"24":17},
  'Red Bull': {"19":34,"20":34,"21":34,"22":34,"23":35,"24":36},
  'Reddit': {"19":12,"20":12,"21":12,"22":12,"23":12,"24":12},
  'Rocket Lab': {"18":280,"19":280,"20":280,"21":299,"22":295,"23":294,"24":290},
  'Roku': {"17":7,"18":7,"19":7,"20":7,"21":8,"22":8,"23":8,"24":8},
  'SpaceX': {"17":839,"18":842,"19":842,"20":842,"21":848,"22":855,"23":854,"24":853},
  'TCL North America': {"18":6,"19":6,"20":6,"21":6,"22":6,"23":5,"24":5},
  'The Trade Desk': {"17":24,"18":25,"19":25,"20":25,"21":25,"22":27,"23":27,"24":27},
  'Twitch': {"19":7,"20":7,"21":7,"22":7,"23":7,"24":7},
  'Veeva Systems': {"17":3,"18":3,"19":3,"20":3,"21":3,"22":3,"23":3,"24":3},
  'ZipRecruiter': {"17":20,"18":20,"19":20,"20":20,"21":20,"22":19,"23":19,"24":19}
};
export const regionalEvidence = [];
const employers = {};
for (const [name, days] of Object.entries(observations)) {
  const evidence = [];
  for (const [day,count] of Object.entries(days)) {
    const observed = '2026-12-' + day;
    const id = 'OC-LA-' + name.toLowerCase().replace(/[^a-z0-9]+/g,'-') + '-' + observed;
    evidence.push(id);
    regionalEvidence.push({
      id, observed, published: null, url: '', count,
      fact: name + ' · ' + count + (count===1?' distinct listing':' distinct listings') + ' observed with an Orange County or Los Angeles area location.',
      limitation: 'HydraStack regional job snapshots, Pacific time. Listings can cover several locations or appear on several days. Counts do not measure new hires.'
    });
  }
  employers[name] = {evidence, localSnapshot:true, asOf:'2026-12-24'};
}

export function regionalAtlas(atlas, query='') {
  const companies = {};
  const filter = query.trim().toLowerCase();
  for (const name of [...researchNames,...Object.keys(employers)].sort((a,b)=>a.localeCompare(b))) {
    if (!name.toLowerCase().includes(filter)) continue;
    const record = atlas.companies?.[name] || employers[name];
    if (record) companies[name] = record;
  }
  return {...atlas, companies, evidence:[...(atlas.evidence||[]),...regionalEvidence]};
}
