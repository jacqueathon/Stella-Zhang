"""Generate one rollback-only fixture for a Supabase test project."""
from pathlib import Path
import subprocess
import sys

root = Path(__file__).parent
base = subprocess.check_output([sys.executable,str(root/'test.py')],text=True)
print(base[:base.rindex("select 'passed' queue_test;")])
sql = (root/'device.sql').read_text()
print(sql.replace('z12_private','qtest').replace('public.z12_device','public.z12_test_device').replace('z12_runner','qtest_runner'))
test = (root/'test_device.sql').read_text().split('begin;',1)[1]
print(test.replace('z12_test_private','qtest'))
