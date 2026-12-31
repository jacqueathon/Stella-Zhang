"""Build a portable, self-contained review page from the isolated ATS preview."""
import datetime
import html
import json
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

def render(data):
    esc = html.escape
    date = datetime.datetime.fromisoformat(data['observed'].replace('Z','+00:00')).astimezone(ZoneInfo('America/Los_Angeles'))
    jobs = sorted(data['jobs'], key=lambda j: (j['title'].casefold(),j['employer']))
    links = set()
    rows = []
    for job in jobs:
        url = job['url']
        parsed = urlsplit(url)
        if (parsed.scheme!='https' or parsed.netloc not in {'jobs.lever.co','jobs.ashbyhq.com','job-boards.greenhouse.io'}
                or parsed.username or parsed.password or not parsed.path.endswith('/'+job['id']) or url in links):
            raise ValueError('Unexpected posting link')
        links.add(url)
        rows.append('<li data-area="{}"><div><a href="{}" target="_blank" rel="noopener noreferrer">{}</a>'
                    '<span>{}</span></div><p>{}</p></li>'.format(*(esc(x) for x in
                    (job['county'],url,job['title'],job['employer'],job['location']))))
    companies = sorted({j['employer'] for j in jobs})
    options = ''.join('<option>'+esc(c)+'</option>' for c in companies)
    count = len(rows)
    gap = f'<p class="gap">{data["failed"]} boards unavailable. This list is incomplete.</p>' if data['failed'] else ''
    return f"""<!doctype html><html lang="en-GB"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>HydraStack | Southern California jobs</title>
<style>
*{{box-sizing:border-box}}body{{margin:0;background:#f3f6fa;color:#132e44;font:16px/1.5 system-ui,sans-serif}}
main{{margin:auto;max-width:1040px;padding:32px 22px}}header{{border-top:5px solid #17689b;padding:22px 0 13px}}
h1{{font-size:clamp(26px,4vw,40px);line-height:1.17;letter-spacing:-.03em;margin:16px 0 10px}}
b{{font-size:17px;color:#154961}}small{{color:#466279;display:block}}p{{margin:5px 0}}.gap{{color:#923813}}
section{{display:flex;flex-wrap:wrap;gap:12px;margin:12px 0 18px}}label{{font-size:14px;font-weight:600;flex:1 1 170px}}
label:first-child{{flex:2 1 240px}}input,select,button{{font:inherit;color:inherit;border:1px solid #acbdcb;border-radius:7px;padding:11px;background:white}}
input,select{{width:100%;margin-top:5px;font-weight:400}}button{{align-self:flex-end;cursor:pointer;font-size:14px}}
ul{{padding:0;list-style:none;background:white;border-radius:10px;border:1px solid #d5e1ea}}
li{{display:flex;justify-content:space-between;gap:14px;align-items:center;padding:17px 20px;border-bottom:1px solid #dee6ee}}
li:last-child{{border:none}}li[hidden]{{display:none}}li p{{color:#485d70;max-width:38%;font-size:14px;text-align:right}}
a{{font-weight:650;color:#095a8a;text-decoration:underline;text-decoration-color:#b6d4e4;text-underline-offset:3px}}
a:hover{{text-decoration-color:currentColor}}span{{display:block;margin-top:4px;font-size:14px}}
@media(max-width:620px){{li{{display:block;padding:14px}}li p{{text-align:left;max-width:100%}}}}
</style><main><header><b>HydraStack</b><small>Board snapshot · {date:%d %B %Y} · Pacific time</small>
<h1>Orange County &amp; Los Angeles jobs</h1>
<p>{count:,} posting links from {len(companies)} employers. Open a title to check availability and eligibility on the employer’s board.</p>
<small>Some roles list several locations or share a title. Listings may close after collection.</small>{gap}</header>
<section><label>Search<input type="search" placeholder="Title, company or city" id="q"></label>
<label>Employer<select id="company"><option value="">All employers</option>{options}</select></label>
<label>County<select id="area"><option value="">Both counties</option><option>Orange County</option><option>Los Angeles County</option></select></label>
<button type="button" id="reset">Reset</button></section>
<strong role="status" id="total">{count:,} results</strong><ul>{''.join(rows)}</ul>
<script>
const find=id=>document.getElementById(id);
const q=find('q'), company=find('company'), area=find('area');
const listings=Array.from(document.querySelectorAll('li'), row=>({{row, company:row.querySelector('span').textContent,
text:[...row.querySelectorAll('a,span,p')].map(x=>x.textContent).join(' ').toLowerCase()}}));
function update(){{
 const terms=q.value.toLowerCase().trim().split(/\\s+/);
 let count=0;
 for(const job of listings){{
   job.row.hidden=!!((area.value && job.row.dataset.area!==area.value)||(company.value && job.company!==company.value)||!terms.every(t=>job.text.includes(t)));
   if(!job.row.hidden)count++;
 }}
 find('total').textContent=count===0?'No results. Try another search or reset the filters.':count.toLocaleString()+(count===1?' result':' results');
}}
for(const el of [q,company,area]) el.addEventListener('input',update);
find('reset').onclick=()=>{{q.value=company.value=area.value='';update();q.focus()}};
</script></main></html>"""

if __name__=='__main__':
    result=json.loads(Path('regional-preview.json').read_text(encoding='utf-8'))
    Path('HydraStack-Regional-Jobs.html').write_text(render(result),encoding='utf-8')
