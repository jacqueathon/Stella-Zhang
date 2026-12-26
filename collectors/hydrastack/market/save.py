"""Separate credentialled step. Only the append RPC is used."""
import json
import os
import sys
from urllib.request import Request, build_opener, HTTPRedirectHandler


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def save(source):
    host = os.environ['SUPABASE_URL'].rstrip('/')
    key = os.environ['SUPABASE_SECRET_KEY']
    if host != 'https://ifjnbaphheuhunpvyqvk.supabase.co' or not key:
        raise ValueError('Unexpected destination or missing credential')
    with open('observations.json') as f:
        rows = json.load(f)
    headers = {'Content-Type':'application/json','apikey':key}
    if key.startswith('eyJ'):
        headers['Authorization'] = 'Bearer '+key
    req = Request(host+'/rest/v1/rpc/hs_market_append_v1',
                  data=json.dumps(dict(source_name=source,batch=rows)).encode(),headers=headers)
    with build_opener(NoRedirect).open(req,timeout=60) as res:
        n = json.load(res)
    if type(n) is not int or not 0 <= n <= len(rows):
        raise ValueError('Unexpected import count')
    print(source, 'new revisions', n, 'unchanged', len(rows)-n)


if __name__ == '__main__':
    try:
        save(sys.argv[1])
    except Exception:
        sys.exit('Market import unconfirmed. Check RPC access, capacity and configuration.')
