"""Private, append-only, local archive. No database write path."""
import hashlib
import json
import sqlite3
import zlib
from pathlib import Path

TABLES = {
    "jobs": ("public.jobs", "id", ("description",)),
    "versions": ("career_feed.job_versions", "revision", ("raw_description","description")),
    "bodies": ("hs_vault.bodies", "fingerprint", ("body",)),
    "observations": ("collector_history.observations", "id", ()),
}
# Keep revision metadata and evidence. Mutable job lease fields are not archive data.
EXCLUDE = {"versions": ["lease","retry_after","attempts"]}
def digest(data):
    return hashlib.sha256(data).hexdigest()

def enc(v):
    return json.dumps(v, sort_keys=True, separators=(",",":"), ensure_ascii=False).encode()

def start(db):
    db.executescript("""
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS bodies(h TEXT PRIMARY KEY, z BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS states(h TEXT PRIMARY KEY, z BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS snapshots(n INTEGER PRIMARY KEY, stamp TEXT UNIQUE, count INTEGER, checksum TEXT);
    CREATE TABLE IF NOT EXISTS changes(src TEXT, k TEXT, n INTEGER REFERENCES snapshots,
      h TEXT REFERENCES states, PRIMARY KEY(src,k,n));
    CREATE TEMP TABLE IF NOT EXISTS current_keys(src TEXT,k TEXT,PRIMARY KEY(src,k));
    """)
def get(db,table,h):
    row=db.execute("select z from "+table+" where h=?",(h,)).fetchone()
    if not row:
        raise ValueError("missing archive block")
    b=zlib.decompress(row[0])
    if digest(b)!=h:
        raise ValueError("checksum mismatch")
    return b

def put(db,table,b):
    h=digest(b)
    db.execute("insert or ignore into "+table+" values(?,?)",(h,zlib.compress(b,9)))
    if get(db,table,h)!=b:
        raise ValueError("collision")
    return h

def restore(db,n):
    if not db.execute("select 1 from snapshots where n=?",(n,)).fetchone():
        raise ValueError("unknown snapshot")
    for src,k,h in db.execute("""
        select src,k,h from changes c where n=(select max(x.n) from changes x
        where x.src=c.src and x.k=c.k and x.n<=?) and h is not null order by src,k""",(n,)):
        fields,refs=json.loads(get(db,"states",h))
        for name,ref in refs.items():
            fields[name]=get(db,"bodies",ref).decode()
        yield src,k,fields

def verify(db,n):
    rows=[(s,k,digest(enc(v))) for s,k,v in restore(db,n)]
    expected=db.execute("select count,checksum from snapshots where n=?",(n,)).fetchone()
    if (len(rows),digest(enc(rows)))!=expected:
        raise ValueError("incomplete restore")
    return len(rows)

def capture(db,stamp,rows):
    with db:
        db.execute("delete from current_keys")
        n=db.execute("insert into snapshots(stamp) values(?)",(stamp,)).lastrowid
        checks=[]
        for src,k,data in rows:
            db.execute("insert into current_keys values(?,?)",(src,k))
            fields=dict(data)
            refs={}
            for name in TABLES[src][2]:
                if fields[name] is not None:
                    refs[name]=put(db,"bodies",fields.pop(name).encode())
            h=put(db,"states",enc([fields,refs]))
            old=db.execute("select h from changes where src=? and k=? order by n desc limit 1",(src,k)).fetchone()
            if old!=(h,):
                db.execute("insert into changes values(?,?,?,?)",(src,k,n,h))
            checks.append((src,k,digest(enc(data))))
        if {s for s,_,_ in checks} != set(TABLES):
            raise ValueError("incomplete source set")
        db.execute("""insert into changes
          select c.src,c.k,?,NULL from changes c
          where c.n=(select max(x.n) from changes x where x.src=c.src and x.k=c.k)
          and c.h is not null and not exists(select 1 from current_keys u
          where u.src=c.src and u.k=c.k)""",(n,))
        db.execute("update snapshots set count=?,checksum=? where n=?",
                   (len(checks),digest(enc(sorted(checks))),n))
        verify(db,n)
    return n

def export_rows(conn,db):
    # Full metadata scan, each distinct body transferred at most once per run.
    # Each returned body is keyed by its locally recomputed hash.
    cache={h:get(db,"bodies",h).decode() for (h,) in db.execute("select h from bodies")}
    for src,(table,key,cols) in TABLES.items():
        exclude=list(cols)+EXCLUDE.get(src,[])
        hashes=["encode(sha256(convert_to(t."+c+",'UTF8')),'hex')" for c in cols]
        sql="select t."+key+"::text,(to_jsonb(t)-%s::text[])::text"
        if hashes:
            sql+=","+",".join(hashes)
        sql+=" from "+table+" t order by t."+key
        with conn.cursor(name="capacity_metadata") as cur:
            cur.execute(sql,(exclude,))
            while True:
                batch=cur.fetchmany(256)
                if not batch:
                    break
                for i,col in enumerate(cols):
                    missing={r[i+2]:r[0] for r in batch if r[i+2] and r[i+2] not in cache}
                    if missing:
                        # Use the key's native type for indexed lookups.
                        values=list(missing.values())
                        if src=="bodies":
                            values=[bytes.fromhex(v[2:]) for v in values]
                        stmt="select "+col+" from "+table+" where "+key+" in ("+",".join(["%s"]*len(values))+")"
                        for (body,) in conn.execute(stmt,values):
                            cache[digest(body.encode())]=body
                for k,meta,*refs in batch:
                    # Preserve PostgreSQL JSON text exactly (including numeric precision).
                    fields={"metadata_json":meta}
                    for col,h in zip(cols,refs):
                        fields[col]=None if h is None else cache[h]
                    yield src,k,fields

if __name__=="__main__":
    import sys,os
    os.umask(0o077)
    mode,path=sys.argv[1:]
    if mode=="capture":
        import psycopg
        with psycopg.connect("",autocommit=False) as conn, sqlite3.connect(path) as db:
            conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            conn.execute("SET LOCAL bytea_output=hex")
            conn.execute("SET LOCAL lock_timeout='250ms'")
            conn.execute("SET LOCAL statement_timeout='25s'")
            conn.execute("SET LOCAL idle_in_transaction_session_timeout='60s'")
            stamp=conn.execute("select transaction_timestamp()::text").fetchone()[0]
            start(db)
            print("Verified snapshot",capture(db,stamp,export_rows(conn,db)))
    elif mode=="verify":
        with sqlite3.connect(Path(path).resolve().as_uri()+"?mode=ro",uri=True) as db:
            for (n,) in db.execute("select n from snapshots"):
                print(n,verify(db,n))
    else:
        raise SystemExit("use capture or verify with a private SQLite path")
