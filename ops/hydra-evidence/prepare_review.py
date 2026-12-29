"""Prepare an operator transaction from reviewed sources and private pilot notes.

Input must be independently checked. This command cannot approve a headline.
Use a current private export of the inbox to identify each discovery token.
"""
import json
from datetime import datetime, timezone
from pathlib import Path
import re
import sys

from prepare_import import BANNED, prepare


def _literal(data):
    value = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    if '$data$' in value or '$review$' in value:
        raise ValueError('Reserved delimiter')
    return '$data$' + value + '$data$::jsonb'


def build(package, today):
    sources, links, notes, seen = [], [], package['notes'], set()
    for item in package['records']:
        record = dict(item)
        tokens = record.pop('tokens')
        if not isinstance(tokens, list) or not tokens:
            raise ValueError('No discovery source supplied')
        for token in tokens:
            key = record['employer'], token
            if key in seen or not re.fullmatch('[0-9a-f]{32}', token):
                raise ValueError('Repeated or invalid employer lead')
            links.append(dict(employer=key[0], token=token, url=record['url']))
            seen.add(key)
        sources.append(record)
    prior = package.get('expected_checks', {})
    if not isinstance(prior,dict) or any(not isinstance(v,str) for v in prior.values()):
        raise ValueError('Expected a map of known prior review timestamps')
    if not notes or len(set(r['employer'] for r in notes)) != len(notes):
        raise ValueError('Invalid pilot set')
    for row in notes:
        if (set(row) != {'employer','urls','context','review','question'}
                or not isinstance(row['urls'], list)
                or not 1 <= len(row['urls']) <= 2 or len(set(row['urls'])) != len(row['urls'])
                or any(not s.startswith('https://') for s in row['urls'])
                or not row['question'].endswith('?')
                or any(BANNED.search(row[k]) or not row[k].isprintable()
                       for k in ('context','review','question'))):
            raise ValueError('Unusable review')
    # Capture the URL mappings first. Inserting evidence removes direct URL
    # matches from the upstream inbox. Never update that inbox or its feeds.
    return f"""begin;
set local lock_timeout='750ms';
do $review$
declare
  links constant jsonb := {_literal(links)};
  n int;
begin
  insert into hydra_intel.lead_links_v25(company_id,token,revision,source_url)
  select i.company_id,i.token,i.revision,d->>'url'
  from jsonb_array_elements(links) d
  join hydra_intel.inbox_v25 i on i.employer=d->>'employer' and i.token=d->>'token'
  where i.review_lane not in ('conflict','date_check');
  get diagnostics n = row_count;
  if n<>jsonb_array_length(links) then raise exception 'Lead set changed or withheld'; end if;
end $review$;
{prepare(sources,today) if sources else ''}
do $review$
declare
  notes constant jsonb := {_literal(notes)};
  prior constant jsonb := {_literal(prior)};
  n int;
begin
  if exists (select from hydra_intel.lead_links_v25 l
    left join hydra_intel.evidence_v24 e on e.company_id=l.company_id and e.url=l.source_url
    where e.company_id is null) then raise exception 'Evidence mismatch'; end if;
  insert into hydra_intel.pilot_review_v25(company_id,employer,revision,urls,context,question,review)
  select b.company_id,b.employer,b.revision,array(select jsonb_array_elements_text(d->'urls')),
    d->>'context',d->>'question',d->>'review'
  from jsonb_array_elements(notes) d join hydra_intel.review_input_v25 b
    on b.employer=d->>'employer' and b.draft->'pilot'='true' and b.draft->'fresh'='true'
  on conflict (company_id) do update set revision=excluded.revision, urls=excluded.urls,
    context=excluded.context, question=excluded.question, review=excluded.review, checked_at=now()
  where hydra_intel.pilot_review_v25.employer=excluded.employer
    and hydra_intel.pilot_review_v25.checked_at=(prior->>excluded.employer)::timestamptz;
  get diagnostics n = row_count;
  if n<>jsonb_array_length(notes) or n<>(select count(*) from hydra_intel.briefs_v25
      where draft->'pilot_review'->'current'='true')
    or n<>(select count(*) from hydra_intel.briefs_v24 where draft->'pilot'='true')
    then raise exception 'Pilot roster or citation mismatch'; end if;
end $review$;
commit;"""


if __name__ == '__main__':
    print(build(json.loads(Path(sys.argv[1]).read_text('utf8')), datetime.now(timezone.utc).date()))
