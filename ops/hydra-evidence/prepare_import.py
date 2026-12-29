"""Prepare an operator-reviewed JSON array as a single SQL statement.

Never ingest the discovery queue directly. Verify each original, date, issuer
and scope. Store both files privately. This script makes no connections.
"""
from datetime import date, datetime, timezone
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

COLUMNS = {'employer', 'website', 'date', 'kind', 'source_type', 'url', 'fact'}
BANNED = re.compile(r'\b(?:apply now|guaranteed|you should|risk score|likely bonus|avoid joining)\b', re.I)


def prepare(rows, today):
    if not isinstance(rows, list) or not 1 <= len(rows) <= 300:
        raise ValueError('Expected 1 to 300 reviewed sources')
    seen = set()
    for r in rows:
        if (not isinstance(r, dict) or set(r) != COLUMNS
                or not all(isinstance(s, str) and s.strip() and s.isprintable() for s in r.values())):
            raise ValueError('Unexpected fields or characters')
        for field in ('website', 'url'):
            u = urlsplit(r[field])
            if (u.scheme != 'https' or u.netloc != u.hostname
                    or not re.fullmatch(r'(?:[a-z0-9-]+[.])+[a-z]{2,}', u.hostname or '')
                    or re.search(r'[\\<>\s]', r[field])):
                raise ValueError('Invalid source link')
        day = date.fromisoformat(r['date'])
        if (not 0 <= (today-day).days <= 730 or r['date'] != day.isoformat()
                or not 20 <= len(r['fact']) <= 450 or BANNED.search(r['fact'])):
            raise ValueError('Review date or wording')
        if r['url'] in seen:
            raise ValueError('Duplicate source in import')
        seen.add(r['url'])
    data = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
    if '$batch$' in data or '$op$' in data:
        raise ValueError('Unexpected delimiter')
    return """do $op$
declare
  reviewed constant jsonb := $batch$DATA_HERE$batch$::jsonb;
  inserted integer;
begin
  perform set_config('lock_timeout','750ms',true);
  if (select sum(pg_database_size(datname)) from pg_database) >= 380*1024*1024 then
    raise exception 'Storage guard';
  end if;
  insert into hydra_intel.evidence_v24
    (company_id, employer, website, published, kind, source_type, url, fact)
  select c.id,c.name,c.website,(j->>'date')::date,j->>'kind',j->>'source_type',j->>'url',j->>'fact'
  from jsonb_array_elements(reviewed) j
  join public.companies c on c.name=j->>'employer' and c.website=j->>'website'
  where (j->>'date')::date between (now() at time zone 'UTC')::date-730 and (now() at time zone 'UTC')::date
    and (select count(*) from public.companies p where p.name=c.name and p.website=c.website)=1;
  get diagnostics inserted = row_count;
  if inserted <> jsonb_array_length(reviewed) then
    raise exception 'Company name, website or date mismatch';
  end if;
end $op$;""".replace('DATA_HERE', data)


if __name__ == '__main__':
    print(prepare(json.loads(Path(sys.argv[1]).read_text('utf-8')), datetime.now(timezone.utc).date()))
