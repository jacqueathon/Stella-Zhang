"""Loopback pilot. Local OS access to the protected run directory is required."""
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
import json,uuid,secrets,os,sys,time,threading,webbrowser
from pathlib import Path
from http.cookies import SimpleCookie
from urllib.parse import urlsplit
import psycopg
from psycopg.types.json import Jsonb
root=Path(__file__).resolve().parents[2]/'dist/operations/networking'
home=Path(os.environ['NET42_HOME']).resolve()
base='http://127.0.0.1:8642'
uid=(home/'admin').read_text().strip()
dsn=dict(host='127.0.0.1',port=56442,dbname='preview',user='pilot',password=(home/'pw').read_text().strip())
lock=threading.Lock()
sessions={}
def launch():
    code=secrets.token_urlsafe(32)
    with lock:
        (home/'ticket').write_text(code)
    webbrowser.open(base+'/enter/'+code)
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def reply(self,status,body=b'',kind='text/plain',cookie=None):
        self.send_response(status)
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'")
        if cookie:
            self.send_header('Set-Cookie','n42='+cookie+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200')
            self.send_header('Location','/operations/networking/')
        self.send_header('Content-Type',kind+'; charset=utf-8')
        self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
    def valid(self):
        if self.headers.get('Host')!='127.0.0.1:8642':return False
        jar=SimpleCookie(self.headers.get('Cookie',''))
        return 'n42' in jar and sessions.get(jar['n42'].value,0)>time.time()
    def do_GET(self):
        if self.path.startswith('/enter/') and self.headers.get('Host')=='127.0.0.1:8642':
            with lock:
                ticket=home/'ticket'
                if ticket.exists() and time.time()-ticket.stat().st_mtime<90 and secrets.compare_digest(ticket.read_text(),self.path[7:]):
                    ticket.unlink()
                    sid=secrets.token_urlsafe(32);sessions[sid]=time.time()+43200
                    return self.reply(303,cookie=sid)
        if not self.valid():return self.reply(403,b'Launch the private preview from your local pilot folder.')
        page=self.path.removeprefix('/operations/networking/') or 'index.html'
        if page not in ['index.html','centre.css','centre.mjs']:return self.reply(404)
        data=(root/page).read_bytes().replace(b'<script src="../../account/supabase.js"></script>',b'')
        self.reply(200,data,{'html':'text/html','css':'text/css','mjs':'text/javascript'}[page.split('.')[-1]])
    def do_POST(self):
        if self.path!='/rpc' or not self.valid() or self.headers.get('Origin')!=base or self.headers.get('Content-Type')!='application/json':return self.reply(403)
        try:
            n=int(self.headers.get('Content-Length',0))
            if not 0<n<=2048:return self.reply(400)
            req=json.loads(self.rfile.read(n))
            with psycopg.connect(**dsn) as db:
                db.execute("set local role authenticated")
                db.execute("set local statement_timeout='6s'")
                db.execute("select set_config('request.jwt.claim.sub',%s,true)",(uid,))
                result=db.execute('select public.net42_review(%s)',(Jsonb(req),)).fetchone()[0]
            self.reply(200,json.dumps(result).encode(),'application/json')
        except psycopg.errors.InsufficientPrivilege:self.reply(403)
        except psycopg.OperationalError:self.reply(503)
        except (ValueError,psycopg.Error):self.reply(409)
if __name__=='__main__':
    try:server=ThreadingHTTPServer(('127.0.0.1',8642),Handler)
    except OSError:
        if '--open' in sys.argv:
            # Request a new browser link from the existing process via private file.
            (home/'open').touch()
        else:raise
    else:
        def watch():
            while True:
                time.sleep(1)
                if (home/'open').exists():
                    (home/'open').unlink();launch()
        threading.Thread(target=watch,daemon=True).start()
        if '--open' in sys.argv:launch()
        server.serve_forever()
