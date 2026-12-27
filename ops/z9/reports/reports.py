"""Append completed employer benchmark packets only. Never run the worker or publish."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import types

BASE = Path(os.environ.get("LOCALAPPDATA", str(Path.home())))
HOME = BASE / "Z2-Reports"
WORK = BASE / "HydraStackZ92" / "work"
MONITOR = BASE / "Z2-Status" / "monitor.py"
PIN = "c2e4a5942e24874823a2f73ffea85eb0156d6685d6e43d64a5cd7ac3a9632a5f"
ENDPOINT = "https://ifjnbaphheuhunpvyqvk.supabase.co/rest/v1/rpc/z2_bench_upload"
META = set("version kind summary baseline metrics limitations recommendation duration_seconds audit first_pass eligible held reviewable excluded cycle models".split())
FIELDS = set("focus draft review revision seconds issue revision_issue format_retry audit".split())
INPUT = set("as_of listings distinct_titles examples observed_ads note".split())
BLOCK = re.compile(r"sb_(?:secret|publishable)_|discord(?:app)?\.com/api/webhooks|[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}|[a-z]:\\|-----BEGIN |(?:bearer\s+|gh[pousr]_|github_pat_|sk-proj-)|\beyJ[\w-]+\.[\w-]+\.", re.I)
FORBIDDEN = re.compile(r"token|secret|password|credential|api_?key|auth|webhook|profile|resume|email|prompt|phone|session|private|(^|_)(cv|logs?|path|device|user|member|applicant|candidate|address|cookie)(_|$)", re.I)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def load_monitor():
    code = MONITOR.read_bytes()
    if digest(code) != PIN:
        raise ValueError("monitor version")
    mod = types.ModuleType("local_status")
    mod.__file__ = str(MONITOR)
    exec(compile(code, str(MONITOR), "exec"), mod.__dict__)
    return mod


def inspect_value(value, depth=0):
    if depth > 9:
        raise ValueError("depth")
    if isinstance(value, dict):
        for key, child in value.items():
            if FORBIDDEN.search(key) or BLOCK.search(key) or len(key)>120:
                raise ValueError("sensitive field")
            inspect_value(child, depth+1)
    elif isinstance(value, list):
        for child in value:
            inspect_value(child, depth+1)
    elif isinstance(value, str) and (len(value)>32000 or BLOCK.search(value) or "\0" in value):
        raise ValueError("sensitive text")


def project(row):
    src = row["input"]
    state = row["state"]
    if state not in ("held", "human review", "insufficient evidence"):
        raise ValueError("not complete")
    if not isinstance(src["employer"],str) or not src["employer"].strip():
        raise ValueError("employer")
    item = {k:row[k] for k in FIELDS if k in row}
    item.update(employer=src["employer"],state=state,evidence={k:src[k] for k in INPUT if k in src})
    if "original" in row:
        item["original"] = {k:v for k,v in row["original"].items() if k in ("draft","review")}
    # Exclude model digests, device identifiers and arbitrary metadata.
    if isinstance(row.get("models"),dict):
        item["models"] = [m for m in ("qwen2.5:14b","gemma4:12b","gpt-oss:20b") if m in row["models"]]
    if state=="human review" and (not isinstance(item.get("draft"),dict) or not item["draft"]):
        raise ValueError("missing draft")
    return item


def stamp(file):
    st=file.stat()
    if file.is_symlink() or st.st_size>8*1024*1024 or st.st_mtime>time.time()-30:
        raise ValueError("unstable")
    return st.st_size,st.st_mtime_ns


def packet(folder):
    files=[folder/"results.json"]
    if (folder/"benchmark.json").exists():
        files.append(folder/"benchmark.json")
    before=[stamp(f) for f in files]
    rows=json.loads(files[0].read_bytes())
    meta=json.loads(files[1].read_bytes()) if len(files)==2 else {}
    if not isinstance(meta,dict) or set(meta)-META or not isinstance(rows,list) or not 1<=len(rows)<=150:
        raise ValueError("unsupported format")
    if before != [stamp(f) for f in files]:
        raise ValueError("changed")
    report=dict(batch=folder.name,saved_at=before[0][1]//10**9,benchmark=meta,cases=[project(row) for row in rows])
    inspect_value(report)
    raw=json.dumps(report,allow_nan=False,sort_keys=True,ensure_ascii=False).encode()
    if len(raw)>950000:
        raise ValueError("too large")
    return report,digest(raw)


def submit(mod, report):
    token=mod.protect(mod.KEY.read_bytes(),False).decode("ascii")
    body=json.dumps({"p_token":token,"p_report":report},ensure_ascii=False,allow_nan=False).encode()
    result=json.loads(mod.fetch(ENDPOINT,body,{"Content-Type":"application/json","apikey":mod.public_key()}))
    if result not in ("stored","duplicate"):
        raise RuntimeError("sync refused")
    return result


def scan(upload=False):
    counts=dict(ready=0,stored=0,duplicate=0,skipped=0,pending=0,failed=0)
    receipts=HOME/"receipts"
    if upload:
        mod=load_monitor()
        receipts.mkdir(parents=True,exist_ok=True)
    for root in (HOME/"inbox",WORK):
        if not root.is_dir() or root.resolve()!=root:
            continue
        for folder in sorted(root.glob("batch-*")):
            if not re.fullmatch("batch-[0-9a-f]{16}",folder.name):
                continue
            try:
                if folder.resolve()!=folder or not folder.is_dir():
                    raise ValueError("invalid folder")
                report,sha=packet(folder)
            except (ValueError,KeyError,TypeError,OSError,AttributeError,RecursionError):
                counts["skipped"]+=1
                continue
            if (receipts/sha).exists():
                continue
            counts["ready"]+=1
            if not upload:
                print(folder.name,len(report["cases"]),"cases")
                continue
            if counts["stored"]+counts["duplicate"]+counts["failed"]>=6:
                counts["pending"]+=1
                continue
            try:
                outcome=submit(mod,report)
                (receipts/sha).touch()
                counts[outcome]+=1
            except (ValueError,OSError,RuntimeError):
                counts["failed"]+=1
    print(json.dumps(counts))
    return int(bool(counts["failed"]))


def install():
    load_monitor()
    if os.name!="nt" or Path(__file__).resolve()!=HOME/"reports.py" or not (BASE/"Z2-Status"/"device.bin").is_file():
        raise SystemExit("Expected the paired Windows installation")
    exe=Path(sys.executable).with_name("pythonw.exe")
    if not exe.is_file():
        raise SystemExit("Use Windows Python with pythonw.exe")
    (HOME/"inbox").mkdir(exist_ok=True)
    code=r"""
$ErrorActionPreference='Stop'
$name='Z2-Private-Reports'
$dir=Join-Path $env:LOCALAPPDATA 'Z2-Reports'
$argsText='-I -B "' + (Join-Path $dir 'reports.py') + '" send'
$old=Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
if ($old) {
  if ($old.Actions.Count -ne 1 -or $old.Actions[0].Execute -ne $env:Z2_R_EXE -or $old.Actions[0].Arguments -ne $argsText -or $old.State -eq 'Disabled') {
    throw 'Conflicting task. Left unchanged.'
  }
} else {
  $me=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  $action=New-ScheduledTaskAction -Execute $env:Z2_R_EXE -Argument $argsText -WorkingDirectory $dir
  $trigger=New-ScheduledTaskTrigger -Once -At ((Get-Date).AddMinutes(2)) -RepetitionInterval (New-TimeSpan -Minutes 5)
  $principal=New-ScheduledTaskPrincipal -UserId $me -LogonType Interactive -RunLevel Limited
  $settings=New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
  Register-ScheduledTask -TaskName $name -TaskPath '\' -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Z2 private employer benchmark sync' | Out-Null
}
"""
    ps=Path(os.environ["SystemRoot"])/"System32/WindowsPowerShell/v1.0/powershell.exe"
    subprocess.run([str(ps),"-NoProfile","-NonInteractive","-Command",code],
                   env=dict(os.environ,Z2_R_EXE=str(exe)),check=True)
    return scan(True)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("action",choices=("preview","send","install"))
    action=parser.parse_args().action
    try:
        raise SystemExit(install() if action=="install" else scan(action=="send"))
    except Exception as error:
        raise SystemExit("Report sync stopped: "+type(error).__name__) from None
