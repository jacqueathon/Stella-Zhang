"""Private pilot previews above the complete V2.4 evidence dossier."""
import argparse
from datetime import date
import json
from pathlib import Path

from reader24 import _START, _day, _e, _links, render as render_dossiers


_STYLE = """
.preview{padding:0;margin-bottom:17px;border-top:4px solid var(--green)}
.preview .lead{display:flex;align-items:center;justify-content:space-between;
  flex-wrap:wrap;gap:4px 14px;padding:14px 20px 0}
.preview .roles{margin:4px 20px 0;font-size:14px}
.preview .cols{display:grid;grid-template-columns:1.1fr 1fr;gap:16px;padding:14px 20px 18px}
.preview .cols>*{min-width:0}
.preview li{margin:0;padding:0;border:0}
.preview li+li{border-top:1px solid var(--line);padding-top:10px;margin-top:10px}
.preview li p{margin:4px 0}
.preview .prompt{background:var(--soft);padding:14px 16px;border-radius:10px}
.preview h3{margin:0 0 4px}
.preview p+h3{margin-top:14px}
.preview .prompt p{margin:4px 0 8px}
.preview .prompt p:last-child{margin:0}
.preview details{padding-top:10px;border-top:1px solid #b5ded4}
.preview summary{min-height:23px}
.preview summary+h3{margin-top:10px}
.preview h2{letter-spacing:-.025em}
.editor-note{margin:-8px 0 20px;padding:0 4px}
@media(max-width:1000px){
  .preview .cols{grid-template-columns:minmax(0,1fr);padding:12px 15px 15px}
  .preview .lead{padding:13px 15px 0}.preview .roles{margin:6px 15px 0}
}
"""


def _text(value):
    return value.strip() if isinstance(value, str) else ''


def _facts(review, as_of):
    """Only use the editor's selection. Keep its ordering and require a dated source."""
    selected, seen = [], set()
    for item in review.get('facts') or []:
        if not isinstance(item, dict):
            continue
        fact = _text(item.get('fact'))
        key = ' '.join(fact.casefold().split())
        try:
            day = date.fromisoformat(_text(item.get('date')))
        except ValueError:
            continue
        link = _links([item])
        if not fact or key in seen or day > as_of or not link.startswith('<a '):
            continue
        seen.add(key)
        selected.append(f'<li><time class="stamp" datetime="{day.isoformat()}">{_day(day)}</time>'
                        f'<p>{_e(fact)}</p>{link}</li>')
        if len(selected) == 2:
            break
    return ''.join(selected)


def _roles(row):
    total = int(row['openings'])
    groups = sorted(((name if name != 'unknown' else 'unclassified', int(n))
                     for name, n in row['departments'].items() if n > 0),
                    key=lambda group: (-group[1], group[0]))
    line = [f'<strong>{total:,} active {"advert" if total == 1 else "adverts"}</strong>']
    line.extend(f'{n:,} {_e(name)}' for name, n in groups[:2])
    return (f'<p class="roles">{" · ".join(line)}'
            f'<small>By job title · {_day(row.get("hiring_at"))} UTC</small></p>')


def _prepare(row):
    """Prevent stale pilot interpretations from surviving in the full dossier or filters."""
    if not row.get('pilot'):
        return row
    review = row.get('pilot_review')
    ready = row.get('fresh') is True and isinstance(review, dict) and review.get('current') is True
    facts = _facts(review, date.fromisoformat(row['as_of'])) if ready else ''
    result = dict(row, _preview_facts=facts)
    if not facts or not (_text(row.get('hypothesis')) and _text(row.get('alternative'))):
        result.update(hypothesis=None, alternative=None, implication=None)
    result['question'] = _text(review.get('question')) if facts else None
    return result


def _preview(row):
    if not row['pilot']:
        return ''
    if not row['_preview_facts']:
        return '<p class="warn">The private job preview is awaiting a current, sourced review.</p>'

    review = row['pilot_review']
    prompts = []
    if _text(review.get('context')):
        prompts.append(('What to keep in mind', review['context']))
    if row['question']:
        prompts.append(('Ask the team', row['question']))
    body = ''.join(f'<h3>{heading}</h3><p>{_e(text)}</p>' for heading, text in prompts)
    if row.get('hypothesis') and row.get('alternative'):
        body += ('<details><summary>Two possible reasons for hiring</summary>'
                 f'<h3>Possible explanation</h3><p>{_e(row["hypothesis"])}</p>'
                 f'<h3>Another explanation</h3><p>{_e(row["alternative"])}</p></details>')
    if not body:
        body = '<p>The reason for these adverts is unknown.</p>'
    internal = _text(review.get('review'))
    note = (f'<details class="editor-note"><summary>Internal review only</summary>'
            f'<p class="fine">{_e(internal)}</p></details>') if internal else ''
    return f'''<section class="preview" aria-label="Private job description preview">
      <div class="lead"><h2>Company at a glance</h2><span class="stamp">Private job preview</span></div>
      {_roles(row)}
      <div class="cols"><ul aria-label="Dated company facts">{row['_preview_facts']}</ul>
        <div class="prompt">{body}</div></div>
      </section>{note}'''


def render(rows):
    """Render to a string only. The caller is responsible for keeping the output private."""
    header = _START.replace('&ensp;2.4</b>', '&ensp;2.5</b>').replace('</style>', _STYLE + '</style>')
    return render_dossiers((_prepare(row) for row in rows), preview=_preview, header=header)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='One private draft per line, as JSON')
    parser.add_argument('output', type=Path, help='New private HTML file outside the repository')
    args = parser.parse_args()
    with args.source.open(encoding='utf-8') as stream:
        records = [json.loads(line) for line in stream if line.strip()]
    if (any(r.get('state') != 'private_draft' for r in records) or
            len({r['employer'] for r in records}) != len(records)):
        raise ValueError('Unexpected or duplicate employer')
    html = render(records)
    with args.output.open('x', encoding='utf-8') as dest:
        dest.write(html)
