"""Render a private, offline employer evidence review. Never publish the generated file."""
from datetime import date
from html import escape
from urllib.parse import urlsplit
import re


def _e(value):
    return escape(str(value), quote=True)


def _day(value):
    if not value:
        return 'Date unavailable'
    d = date.fromisoformat(str(value)[:10])
    return f'{d.day} {d:%b %Y}'


def _links(items):
    anchors = {}
    for item in items:
        url = item.get('url')
        if not isinstance(url, str) or re.search(r'[\s\\\x00-\x1f\x7f]', url):
            continue
        try:
            parts = urlsplit(url)
            host = parts.hostname or ''
        except ValueError:
            continue
        if (parts.scheme != 'https' or parts.netloc.lower() != host or
                not re.fullmatch(r'(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}', host)):
            continue
        text = host.removeprefix('www.')
        # Only carry the source date from supplied labels. The domain always comes from the URL.
        match = re.search(r'(?:^| · )(\d{4}-\d\d-\d\d)$', str(item.get('label', '')))
        if match:
            text += ' · ' + match.group(1)
        anchors[url] = (f'<a href="{_e(url)}" target="_blank" rel="noopener noreferrer">'
                        f'{_e(text)} ↗</a>')
    return ' '.join(anchors.values()) or '<small>Source unavailable</small>'


def _income(row):
    series = row.get('revenue_series', [])
    if len(series) != 6:
        return ''
    top = max(1, max(int(q['value']) for q in series))
    bars, ledger = [], []
    for q in series:
        value = int(q['value'])
        if value < 0:
            return ''
        end = date.fromisoformat(q['end'])
        display = f'{value/1e6:,.1f}' if value >= 50000 or not value else '&lt;0.1'
        derived = q['method'] == 'derived'
        method = 'Calculated' if derived else 'Reported'
        bars.append(f'''<div class="col"><b>{display}{"*" if derived else ""}</b>
          <i style="height:{100*value/top:.3f}%"></i><span>{end:%b %y}</span></div>''')
        ledger.append(f'''<li><small>{_day(q['start'])} – {_day(q['end'])}</small>
           <strong>US${value:,}</strong> · {method}<div>{_links(q['links'])}</div></li>''')
    key = '<small>* Calculated from reported figures</small>' if any(q['method']=='derived' for q in series) else ''
    return f'''<section class="rev"><h2>Quarterly revenue</h2>
      <small>US$ millions · Quarter ending</small>
      <div class="plot" aria-hidden="true">{''.join(bars)}</div>{key}
      <details><summary>Exact amounts and sources</summary><ul>{''.join(ledger)}</ul></details></section>'''


def _jobs(row):
    count = int(row['openings'])
    items = []
    for dept, n in sorted(row['departments'].items(), key=lambda x:(x[0]=='unknown',-x[1],x[0])):
        if n <= 0:
            continue
        label = 'Unclassified' if dept == 'unknown' else dept[:1].upper()+dept[1:]
        pct = max(0, min(100, n*100/max(count,1)))
        items.append(f'''<div class="dept"><span>{_e(label)}</span><b>{int(n):,}</b>
            <div><i style="width:{pct:.3f}%"></i></div></div>''')
    more = f'<details><summary>All other groups ({len(items)-4})</summary>{"".join(items[4:])}</details>' if len(items)>4 else ''
    return f'''<section class="jobs"><h2>{count:,} active {"advert" if count == 1 else "adverts"}</h2>
      <small>Captured {_day(row.get("hiring_at"))} UTC · Grouped by job title</small>
      {''.join(items[:4])}{more}<p class="fine">Adverts alone cannot confirm hires or headcount changes.</p></section>'''


_KINDS = {'results':'Financial results','interim':'Interim results','annual':'Annual results',
          'recurring':'Recurring revenue','context':'Business context','other':'Company news',
          'reporting':'News coverage','legal':'Legal development','workforce':'Workforce',
          'product':'Product','expansion':'Expansion','funding':'Funding','contract':'Contract'}


def _events(row):
    events = [(u['date'], u['fact'], _KINDS.get(u['kind'], 'Company news'),
               u.get('source_type', ''), [u]) for u in row['updates']]
    for event in row['timeline']:
        if event['type'] == 'event':
            events.append((event['date'], event['text'], 'Company news', '', event['links']))
    seen, items = set(), []
    for when, fact, topic, origin, links in sorted(events, key=lambda x:x[0], reverse=True):
        key = ' '.join(fact.casefold().split())
        if key in seen:
            continue
        seen.add(key)
        label = _e(origin) + ' · ' if origin and origin != topic else ''
        items.append(f'''<li><div class="stamp">{_day(when)}&ensp;·&ensp;{topic}</div>
            <p>{_e(fact)}</p><div class="fine">{label}{_links(links)}</div></li>''')
    body = '<ol>'+''.join(items)+'</ol>' if items else '<p>No dated announcements or reports are included in this snapshot.</p>'
    return f'<section class="news"><h2>Company timeline</h2><small>Ordered by source date</small>{body}</section>'


def _notes(row):
    info = row['financial']
    omit = set()
    if row.get('updates') and any(0 <= (date.fromisoformat(row['as_of']) - date.fromisoformat(u['date'])).days <= 180
                                  for u in row['updates']):
        omit.add('No recent corporate development or comparable quarter cleared the checks for this briefing.')
    messages = {
        'No recent corporate development or comparable quarter cleared the checks for this briefing.':
            'The latest corporate source shown here is over 180 days old. There is no recent comparable quarter.',
        'Financial figures come from the stored backfill. Live investor page updates are pending.':
            'The quarterly data uses previously collected reports. An investor relations refresh is pending.',
    }
    if not (row['updates'] or row['timeline']):
        messages['No recent corporate development or comparable quarter cleared the checks for this briefing.'] = (
            'No recent corporate development or comparable quarter was verified.')
    notes = ''.join(f'<li>{_e(messages.get(n,n))}</li>' for n in info['notes'] if n not in omit)
    records = ''.join(f'''<li><small>Quarter ended {_day(t["date"])}</small>
        <p>{_e(t["text"])}</p>{_links(t['links'])}</li>'''
        for t in row['timeline'] if t['type']=='quarter')
    history = f'<details><summary>Quarterly figures and filings</summary><ul>{records}</ul></details>' if records else ''
    financial = f'<p>{_e(info["text"])}</p>' if info.get('text') else ''
    if not notes and not history and not financial:
        return ''
    return f'''<section><h2>Evidence notes</h2>{financial}{history}<ul class="fine">{notes}</ul></section>'''


def _questions(row):
    if not row['fresh']:
        return ''
    if not row.get('question') and any(
            u['kind'] in ('legal','workforce') for u in row['updates']):
        return ('<section class="ask"><h2>Hiring context</h2>'
                '<p>A recent legal or workforce update needs review alongside the recruitment data. '
                'The connection, if any, to these adverts is unknown.</p></section>')
    topics = []
    if row.get('hypothesis') and row.get('alternative'):
        topics = [('hypothesis','Possible explanation'),('alternative','Another explanation'),
                  ('implication','What the work could involve')]
    topics.append(('question','A question for the team'))
    body = ''.join(f'<h3>{label}</h3><p>{_e(row[k])}</p>' for k,label in topics if row.get(k))
    return f'<section class="ask"><h2>Hiring questions</h2>{body}</section>' if body else ''


def _article(row, idx, selected, preview=None):
    pilot = '<span class="pill">Pilot</span>' if row['pilot'] else ''
    warning = '' if row['fresh'] else '<p class="warn">Historical snapshot · The inputs are out of date or do not align. Hiring hypotheses are withheld.</p>'
    if row['updates'] and not row['timeline'] and all(u['kind']=='context' for u in row['updates']):
        warning += '<p class="warn">The available source describes company activity. It does not establish changes in staffing.</p>'
    return f'''<article id="company-{idx}" {"" if selected else "hidden"}>
      <div class="stamp">Employer brief&ensp;/&ensp;{_day(row["as_of"])} UTC&ensp;{pilot}</div>
      <h1>{_e(row['employer'])}</h1>{warning}
      {preview(row) if preview else ''}
      <div class="grid">{_income(row)}{_jobs(row)}</div>
      <div class="grid story">{_events(row)}<aside>{_questions(row)}{_notes(row)}</aside></div>
      </article>'''


def render(rows, *, preview=None, header=None):
    """Build a standalone review file from private snapshots, without persisting it."""
    rows = sorted(rows, key=lambda r:(not r['pilot'],r['employer'].casefold()))
    if not rows:
        raise ValueError('Missing employer snapshots')
    default = next((i for i,r in enumerate(rows) if r['employer']=='Rocket Lab'),0)
    filters = [('All employers', lambda r:True),('Pilot employers', lambda r:r['pilot']),
               ('Six quarters',lambda r:len(r['revenue_series'])==6),
               ('Financial context',lambda r:r['financial'].get('text') or any(
                   u['kind'] in ('results','annual','interim','recurring') for u in r['updates'])),
               ('New sources',lambda r:r['updates']),
               ('Hiring hypotheses',lambda r:r['fresh'] and r.get('hypothesis') and r.get('alternative')),
               ('Adverts only',lambda r:not r['updates'] and not r['timeline']),
               ('Historical snapshots',lambda r:not r['fresh'])]
    options = ''.join(f'<option value="{i}">{label} ({sum(bool(test(r)) for r in rows)})</option>'
                      for i,(label,test) in enumerate(filters))
    buttons, pages = [], []
    for i,r in enumerate(rows):
        matches = ' '.join(str(j) for j,(_,test) in enumerate(filters) if test(r))
        marker = '<small>Pilot</small>' if r['pilot'] else ''
        buttons.append(f'''<button data-filter="{matches}" aria-controls="company-{i}"
          aria-pressed="{"true" if i==default else "false"}"><span>{_e(r["employer"])}</span>{marker}</button>''')
        pages.append(_article(r,i,i==default,preview))
    return ((header or _START) + f'''<nav aria-label="Employer directory"><label for="search">Find an employer</label>
      <input type="search" id="search" placeholder="Search by name" autocomplete="off">
      <div class="choice"><span id="scopeName" aria-hidden="true">All employers</span>
        <select id="coverage" aria-label="Filter coverage">{options}</select></div>
      <div id="count" role="status">{len(rows)} employers</div><div id="list">{''.join(buttons)}</div></nav>
      <main>{''.join(pages)}<p id="none" hidden>No matches. Change the filter or clear your search.</p>
      <footer>Private review copy · Snapshot dates use UTC. The timeline shows publication dates. Company statements reflect the source’s own account.</footer></main>''' + _END)


_START = """<!doctype html><html lang="en-GB"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><title>Hydra Intel · Private employer briefs</title>
<style>
*{box-sizing:border-box} [hidden]{display:none!important}
:root{--ink:#142f39;--text:#24414b;--sub:#4b646c;--line:#dce5e4;--green:#066d60;--soft:#e0f5ef}
body{margin:0;background:#f2f5f4;color:var(--text);font:15px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}
header{background:var(--ink);color:white;display:flex;align-items:center;justify-content:space-between;padding:17px 4vw;gap:8px}
header b{font-size:21px;letter-spacing:-.6px}header b span{color:#8eead1}
header em,.stamp,label,#count,h3{font:700 11px/1.45 system-ui,sans-serif;letter-spacing:1px;text-transform:uppercase;color:var(--green)}
header em{color:#97e4ce;border:1px solid #519888;padding:4px 10px;border-radius:20px}
.wrap{display:grid;grid-template-columns:260px minmax(0,1fr);max-width:1500px;margin:auto;gap:clamp(16px,3vw,44px);padding:26px 4vw}
nav{position:sticky;top:18px;align-self:start;display:flex;flex-direction:column;gap:9px;max-height:calc(100vh - 45px);padding:14px;background:white;border:1px solid var(--line);border-radius:14px}
#list{overflow:auto}#count{color:var(--sub);padding-top:8px}
input,select,button{width:100%;font:inherit;font-size:14px;color:var(--ink);background:white;padding:10px;border:1px solid var(--line);border-radius:8px}
nav>input,.choice{flex-shrink:0;min-height:44px}
.choice{border-radius:8px;border:1px solid var(--line);position:relative;padding:10px 30px 10px 10px;font-size:14px}
.choice:after{content:"";position:absolute;right:14px;top:16px;border:solid var(--ink);border-width:0 2px 2px 0;transform:rotate(45deg);padding:3px;pointer-events:none}
.choice:focus-within{outline:3px solid #c47500}
.choice select{position:absolute;inset:0;opacity:0;cursor:pointer;height:100%}
button small{white-space:nowrap;flex-shrink:0}
button,select,summary{cursor:pointer}button{border:none;display:flex;align-items:center;justify-content:space-between;text-align:left;gap:6px}
button:hover{background:#f0f8f5}button[aria-pressed=true]{background:var(--ink);color:white;font-weight:700}button[aria-pressed=true] small{color:#aaefd9}
:focus-visible{outline:3px solid #c47500;outline-offset:-3px}
small,.fine,footer{font-size:13px;color:var(--sub)}small{display:block}footer{margin:24px 0}
h1,h2{color:var(--ink);letter-spacing:-.04em;margin:0}
h1{font-size:clamp(32px,3.4vw,53px);line-height:1.1;margin:10px 0 24px}
h2{font-size:20px;letter-spacing:-.025em}h3{margin:20px 0 3px}
.pill{background:#d0eae2;border-radius:20px;padding:4px 9px}
.grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);gap:17px;align-items:start;margin-bottom:17px}
section,.warn{padding:clamp(15px,1.7vw,28px);border-radius:14px;background:white;border:1px solid var(--line);min-width:0}
.warn{background:#fff5da}.ask{background:var(--soft);border-color:#c2e6dc}
aside section+section{margin-top:17px}
p{margin:8px 0 12px}p:last-child{margin-bottom:0}
ul,ol{padding:0;margin:0;list-style:none}li{margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
ol li{position:relative;padding-left:20px}
ol li:before{position:absolute;content:'';background:var(--green);width:8px;height:8px;left:0;top:18px;border-radius:50%}
a,summary{color:#075f62;font-size:13px;font-weight:600;text-underline-offset:3px}
a{display:inline-block;margin-right:6px}details{margin-top:15px}
.dept{display:grid;grid-template-columns:1fr auto;margin-top:10px;font-size:13px}
.dept div{grid-column:1/-1;background:#e8eeee;height:5px;margin-top:4px}
.dept i{display:block;height:100%;background:#597f91}.jobs:only-child{grid-column:1/-1}
.jobs p{margin-top:14px}.plot{display:flex;gap:2%;height:188px;margin:35px 0;align-items:end;border-bottom:1px solid #9cafb1;background:repeating-linear-gradient(0deg,#e7efee 0 1px,transparent 1px 25%)}
.col{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:end;align-items:center;height:100%;position:relative;font-size:clamp(10px,1vw,13px);font-variant-numeric:tabular-nums}
.col b{margin-bottom:4px;white-space:nowrap}.col i{display:block;flex-shrink:0;background:#83bdb1;border-radius:5px 5px 0 0;width:69%}
.col:last-child i{background:var(--green)}.col span{position:absolute;top:calc(100% + 5px);white-space:nowrap}
@media(max-width:1110px){.grid{grid-template-columns:minmax(0,1fr)}.jobs:only-child{grid-column:auto}aside:empty{display:none}}
@media(max-width:750px){.wrap{grid-template-columns:minmax(0,1fr);padding:14px;gap:20px}
nav{position:static;padding:11px;max-height:none}label{position:absolute;clip-path:inset(50%)}#count{padding:0;font-size:10px}#list{max-height:121px}
button{padding:9px}select,input{font-size:16px}h1{margin-bottom:14px}.plot{height:142px}.col b{font-size:clamp(9px,2.4vw,12px)}}
</style></head><body><header><b>Hydra <span>Intel</span>&ensp;2.4</b><em>Private draft</em></header><div class="wrap">"""

_END = """</div><script>
const buttons=[...document.querySelectorAll('nav button')], pages=[...document.querySelectorAll('article')];
const list=document.getElementById('list'), search=document.getElementById('search'), filter=document.getElementById('coverage');
let current=buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true');
function show(index){
  current=index;
  buttons.forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===index));pages[i].hidden=i!==index});
  document.getElementById('none').hidden=index!==-1;
  if(index>=0){
    const b=buttons[index], y=b.getBoundingClientRect().top-list.getBoundingClientRect().top;
    if(y<0 || y+b.offsetHeight>list.clientHeight) list.scrollTop+=y;
  }
}
function apply(){
  document.getElementById('scopeName').textContent=filter.selectedOptions[0].textContent;
  const query=search.value.toLowerCase().trim();
  for(const b of buttons){
    b.hidden=!b.dataset.filter.split(' ').includes(filter.value)||!b.firstElementChild.textContent.toLowerCase().includes(query);
  }
  const n=buttons.filter(b=>!b.hidden).length;
  document.getElementById('count').textContent=n+(n===1?' employer':' employers');
  show(current>=0&&!buttons[current].hidden?current:buttons.findIndex(b=>!b.hidden));
}
buttons.forEach((b,i)=>b.addEventListener('click',()=>{show(i);window.scrollTo(0,0)}));
search.addEventListener('input',apply);filter.addEventListener('change',apply);apply();
</script></body></html>"""


if __name__ == '__main__':
    import argparse
    import json
    from pathlib import Path

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='One private draft per line, as JSON')
    parser.add_argument('output', type=Path, help='New local HTML file outside the repository')
    args = parser.parse_args()
    with args.source.open(encoding='utf-8') as stream:
        records = [json.loads(line) for line in stream if line.strip()]
    if (any(r.get('state') != 'private_draft' for r in records) or
            len({r['employer'] for r in records}) != len(records)):
        raise ValueError('Unexpected or duplicate employer')
    page = render(records)
    with args.output.open('x', encoding='utf-8') as dest:
        dest.write(page)
