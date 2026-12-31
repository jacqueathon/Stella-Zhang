'use strict';
const {appendFileSync} = require('node:fs');

const providers = {
  'boards-api.greenhouse.io': 'greenhouse',
  'api.lever.co': 'lever',
  'api.ashbyhq.com': 'ashby',
  'api.smartrecruiters.com': 'smartrecruiters'
};
const transient = new Set([408, 500, 502, 503, 504]);
const networkErrors = new Set(['EAI_AGAIN','ECONNRESET','ETIMEDOUT','UND_ERR_SOCKET',
  'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT']);
const isNetwork = error => error.name === 'TimeoutError' ||
  networkErrors.has(error.cause?.code || error.code);

function retryDelay(header, now) {
  if (header === null) return 0;
  if (/^\d+$/.test(header)) return Number(header) * 1000;
  const date = Date.parse(header);
  return Number.isFinite(date) ? Math.max(0,date-now) : Infinity;
}

// Only uncredentialled, read-only board GETs. Never repeat a save, a board's
// earlier pages, a validation rejection, or a restricted response.
function createBoardRun({request=global.fetch, now=Date.now,
  pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}) {
  const cooldown = new Map();
  const failures = [];
  let retries = 0;
  function reader() {
    let used = 0;
    return async url => {
      const target = new URL(url);
      if (target.protocol!=='https:' || target.username || target.password || target.port ||
          !Object.hasOwn(providers,target.hostname)) throw Error('Unexpected board host');
      let repeat = false;
      for (;;) {
        const until = cooldown.get(target.hostname);
        if (until > now()) throw Object.assign(Error('Board cooling down'),{cooldown:true});
        try {
          const response = await request(url, {redirect:'error',headers:{Accept:'application/json'},
            signal:AbortSignal.timeout(repeat ? 15000 : 30000)});
          if (response.ok) return await response.json();
          const delay = retryDelay(response.headers.get('retry-after'), now());
          if (delay > 0 && Number.isFinite(delay)) cooldown.set(target.hostname,now()+delay);
          await response.body?.cancel().catch(()=>{});
          throw Object.assign(Error('HTTP '+response.status),{status:response.status, delay});
        } catch (error) {
          if (!transient.has(error.status) && !isNetwork(error)) throw error;
          // Two retries per employer across all pages. Eight additional calls
          // per run, each with at most 10s backoff and a 15s request timeout.
          const delay = Math.max(2000 * 2**used, error.delay ?? 0);
          if (used >= 2 || retries >= 8 || delay > 10000) throw error;
          repeat = true;
          used++;
          retries++;
          await pause(delay);
        }
      }
    };
  }
  function failed(board, stage, error) {
    const id = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(board.id) ? board.id : 'unknown';
    const provider = Object.values(providers).includes(board.provider) ? board.provider : 'other';
    const reason = stage === 'save' ? 'database' : error.cooldown ? 'cooldown' :
      Number.isInteger(error.status) ? 'HTTP '+error.status :
      isNetwork(error) ? 'transport' : 'validation or unexpected response';
    failures.push(provider+' '+id+' ('+reason+')');
  }
  function report(label, checked) {
    const count = failures.length;
    const status = !checked || count >= checked ? 'failure' : count ? 'partial success' : 'success';
    const message = label+' collection '+status+' | '+(checked-count)+'/'+checked+
      ' boards completed | extra GETs '+retries;
    console.log(message);
    // Only enum labels, validated source UUIDs and counts may enter public output.
    if (count) console.warn('::warning::'+failures.slice(0,10).join(', '));
    if (process.env.GITHUB_STEP_SUMMARY) {
      const lines = [message, ...failures.slice(0,10).map(item=>'- '+item)];
      try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n')+'\n\n'); }
      catch { console.warn('Cannot write collector summary'); }
    }
    return count;
  }
  return {reader,failed,report};
}
module.exports = {createBoardRun};
