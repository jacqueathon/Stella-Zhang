"""Render the private Hydra Intel V2.1 pilot. No calls out and no public assets."""
from datetime import date
from html import escape
import re
from urllib.parse import urlsplit

_DIRECTION = {
    "positive": "Positive", "adverse": "Adverse", "mixed": "Mixed",
    "neutral": "Neutral", "unclear": "Unclear",
}


def _e(value):
    return escape(str(value), quote=True)


def _day(value):
    d = date.fromisoformat(value)
    return f"{d.day} {d:%b %Y}"


def _source(url):
    try:
        parsed = urlsplit(url)
        host = parsed.hostname or ""
        if (parsed.scheme != "https" or parsed.netloc.lower() != host
                or not re.fullmatch(r"(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}", host)
                or re.search(r"[\s\\\x00-\x1f\x7f]", url)):
            return "Source link withheld"
    except (TypeError, AttributeError, ValueError):
        return "Source link withheld"
    return (f'<a class="source" href="{_e(url)}" rel="noopener noreferrer" '
            f'target="_blank">{_e(host.removeprefix("www."))} ↗</a>')


def _event(event):
    key = event.get("direction", "unclear")
    if key not in _DIRECTION:
        key = "unclear"
    return f"""<li class="event">
      <div class="eventline"><time>{_day(event['date'])}</time>
      <span class="tag {key}">{_DIRECTION[key]}</span>
      <span>{_e(event['topic'].replace('_', ' ').capitalize())}</span></div>
      <p>{_e(event['text'])}</p>{_source(event['url'])}</li>"""


def _chart(row):
    pairs = sorted(row["departments"].items(), key=lambda x: (x[0] == "unknown", -x[1], x[0]))
    total = int(row["openings"])
    if not total:
        return "<p>No active adverts in this snapshot.</p>"
    series = []
    for k, v in pairs:
        if not v:
            continue
        label = "Unclassified" if k == "unknown" else k[:1].upper() + k[1:]
        width = min(100, max(0, 100 * v / total))
        series.append(f"""<li><div><span>{_e(label)}</span><b>{v:,}</b></div>
          <div class="track" aria-hidden="true"><i class="{'grey' if k == 'unknown' else ''}"
          style="width:{width:.3f}%"></i></div></li>""")
    return '<ul class="chart">' + "".join(series) + "</ul>"


def _report(row, i, count):
    name, total, stamp = _e(row["employer"]), row["openings"], _day(row["as_of"])
    events = "".join(_event(e) for e in sorted(row["events"], key=lambda x: x["date"], reverse=True))
    updates = (f'<ol>{events}</ol>' if events else
               '<p class="empty">No dated corporate development cleared the evidence checks. '
               'This does not establish an absence of news.</p>')
    if row.get("workforce_review"):
        updates += ('<p class="note"><strong>For editorial review only</strong><br>'
                    'Check a possible workforce development against an independent source before publication. '
                    'The headline was withheld from this briefing. ' + _source(row["workforce_review"]) + '</p>')
    discussion = "".join(f'<div class="point"><h4>{label}</h4><p>{_e(row[key])}</p></div>'
                         for key, label in (("hypothesis", "A possible explanation"),
                                            ("alternative", "Another possibility"),
                                            ("implication", "What someone joining might encounter"))
                         if row.get(key))
    if not discussion:
        discussion = '<p class="empty">The available records do not establish a reason for hiring.</p>'
    financial = (f'Latest stored financial period ended {_day(row["financial_period"])}.'
                 if row.get("financial_period") else 'No quarterly financial record is included.')
    if row.get("sec_status") in ("deferred", "blocked", "error", "pending"):
        financial += " The latest SEC check was incomplete."
    return f"""<article id="company-{i}" aria-labelledby="title-{i}">
      <header class="reporttop">
        <div class="eyebrow">Employer {i:02} <span>/</span> {count:02} &nbsp; · &nbsp; {_e(stamp)} UTC</div>
        <h1 id="title-{i}" tabindex="-1">{name}</h1>
      </header>
      <section class="brief">
        <h2><span class="spark" aria-hidden="true">✳</span> Job description preview</h2>
        <p>{_e(row['summary'])}</p>
        <a href="#detail-{i}">Explore company intelligence <span aria-hidden="true">↓</span></a>
      </section>
      <div class="reportgrid" id="detail-{i}">
        <div class="analysis">
          <section>
            <h3>Company developments</h3>
            <p class="note">Labels describe individual events. Only dated records with sources are shown.</p>
            {updates}
          </section>
          <section class="interpret">
            <h3>Possible interpretations</h3>
            <p class="note">These are hypotheses. The employer’s reasons for recruiting may differ.</p>
            {discussion}
          </section>
        </div>
        <aside>
          <h3>Recruitment snapshot</h3>
          <div class="number">{total:,}</div><div class="unit">active job {'advert' if total == 1 else 'adverts'}</div>
          {_chart(row)}
          <p class="note">Departments are inferred from titles. Advert counts do not measure hiring or headcount growth.</p>
          <div class="coverage"><h4>Evidence limits</h4><p>{financial}</p>
          <p>Records held for review &nbsp;·&nbsp; {int(row['review_count']):,}</p></div>
        </aside>
      </div>
      <section class="question"><h2>One question for the interview</h2><p>{_e(row['question'])}</p></section>
      <footer>Hydra Intel &nbsp; / &nbsp; V2.1 &nbsp; · &nbsp; Private review draft
        <span><a href="#company-{1 + i % count}">{'Next employer' if i < count else 'First employer'} →</a></span>
      </footer>
    </article>"""


def render(rows: list[dict]) -> str:
    """Return a UTF-8 HTML document. Never publish the generated review file."""
    if not rows:
        raise ValueError("No pilot employers")
    n = len(rows)
    links = "".join(f'<a href="#company-{i}"><span>{i:02}</span>{_e(row["employer"])}</a>'
                    for i, row in enumerate(rows, 1))
    options = "".join(f'<option value="{i}">{i:02} · {_e(row["employer"])}</option>'
                      for i, row in enumerate(rows, 1))
    reports = "".join(_report(row, i, n) for i, row in enumerate(rows, 1))
    return f"""<!doctype html><html lang="en-GB"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="robots" content="noindex,nofollow">
    <meta name="referrer" content="no-referrer">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <title>Hydra Intel | Employer briefings · V2.1</title><style>{_CSS}</style></head><body>
    <div class="mast"><div class="shell mastin"><div class="brand"><b aria-hidden="true"><i></i><i></i><i></i></b>
      Hydra <em>Intel</em></div><div class="draft">Private review draft <span>· V2.1</span></div>
      <button id="print" type="button">Print all</button></div></div>
    <div class="shell layout">
    <nav aria-label="Pilot employers">
      <div class="eyebrow">Pilot &nbsp; / &nbsp; {n} employers</div>
      <div class="index">{links}</div>
      <p class="note">Based on stored HydraStack records. Check the linked sources before publication.</p>
      <div class="mobile"><button aria-label="Previous employer" id="prev">←</button>
      <div class="picker"><span id="picked" aria-hidden="true"></span><select id="pick" aria-label="Choose employer">{options}</select></div>
      <button aria-label="Next employer" id="next">→</button></div>
    </nav><main>{reports}</main></div>
    <script>{_JS}</script></body></html>"""


_JS = """
const all = s => Array.from(document.querySelectorAll(s));
const reports = all('article'), links = all('.index a'), pick = document.getElementById('pick');
function show(focus) {
  const m = /^#(company|detail)-(\\d+)$/.exec(location.hash);
  const idx = m && reports[Number(m[2])-1] ? Number(m[2])-1 : 0;
  reports.forEach((r,i) => r.classList.toggle('current',i === idx));
  links.forEach((a,i) => i === idx ? a.setAttribute('aria-current','page') : a.removeAttribute('aria-current'));
  pick.value = idx+1;
  document.getElementById('picked').textContent = pick.options[idx].text;
  if (m && m[1]==='detail') reports[idx].querySelector('.reportgrid').scrollIntoView();
  else if (focus || m) {
    window.scrollTo(0,0);
    reports[idx].querySelector('h1').focus({preventScroll:true});
  }
}
pick.onchange = () => location.hash = 'company-' + pick.value;
function turn(dir) {location.hash = 'company-' + (1+(Number(pick.value)-1+dir+reports.length)%reports.length);}
document.getElementById('prev').onclick = () => turn(-1);
document.getElementById('next').onclick = () => turn(1);
document.getElementById('print').onclick = () => window.print();
window.addEventListener('hashchange', () => show(true));
document.body.classList.add('ready');
show(false);
"""

_CSS = """
:root{--ink:#102e36;--muted:#506971;--line:#d6e0df;--teal:#006859;--wash:#e9f5f1;--serif:Georgia,'Times New Roman',serif}
*{box-sizing:border-box}body{margin:0;font:16px/1.55 system-ui,sans-serif;background:#fcfcf9;color:var(--ink);overflow-wrap:anywhere}
a{color:var(--teal);text-underline-offset:.22em}a:hover{text-decoration-thickness:2px}
h1,h2,h3,h4,p,ol,ul{margin:0;padding:0}ol,ul{list-style:none}
button,select{cursor:pointer;font:inherit;color:inherit;background:white;border:1px solid var(--line);padding:8px 12px;border-radius:6px}
:focus-visible{outline:3px solid #ce7820;outline-offset:3px}h1:focus{outline:none}
.shell{max-width:1296px;margin:auto;padding:0 4%}.mast{background:#0d3039;color:white}
.mastin,.brand,.draft,.eventline,.chart li div,footer{display:flex;align-items:center}.mastin{height:72px;gap:24px}
.brand{font-size:22px;font-weight:660;letter-spacing:-.6px}.brand em{font-style:normal;color:#8ee0c6;margin-left:.23em}
.brand b{display:flex;align-items:end;gap:3px;height:23px;margin-right:11px;transform:skew(-12deg)}
.brand i{display:block;height:100%;width:5px;background:#89dfc5}.brand i:first-child{height:56%}.brand i:last-child{height:78%}
.draft{margin-left:auto;color:#e1f0ed;font-size:13px;gap:7px}.draft span{color:#afc3c5}
#print{display:none;color:white;background:transparent;border-color:#68838a;font-size:13px}.ready #print{display:block}
.layout{display:grid;grid-template-columns:minmax(185px,22%) minmax(0,1fr);gap:6%;padding-top:42px;padding-bottom:60px}
nav{position:sticky;top:24px;align-self:start;max-height:calc(100vh - 48px);overflow:auto;padding:4px}
.eyebrow,h2{font:700 11px/1.55 system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--teal)}
.eyebrow span{color:#8ba39c}.index{margin:22px 0;border-top:1px solid var(--line)}
.index a{display:flex;gap:12px;text-decoration:none;color:inherit;font-size:14px;padding:11px 7px;border-bottom:1px solid var(--line)}
.index span{font:12px/1.8 monospace;color:var(--muted)}.index a:hover,.index a[aria-current]{background:var(--wash);color:var(--teal)}
.index a[aria-current]{font-weight:680;box-shadow:inset 3px 0 var(--teal)}
.mobile{display:none}.ready article:not(.current){display:none}.reporttop{padding-top:4px}
h1,h3,.number,.question p{font-family:var(--serif);font-weight:400;letter-spacing:-.035em;line-height:1.1}
h1{margin:10px 0 24px;font-size:clamp(38px,4.8vw,65px)}
.brief{background:var(--wash);border-left:4px solid var(--teal);padding:22px 28px;border-radius:0 10px 10px 0}
.spark{font-size:18px;vertical-align:middle;margin-right:3px}
.brief p{font:clamp(19px,1.5vw,22px)/1.55 var(--serif);margin:10px 0 17px;white-space:pre-line}
.brief a,footer a{font-size:14px;font-weight:600;text-decoration:none}.brief a:hover,footer a:hover{text-decoration:underline}
.reportgrid{display:grid;grid-template-columns:minmax(0,1fr) minmax(210px,32%);gap:6%;margin:38px 0;scroll-margin-top:20px}
h3{font-size:28px;margin-bottom:10px}.note,.eventline,.source,.coverage,footer{font-size:13px;color:var(--muted)}
.event,.point{padding:18px 0;border-bottom:1px solid var(--line)}.event p,.point p{margin:7px 0 4px}.eventline{gap:8px 12px;flex-wrap:wrap}
.tag{padding:2px 8px;border-radius:5px;font-weight:600;font-size:12px;background:#e7edef}.positive{background:#dbf1e8;color:#1e5a47}
.adverse{color:#823f32;background:#fae7e0}.mixed{background:#f8edd7;color:#74510b}.source{color:var(--teal)}
.interpret{margin-top:32px}.empty{margin-top:16px;padding:16px;background:#f2f3ef;font-size:15px}
aside{padding-left:22px;border-left:1px solid var(--line);align-self:start}aside h3{font-size:23px}
.number{font-size:47px;margin-top:20px}.unit{color:var(--muted);font-size:14px}
.chart{margin:23px 0}.chart li div,footer{justify-content:space-between}.chart li{margin-bottom:12px;font-size:13px}
.chart b{font-variant-numeric:tabular-nums}.track{background:#e6eceb;margin-top:5px;height:5px}
.track i{display:block;background:#297f71;height:100%}.track .grey{background:#96a6a4}
.coverage{border-top:1px solid var(--line);margin-top:24px;padding-top:18px}.coverage p{margin-top:7px}h4{color:var(--ink);font-size:15px}
.question{padding:24px;border:1px solid #b7ceca;border-radius:8px}.question p{margin-top:10px;font-size:25px;line-height:1.3}
footer{gap:14px;flex-wrap:wrap;margin:26px 0 45px}
@media(max-width:900px){.layout{gap:4%}.reportgrid{grid-template-columns:1fr;gap:24px}aside{padding:0;border:0}.chart{columns:2;column-gap:30px}.chart li{break-inside:avoid}}
@media(max-width:700px){
.layout{display:block;padding-top:0}.mastin{gap:8px;height:58px}.brand{font-size:18px}.draft{font-size:11px}
.draft span,.ready #print,.ready .index,.ready nav>.eyebrow,.ready nav>.note{display:none}
nav{position:static;padding:14px 0;max-height:none}.ready nav{position:sticky;top:0;background:#fcfcf9;z-index:1;border-bottom:1px solid var(--line);margin-bottom:18px}
.ready .mobile{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;gap:6px}.picker{position:relative;min-width:0;display:flex;align-items:center;border:1px solid var(--line);border-radius:6px;background:white;padding:0 10px;font-size:14px}
.picker:focus-within{outline:2px solid var(--teal)}.picker span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.picker:after{content:"⌄";margin-left:auto}
.mobile select{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:16px}
.brief,.question{padding:18px}.brief p{font-size:18px}.reportgrid,article{scroll-margin-top:90px}.reportgrid{margin:26px 0}
.chart{columns:1}.question p{font-size:22px}footer{font-size:12px}
}
@media print{
@page{margin:14mm}body{background:white;font-size:10pt;line-height:1.32}
.mast,nav,.brief a,footer span{display:none!important}.layout{display:block;padding:0}article,.ready article:not(.current){display:block}
article+article{break-before:page}.brief,.event,.point,.coverage,.question{break-inside:avoid}
h1{font-size:27pt;margin:5pt 0 10pt}.brief,.question{padding:8pt}.brief p,.question p{font-size:12pt;margin:4pt 0}
.reportgrid{grid-template-columns:minmax(0,1fr) 30%;margin:14pt 0;gap:4%}aside{padding-left:12pt}
h3,aside h3{font-size:15pt}h4{font-size:10pt}.number{font-size:22pt;margin-top:4pt}
.event,.point{padding:6pt 0}.note,.eventline,.source,.tag,.unit,.chart li,.coverage,footer{font-size:8pt}
.chart{columns:1;margin:8pt 0}.chart li{margin-bottom:3pt}.track{display:none!important}footer,.interpret{margin:10pt 0}
}
"""
