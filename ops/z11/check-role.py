"""Pipe the SQL printed by test.py into this script. Output is rollback-only SQL."""
from pathlib import Path
import sys
root=Path(__file__).parent
fixture=sys.stdin.read()
assert fixture.startswith('begin;') and fixture.rstrip().endswith('rollback;')
print(fixture[:fixture.rindex('rollback;')])
for file in ['role-beta.sql','test-role.sql']:
    sql=(root/file).read_text()
    for source in ('public.jobs','career_feed.listings','career_feed.job_versions'):
        sql=sql.replace(source,'z11_fixture.'+source.split('.')[1])
    print(sql.replace('z11_private','z11_test_private').replace('public.z11_','public.z11_test_'))
print("select 'role beta passed' as result; rollback;")
