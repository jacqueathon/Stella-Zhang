"""Static, local-only Hydra Intel V2.3 review reader. No analytics or remote assets."""
from datetime import date
from html import escape
from urllib.parse import urlsplit
import re


def _e(value):
    return escape(str(value), quote=True)


def _day(value):
    day = date.fromisoformat(value)
    return f'{day.day} {day:%b %Y}'


def _source(link):
    url = link.get('url')
    try:
        u = urlsplit(url)
        host = u.hostname or ''
        if (u.scheme != 'https' or u.netloc.lower() != host or
                not re.fullmatch(r'(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}', host)
                or re.search(r'[\s\\\x00-\x1f\x7f]', url)):
            return '<small>Source link withheld</small>'
    except (TypeError, ValueError, AttributeError):
        return '<small>Source link withheld</small>'
    label = link.get('label') or host.removeprefix('www.')
    return (f'<a class="source" rel="noreferrer noopener" target="_blank" '
            f'href="{_e(url)}" title="{_e(host)}">{_e(label)} ↗</a>')


def _entry(entry):
    q = entry['type'] == 'quarter'
    tag = entry.get('direction') or ''
    if tag not in ('positive', 'adverse', 'neutral', 'mixed', 'unclear'):
        tag = ''
    links = ' '.join(dict.fromkeys(_source(s) for s in entry.get('links', [])))
    kind = 'Quarter ended' if q else 'Source date'
    badge = f'<b class="tag {tag}">{tag.capitalize()}</b>' if tag and not q else ''
    return f"""<li class="{'quarter' if q else 'event'}">
    <div class="line"><time>{_day(entry['date'])}</time><span>{kind}</span>{badge}</div>
    <p>{_e(entry['text'])}</p><div class="links">{links}</div></li>"""


def _money(number, unit):
    if number is None:
        return '—'
    if unit == 'USD':
        if abs(number) >= 1_000_000:
            return f'${number/1_000_000:,.3f}'.rstrip('0').rstrip('.') + 'm'
        return f'${number:,.0f}'
    return f'{number:,} {_e(unit)}'


def _financial(fin):
    if not fin.get('text') and not fin.get('comparisons'):
        return ''
    intro = f'<p>{_e(fin["text"])}</p>' if fin.get('text') else ''
    names = {'rd': 'R&amp;D', 'net_income': 'Net income', 'revenue': 'Revenue',
             'operating_income': 'Operating income'}
    body = ''
    for c in fin.get('comparisons', []):
        title = names.get(c['metric'], _e(c['metric'].replace('_', ' ').capitalize()))
        pct = c.get('change_pct')
        change = '—' if pct is None else f'{pct:+,.1f}%'
        body += f"""<tr><th scope="row">{title}</th>
        <td>{_money(c['prior'], c['unit'])}<small>{_day(c['prior_end'])}</small></td>
        <td>{_money(c['current'], c['unit'])}<small>{_day(c['current_end'])}</small></td>
        <td>{change}</td></tr>"""
    table = (f'<div class="scroll"><table><thead><tr><th>Measure</th><th>Year earlier</th>'
             f'<th>Latest</th><th>Change</th></tr></thead><tbody>{body}</tbody></table></div>'
             '<small>USD millions are marked “m”. A dash means no comparable figure is shown.</small>') if body else ''
    return f'<section><h2>Financial context</h2>{intro}{table}</section>'


def _article(r, i):
    total = int(r['openings'])
    bars = ''
    for key, n in sorted(r['departments'].items(), key=lambda x: (x[0]=='unknown', -x[1], x[0])):
        if not n or not total:
            continue
        title = 'Unclassified' if key == 'unknown' else key[:1].upper()+key[1:]
        pct = max(0, min(100, n*100/total))
        bars += (f'<li><div>{_e(title)}<b>{n:,}</b></div><div class="track">'
                 f'<i class="{"grey" if key=="unknown" else ""}" style="width:{pct:.3f}%"></i></div></li>')
    timeline = ''.join(_entry(e) for e in sorted(r['timeline'], key=lambda e:e['date'], reverse=True))
    updates = (f'<ol>{timeline}</ol>' if timeline else
               '<p>No dated development or quarter is available for this snapshot. Other reports may exist.</p>')
    discussion = ''.join(f'<h3>{label}</h3><p>{_e(r[k])}</p>' for k,label in (
        ('hypothesis','One possible explanation'), ('alternative','An alternative explanation'),
        ('implication','What someone joining might encounter')) if r.get(k))
    if discussion:
        discussion = f'<section><h2>Possible interpretations</h2>{discussion}</section>'
    question = (f'<section class="question"><div class="label">Interview question</div>'
                f'<p>{_e(r["question"])}</p></section>') if r.get('question') else ''
    notes = ''.join(f'<p>{_e(note)}</p>' for note in r['financial'].get('notes', []))
    status = 'Pilot briefing' if r['pilot'] else 'Employer research'
    return f"""<article id="company-{i}">
    <div class="label">{status} &nbsp; / &nbsp; {_day(r['as_of'])} UTC</div>
    <h1 tabindex="-1">{_e(r['employer'])}</h1>
    <div class="brief"><div class="label">Job description preview</div><p>{_e(r['summary'])}</p>
    <a href="#timeline-{i}">Explore timeline ↓</a></div>
    <div class="report"><div>{_financial(r['financial'])}
    <section id="timeline-{i}"><h2>Company timeline</h2>
    <small>Newest first. Event dates refer to source material. Financial dates mark period ends.</small>
    {updates}</section>{discussion}{question}</div>
    <aside><h2>Recruitment mix</h2><div class="number">{total:,}</div>
    <small>active job {'advert' if total==1 else 'adverts'} · {_day(r['hiring_at'][:10])} UTC</small><ul>{bars}</ul>
    <small>Departments are inferred from titles. Adverts alone cannot establish headcount growth or hiring intent.</small>
    <div class="limits"><div class="label">Evidence limits</div>{notes}
    <p>Records held for review &nbsp;·&nbsp; {int(r['review_count']):,}</p>
    <p>Check the linked sources before publication.</p></div></aside></div>
    <footer>Hydra Intel &nbsp; / &nbsp; V2.3 &nbsp; · &nbsp; Private review draft</footer></article>"""


def render(rows):
    """Return a self-contained HTML document. Keep generated files private."""
    rows = sorted(rows, key=lambda r: not r['pilot'])
    if not rows:
        raise ValueError('No employer records')
    index, articles = [], []
    for i, r in enumerate(rows, 1):
        scopes = ['all']
        if r['pilot']:
            scopes.append('pilot')
        if any(e['type']=='quarter' for e in r['timeline']):
            scopes.append('financial')
        if any(e['type']=='event' for e in r['timeline']):
            scopes.append('events')
        index.append(f'<a href="#company-{i}" data-scope="{" ".join(scopes)}">'
                     f'<span>{i:02}</span><b>{_e(r["employer"])}</b></a>')
        articles.append(_article(r, i))
    return f"""<!doctype html><html lang="en-GB"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';base-uri 'none';form-action 'none'">
<title>Hydra Intel · Company timelines</title><style>{_CSS}</style></head>
<body><header><div class="shell"><strong><i aria-hidden="true">///</i> Hydra <span>Intel</span></strong>
<small>Private review &nbsp; / &nbsp; V2.3</small><button class="js" id="print">Print briefing</button></div></header>
<div class="shell layout"><nav aria-label="Employers">
<div class="label">Employer directory</div>
<div class="js tools">
<input type="search" id="search" placeholder="Find an employer" aria-label="Search employers">
<select id="scope" aria-label="Filter employers"><option value="all">All employers</option>
<option value="pilot">Pilot only</option><option value="financial">With financials</option>
<option value="events">With company events</option></select>
<div class="controls"><button id="prev" aria-label="Previous employer">←</button>
<div class="picker"><span id="picked"></span><select aria-label="Choose employer" id="pick"></select></div>
<output id="count" aria-live="polite"></output><button id="next" aria-label="Next employer">→</button></div></div>
<div class="index">{''.join(index)}</div></nav>
<main><p id="empty" hidden>No matching employers. Clear the search or change the filter.</p>
{''.join(articles)}</main></div><script>{_JS}</script></body></html>"""


_JS = """
const id=x=>document.getElementById(x), all=x=>Array.from(document.querySelectorAll(x));
const links=all('.index a'), pages=all('article'), pick=id('pick'), query=id('search'), scope=id('scope');
let active=-1, visible=[];
function show(i,scroll) {
  if(active>=0){ pages[active].classList.remove('current'); links[active].removeAttribute('aria-current'); }
  active=i;
  if(i>=0){
    pages[i].classList.add('current'); links[i].setAttribute('aria-current','page'); pick.value=i;
    id('picked').textContent=links[i].querySelector('b').textContent;
    id('count').textContent=(visible.indexOf(i)+1)+' of '+visible.length;
    const box=links[i].parentElement, top=links[i].offsetTop;
    if(top<box.scrollTop || top+links[i].offsetHeight>box.scrollTop+box.clientHeight)box.scrollTop=top;
  } else {id('picked').textContent='No matches';id('count').textContent='No matches'}
  id('empty').hidden=i>=0;
  if(scroll)window.scrollTo(0,0);
}
function filter(target=active,scroll=true){
  visible=[]; pick.replaceChildren();
  links.forEach((a,i)=>{
    const name=a.querySelector('b').textContent;
    a.hidden=!(a.dataset.scope.split(' ').includes(scope.value)&&name.toLowerCase().includes(query.value.trim().toLowerCase()));
    if(!a.hidden){visible.push(i);pick.add(new Option(name,i))}
  });
  id('prev').disabled=id('next').disabled=visible.length<2;
  pick.disabled=!visible.length;
  show(visible.includes(target)?target:visible[0]??-1,scroll);
}
function go(i){
  if(i<0||i===undefined)return;
  show(i,true);
  try{history.replaceState(null,'','#company-'+(i+1))}catch{}
}
function turn(delta){go(visible[(visible.indexOf(active)+delta+visible.length)%visible.length])}
function route(){
  const m=/^#(company|timeline)-(\\d+)$/.exec(location.hash);
  if(!m || !pages[+m[2]-1])return;
  const k=+m[2]-1;
  if(!visible.includes(k)){query.value='';scope.value='all';filter(k)}
  show(k,true);
  if(m[1]==='timeline')id('timeline-'+(k+1)).scrollIntoView();
}
links.forEach((a,i)=>a.onclick=e=>{e.preventDefault();go(i)});
query.oninput=()=>filter();scope.onchange=()=>filter();pick.onchange=()=>go(+pick.value);
id('next').onclick=()=>turn(1);id('prev').onclick=()=>turn(-1);id('print').onclick=()=>window.print();
window.addEventListener('hashchange',route);
document.body.classList.add('ready');filter(0,false);route();
"""

_CSS = """
:root{--ink:#102e36;--muted:#516b70;--rule:#d6e2df;--teal:#006550;--wash:#e9f5f0;--serif:Georgia,serif}
*{box-sizing:border-box}body{margin:0;background:#fcfcf9;color:var(--ink);font:16px/1.48 Arial,sans-serif;overflow-wrap:anywhere}
[hidden],.js,.ready article:not(.current),.picker{display:none!important}
.shell{width:min(93%,1260px);margin:auto}header{background:var(--ink);color:white}
header .shell,.controls,.index a,.line,ul li div{display:flex;align-items:center}
header .shell{height:66px;gap:18px}header strong{font-size:21px;letter-spacing:-.7px}
header i,header span{color:#8ee2ca}header i{letter-spacing:1px;margin-right:6px}
header small{margin-left:auto;color:#d9efea}.ready .js{display:block!important}
input,button,select{color:inherit;background:white;border:1px solid #cedbd7;font:inherit;padding:9px;border-radius:6px;min-width:0}
button,select{cursor:pointer}button:disabled{opacity:.5}header button{background:none;border-color:#728e91;font-size:13px}
.layout{display:grid;grid-template-columns:240px minmax(0,1fr);gap:5%;padding:38px 0}
nav{position:sticky;top:18px;align-self:start;min-width:0;font-size:14px}
.label{font-size:11px;letter-spacing:1.45px;text-transform:uppercase;font-weight:bold;color:var(--teal)}
.tools{margin-top:14px}input,#scope{width:100%;margin-bottom:7px}
.controls{justify-content:space-between;gap:6px;margin-bottom:10px}
.controls button{width:40px;height:36px;padding:0;font-size:18px}output{font-size:13px;color:var(--muted)}
.index{position:relative;max-height:calc(100vh - 236px);min-height:95px;overflow:auto}
.index a{gap:11px;border-top:1px solid var(--rule);padding:10px 6px;color:inherit;text-decoration:none}
.index b{font-weight:normal}.index span{font:12px monospace;color:var(--muted)}
.index a:hover,.index [aria-current]{background:var(--wash)}.index [aria-current]{box-shadow:inset 3px 0 var(--teal)}
.index [aria-current] b{font-weight:bold;color:var(--teal)}
a{color:var(--teal);text-underline-offset:.23em}
h1,h2,h3,p,ul,ol{margin:0;padding:0}h1,h2,.number,.question p{font-family:var(--serif);font-weight:normal;line-height:1.1;letter-spacing:-.035em}
h1{font-size:clamp(38px,5vw,58px);margin:11px 0 21px}h2{font-size:27px;margin-bottom:7px}
h3{font-size:15px;margin-top:18px}p{margin:8px 0 14px}
.brief{padding:23px 28px;background:var(--wash);border-left:4px solid var(--teal);border-radius:0 13px 13px 0}
.brief p{font:20px/1.52 var(--serif);margin:10px 0 14px}.brief a{font-size:14px;font-weight:bold;text-decoration:none}
.report{display:grid;grid-template-columns:minmax(0,1fr) minmax(220px,28%);gap:5%;margin-top:30px}
section{margin-bottom:31px;scroll-margin-top:18px}.scroll{overflow:auto}
table{border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:14px;width:100%;margin:12px 0}
td,th{text-align:right;border-bottom:1px solid var(--rule);padding:9px 4px;white-space:nowrap}
th:first-child{text-align:left}td small{font-size:11px}thead{font-size:12px;color:var(--muted)}
ul,ol{list-style:none}small,.limits,footer{display:block;font-size:13px;line-height:1.5;color:var(--muted)}
ol{margin:20px 0 0 6px;border-left:1px solid #afcac2;padding-left:19px}
ol li{position:relative;padding-bottom:24px}ol li:last-child{padding-bottom:0}
ol li:before{content:"";position:absolute;top:5px;left:-25px;width:9px;height:9px;border-radius:50%;background:var(--teal);border:1px solid white}
ol .quarter:before{background:white;border:1px solid var(--teal)}ol p{margin:7px 0}
.line,.links{gap:8px 12px;font-size:13px;flex-wrap:wrap;color:var(--muted)}.links{display:flex}
time{font-weight:bold;color:var(--ink)}.tag{background:#edf0f1;border-radius:4px;padding:2px 6px;font-size:12px}
.positive{background:#dcf2e8;color:#16634a}.adverse{color:#8c3940;background:#fae9e8}.mixed{color:#724d17;background:#f7edd8}
aside{border-left:1px solid var(--rule);padding-left:20px}.number{font-size:46px}
ul{margin:22px 0;font-size:14px}ul li{margin-bottom:15px}ul li div{justify-content:space-between;gap:8px}
.track{height:5px;background:#e2ebe8;margin-top:5px}.track i{height:100%;background:#218671;min-width:1px}.track .grey{background:#94a7ab}
.limits,footer{border-top:1px solid var(--rule);margin-top:22px;padding-top:20px}
.question{background:#edf0f2;padding:20px;border-radius:10px}.question p{font-size:23px;line-height:1.3;margin:8px 0 0}
@media(max-width:1050px){.layout{grid-template-columns:205px minmax(0,1fr);gap:4%}.report{display:block}aside{border:0;padding:0}ul{columns:2;column-gap:24px}ul li{break-inside:avoid}}
@media(max-width:710px){
.shell{width:92%}header .shell{height:54px;gap:6px}header strong{font-size:17px}header small{font-size:11px}
.ready #print,.ready .index,.ready nav>.label,output{display:none!important}.layout{display:block;padding:14px 0 28px}
nav{position:static;margin-bottom:18px}.tools{margin:0}
input,#scope{font-size:14px;width:49%;height:42px;padding:7px}#scope{float:right}
.controls button{height:43px;width:43px}.picker{display:flex!important;position:relative;align-items:center;min-width:0;padding:0 10px;background:white;border:1px solid var(--rule);border-radius:6px;height:43px;flex:1}
.picker span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.picker:after{content:'⌄';margin-left:auto}
.picker select{position:absolute;inset:0;width:100%;height:100%;opacity:0}.picker:focus-within{outline:2px solid var(--teal)}
.brief{padding:17px}.brief p{font-size:18px}.report{margin-top:22px}.question p{font-size:21px}ul{columns:1}}
@media print{header,nav,.brief a{display:none}.layout,.report{display:block}.shell{width:100%}
body{background:white;font-size:10pt}.brief p{font-size:12pt}h1{font-size:27pt}h2{font-size:17pt}article+article{break-before:page}li,table,.brief,.question{break-inside:avoid}
aside{border:0;padding:0}ul{columns:3}.scroll{overflow:visible}}
"""
