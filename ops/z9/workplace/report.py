"""Render a private single-file research view. Does not contact a server."""
from html import escape
import json
import sys
from urllib.parse import urlsplit

PAGE="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'">
<title>HydraStack · Workplace research</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f2f5f8;font:16px/1.5 system-ui;color:#142a42}
main,header>div{width:min(1040px,93%);margin:auto}header{background:#11243b;color:white;padding:32px 0 26px}
b,small{font-size:12px;font-weight:700;letter-spacing:.06em}header b{color:#81dcca}h1{font-size:clamp(26px,5vw,40px);letter-spacing:-.04em;margin:8px 0}
p{max-width:83ch;margin:8px 0}header p{color:#d5e4f0}nav{display:flex;gap:10px;flex-wrap:wrap;margin:22px 0 12px}
input,select{padding:12px;background:white;border-radius:8px;border:1px solid #bfcdd8;color:inherit;font:inherit;max-width:100%}input{flex:1;min-width:195px}
details{background:white;border:1px solid #dce3ea;border-radius:12px;margin:10px 0;overflow:hidden}
summary{cursor:pointer;padding:18px;font-weight:700}summary span{float:right;font-weight:500;color:#4e6477;font-size:14px}
article{padding:18px;border-top:1px solid #dce3ea}small{color:#216e67}aside{padding:12px 16px;border-left:3px solid #16877d;background:#edf8f6;margin:12px 0}
a{color:#205ca2}footer,#count{font-size:14px;color:#506478;margin:12px 0 20px}footer{padding:18px 0}
.hold{background:#fafafa;color:#505c6b}.hold small{color:#93530d}[hidden]{display:none}
@media(max-width:650px){summary span{display:block;float:none;margin-left:16px}select{flex:1}article{padding:15px}}
@media print{nav{display:none}header{background:white;color:black}header p,header b{color:#333}article{break-inside:avoid}}
</style>
<header><div><b>HYDRASTACK &nbsp; / &nbsp; Z2.0ai V9.4 &nbsp; / &nbsp; PRIVATE RESEARCH</b>
<h1>What to ask before you accept</h1>
<p>Use these accounts to ask about the team you might join. Roles, locations and managers vary. Anonymous claims are unverified and cannot explain why a position is open.</p>
<p>SUMMARYTEXT</p></div></header>
<main><nav><input id="find" aria-label="Search companies or notes" placeholder="Search employers or notes">
<select id="scope" aria-label="Evidence type"><option value="">All sources</option><option value="ask">Interview prompts</option><option value="hold">Withheld from guidance</option><option value="empty">No source found</option></select>
<select id="topic" aria-label="Topic"><option value="">All topics</option>OPTIONS</select></nav>
<div id="count" aria-live="polite"></div>
BODYTEXT
<footer>Each entry is a short paraphrase or an exclusion reason. A directory sample uses one visible review on a changing page. Indexed extracts may omit context or replies. Dates refer to the sampled review, where available. Multiple links may cover the same experience. No prevalence or company score is inferred. Research snapshot only. No live feed.</footer></main>
<script>
const $=id=>document.getElementById(id);
function filter(){
 let companies=0,shown=0,q=$('find').value.trim().toLowerCase();
 for(const d of document.querySelectorAll('details')){
 let n=0;
 for(const a of d.querySelectorAll('article')){
 a.hidden=!!(($('scope').value&&a.className!=$('scope').value)||($('topic').value&&a.dataset.topic!=$('topic').value)||!(d.dataset.name+' '+a.textContent).toLowerCase().includes(q));
 if(!a.hidden){n++;if(a.className!='empty')shown++}
 }
 d.hidden=!n;if(n)companies++;
 if(q)d.open=!!n;
 }
 $('count').textContent=companies+(companies===1?' employer · ':' employers · ')+shown+(shown===1?' matching record':' matching records');
}
document.querySelectorAll('input,select').forEach(x=>x.oninput=filter);filter()
</script></html>"""


def render(names,rows):
    cards=[]
    for name in sorted(names,key=str.casefold):
        items=sorted([r for r in rows if r['employer']==name],
                     key=lambda r:(bool(r['question']),r['published'] or ''),reverse=True)
        n=sum(bool(x['question']) for x in items)
        cards.append(f'<details data-name="{escape(name)}"><summary>{escape(name)}<span>{n} prompt{"s" if n!=1 else ""} · {len(items)} source{"s" if len(items)!=1 else ""} in total</span></summary>')
        if not items:
            cards.append('<article class="empty">No suitable public source found. Workplace conditions are unknown.</article>')
        for x in items:
            if urlsplit(x['url']).scheme!='https':
                raise ValueError('Invalid source')
            kind='ask' if x['question'] else 'hold'
            stamp=x['published'] or 'Date unconfirmed'
            topic=escape(x['topic'])
            cards.append(f'<article class="{kind}" data-topic="{topic}"><small>{topic.upper()} · {escape(stamp)} · {escape(x["access"])} · {escape(x["batch"])}</small><p>{escape(x["summary"])}</p>')
            if kind=='ask':
                cards.append('<aside><b>ASK THE TEAM</b><br>'+escape(x['question'])+'</aside>')
            else:
                cards.append('<p>Withheld from workplace guidance.</p>')
            cards.append(f'<a href="{escape(x["url"])}" target="_blank" rel="noopener noreferrer">View {escape(x["site"].title())} source ↗</a></article>')
        cards.append('</details>')
    opts=''.join(f'<option value="{escape(t)}">{escape(t.title())}</option>' for t in sorted({x['topic'] for x in rows}))
    msg=f"{len(names)} employers · {len(rows)} sources · {len(set(x['employer'] for x in rows if x['question']))} employers with interview prompts · Checked through {max(x['observed'] for x in rows)}"
    return PAGE.replace('OPTIONS',opts).replace('SUMMARYTEXT',escape(msg)).replace('BODYTEXT',''.join(cards))


if __name__=='__main__':
    packet=json.load(sys.stdin)
    sys.stdout.buffer.write(render(packet['names'],packet['rows']).encode())
