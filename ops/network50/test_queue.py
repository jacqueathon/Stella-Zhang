"""Integration test. Starts ONLY a fresh, password-protected loopback cluster."""
import json
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import psycopg
import worker

HERE = Path(__file__).resolve().parent


def test(db):
    sql = db.execute
    sql("create role anon; create role authenticated")
    sql((HERE / "install.sql").read_text())
    token = secrets.token_hex(32)

    def call(op, **kwargs):
        data = json.dumps({"op": op, "token": token, **kwargs})
        return sql("select public.net50_worker(%s::jsonb)", (data,)).fetchone()[0]

    def denied(fn):
        try:
            fn()
        except psycopg.Error:
            return
        raise AssertionError("expected rejection")

    sql("set role anon")
    denied(lambda: call("claim"))
    denied(lambda: sql("select * from net50.jobs"))
    sql("reset role")
    sql("update net50.device set enabled=true,expires=now()+interval '1 day',"
        "fingerprint=encode(sha256(convert_to(%s::text,'UTF8')),'hex')", (token,))
    sql("""create schema net42;
        create table net42.people(id text,version int,card jsonb,publication text);
        create table net42.evidence(person text,url text,observed date,rights boolean,claims jsonb);
        insert into net42.people values('p',1,'{"Name":"Example","Email":"private"}','hold');
        insert into net42.evidence values ('p','a',current_date,true,'{"Name":"Example"}'),
          ('p','b',current_date,false,'{"Name":"secret"}'),
          ('p','c',current_date-91,true,'{"Name":"old"}');""")
    bridge = (HERE / "import42.sql").read_text()
    sql(bridge)
    assert call("stats")["ready"] == 0
    for _ in range(2):
        sql(bridge.replace("array[]", "array['p']"))
    assert call("stats")["ready"] == 1
    sql("insert into net50.jobs(person,version,payload,priority) values('urgent',1,'{}',8)")
    sql("set role anon")
    denied(lambda: call("stats", token="wrong"))
    first = call("claim")
    assert first.pop("payload") == {} and not call("claim")
    denied(lambda: call("finish", **first, result={"decision": "publish"}))
    call("yield", **first)
    job = call("claim")
    payload = job.pop("payload")
    assert len(payload["claims"]) == 1 and "private" not in str(payload)
    result = {"decision": "review", "ms": 15, "model": "rules"}
    call("finish", **job, result=result)
    denied(lambda: call("finish", **job, result=result))
    for i in range(3):
        sql("reset role")
        sql("update net50.jobs set due=now()")
        sql("set role anon")
        current = call("claim")
        current.pop("payload")
        denied(lambda: call("fail", **first))
        if i == 0:
            sql("reset role")
            sql("update net50.jobs set until_at=now() where state='busy'")
            sql("set role anon")
            denied(lambda: call("finish", **current, result=result))
        else:
            call("fail", **current)
    stats = call("stats")
    assert stats["done"] == stats["review"] == stats["dead"] == 1 and not call("claim")
    sql("reset role")
    sql("insert into net50.jobs(person,version,payload) values('synthetic',1,%s::jsonb)",
        (json.dumps(worker.FIXTURE),))
    sql("set role anon")
    assert worker.step(call, worker.MODEL, lambda: True, lambda *args: True,
                       lambda model: True) == "consistent"
    assert call("stats")["done"] == 2
    sql("reset role")
    sql("update net50.device set expires=now()")
    sql("set role anon")
    denied(lambda: call("stats"))
    print("PASS isolated PostgreSQL / access, import, dedup, priority, lease, replay, recovery, metrics")


if __name__ == "__main__":
    binary = Path(sys.argv[1]).resolve()
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        password = secrets.token_hex(24)
        (root / "pw").write_text(password)
        data = root / "db"
        subprocess.run([binary/"initdb", "-D", data, "-U", "postgres", "-A", "scram-sha-256",
                        "--pwfile", root/"pw", "--locale=C", "-E", "UTF8"], check=True)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        ctl = [binary/"pg_ctl", "-D", data, "-w"]
        subprocess.run(ctl + ["-l", root/"pg.log", "-o", f"-h 127.0.0.1 -p {port}", "start"], check=True)
        try:
            with psycopg.connect(host="127.0.0.1", port=port, user="postgres", dbname="postgres",
                                 password=password, autocommit=True) as conn:
                test(conn)
        finally:
            subprocess.run(ctl + ["stop"], check=True)
