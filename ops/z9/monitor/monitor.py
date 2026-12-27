"""Independent Z2 status reporter. No inference, queue, update or publication commands."""
import argparse
import ctypes
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import urllib.request
from urllib.error import HTTPError

BASE = Path(os.environ.get("LOCALAPPDATA", str(Path.home())))
MON = BASE / "Z2-Status"
API = "https://ifjnbaphheuhunpvyqvk.supabase.co"
MODELS = ("qwen2.5:14b", "gemma4:12b", "gpt-oss:20b")
FLAGS = ("grounded", "specific", "useful", "personal_safe")
KEY = MON / "device.bin"


def protect(data, encrypt):
    from ctypes import wintypes
    class Blob(ctypes.Structure):
        _fields_ = [("size", wintypes.DWORD), ("data", ctypes.c_void_p)]
    raw = ctypes.create_string_buffer(data)
    src = Blob(len(data), ctypes.addressof(raw))
    out = Blob()
    api = ctypes.WinDLL("crypt32", use_last_error=True)
    fn = api.CryptProtectData if encrypt else api.CryptUnprotectData
    fn.argtypes = [ctypes.POINTER(Blob), ctypes.c_void_p, ctypes.c_void_p,
                   ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(Blob)]
    fn.restype = wintypes.BOOL
    if not fn(ctypes.byref(src), None, None, None, None, 1, ctypes.byref(out)):
        raise OSError("Windows credential protection failed")
    try:
        return ctypes.string_at(out.data, out.size)
    finally:
        free = ctypes.WinDLL("kernel32").LocalFree
        free.argtypes = [ctypes.c_void_p]
        free.restype = ctypes.c_void_p
        free(out.data)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def fetch(url, data=None, headers=None):
    request = urllib.request.Request(url, data=data, headers=headers or {})
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    with client.open(request, timeout=5) as response:
        return response.read(1048576)


def public_key():
    path = MON / "public.txt"
    if not path.exists():
        config = fetch("https://hydrastack.vercel.app/account/config.mjs").decode()
        if API not in config:
            raise ValueError("Unexpected site")
        match = re.search(r'publicKey\s*=\s*"(sb_publishable_[a-zA-Z0-9_-]+)"', config)
        if not match:
            raise ValueError("Publishable key unavailable")
        path.write_text(match[1], encoding="ascii")
    key = path.read_text(encoding="ascii").strip()
    if not re.fullmatch("sb_publishable_[a-zA-Z0-9_-]+", key):
        raise ValueError("Use only a publishable key")
    return key


def read(path, limit=65536):
    try:
        if path.stat().st_size <= limit:
            return json.loads(path.read_bytes())
    except (OSError, ValueError):
        pass
    return None


def epoch(path):
    try:
        return int(path.stat().st_mtime)
    except OSError:
        return None


def count(value):
    return value if type(value) is int and 0 <= value <= 10000 else None


def version(base):
    token = (read(base / "versions.json") or {}).get("active", "original")
    if token == "original":
        app = base.parent / "Z2ai-9.2" / "app"
    elif isinstance(token, str) and re.fullmatch("[0-9a-f]{64}", token):
        app = base / "versions" / token
    else:
        return "unknown"
    try:
        v = (app / "VERSION").read_text(encoding="ascii").strip()
        if re.fullmatch(r"9\.[0-9]{1,3}\.[0-9]{1,3}", v):
            return v
    except (OSError, ValueError):
        pass
    return "unknown"


def model_status(get):
    out = dict(ollama=False, installed=None, loaded=None, vram_mib=None)
    for endpoint, field in (("ps", "loaded"), ("tags", "installed")):
        try:
            models = json.loads(get("http://127.0.0.1:11434/api/" + endpoint))["models"]
            found = {m.get("name") or m.get("model"): m for m in models}
            out[field] = sum(1 << i for i, name in enumerate(MODELS) if name in found)
            if field == "loaded":
                out["ollama"] = True
                sizes = [found[n].get("size_vram") for n in MODELS if n in found]
                if all(type(v) is int and v >= 0 for v in sizes):
                    out["vram_mib"] = sum(sizes) // 1048576
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            pass
    return out


def snapshot(base, get=fetch):
    jobfile = base / "job.json"
    job = read(jobfile) or {}
    def choice(key, values):
        return job.get(key) if job.get(key) in values else "unknown"
    work = base / "work"
    latest = work / "last.json"
    last = read(latest) or {}
    data = dict(version=version(base), state=choice("state", ("idle","running","queued","blocked","complete","stopped")),
                phase=choice("phase", ("smoke","pilot","run")), attempts=count(job.get("attempts")),
                job_epoch=epoch(jobfile), report_epoch=epoch(latest),
                last_review=count(last.get("reviewable")), last_held=count(last.get("held")),
                **dict.fromkeys(FLAGS), **model_status(get))
    # Use only a validated batch directory name under the local work folder.
    batch = Path(str(last.get("review", ""))).parent.name
    if re.fullmatch(r"batch-[0-9a-f]{16}", batch):
        path = work / batch / "results.json"
        if path.resolve().parent.parent == work.resolve():
            rows = read(path, 8388608)
            if isinstance(rows, list) and rows and all(isinstance(r,dict) for r in rows):
                held = [r for r in rows if r.get("state") == "held"]
                reviews = [r.get("review") for r in held]
                if (len(held) == data["last_held"] and
                        sum(r.get("state")=="human review" for r in rows)==data["last_review"] and
                        all(isinstance(v,dict) and all(type(v.get(k)) is bool for k in FLAGS) for v in reviews)):
                    data.update({k:sum(not v[k] for v in reviews) for k in FLAGS})
    return data


def send(status, secret, key, post=fetch):
    body = json.dumps(dict(p_token=secret, p_status=status)).encode()
    result = post(API + "/rest/v1/rpc/z2_heartbeat", body,
                  {"Content-Type":"application/json","apikey":key})
    return json.loads(result) is True


def schedule():
    import subprocess
    import sys
    script = Path(__file__).resolve()
    exe = Path(sys.executable).with_name("pythonw.exe")
    if script != MON / "monitor.py" or not exe.is_file():
        raise SystemExit("Install monitor.py in the Z2-Status folder and use Windows Python.")
    ps = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    code = r"""
$ErrorActionPreference = 'Stop'
$name = 'Z2-Pilot-Status'
$me = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$dir = Join-Path $env:LOCALAPPDATA 'Z2-Status'
$arguments = '-I -B "' + (Join-Path $dir 'monitor.py') + '" send'
$old = Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
if ($old) {
    if ($old.Actions.Count -ne 1 -or $old.Actions[0].Execute -ne $env:Z2_STATUS_EXE -or
        $old.Actions[0].Arguments -ne $arguments -or $old.State -eq 'Disabled') {
        throw 'Existing task differs or is disabled. Left unchanged.'
    }
    Write-Output 'Status task already registered.'
} else {
    $action = New-ScheduledTaskAction -Execute $env:Z2_STATUS_EXE -Argument $arguments -WorkingDirectory $dir
    $trigger = New-ScheduledTaskTrigger -Once -At ((Get-Date).AddMinutes(1)) -RepetitionInterval (New-TimeSpan -Minutes 2)
    $principal = New-ScheduledTaskPrincipal -UserId $me -LogonType Interactive -RunLevel Limited
    $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 1)
    Register-ScheduledTask -TaskName $name -TaskPath '\' -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Z2 worker status only' | Out-Null
    Write-Output 'Status task registered.'
}
"""
    subprocess.run([str(ps), "-NoProfile", "-NonInteractive", "-Command", code],
                   env=dict(os.environ,Z2_STATUS_EXE=str(exe)),check=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["init","preview","send","install"])
    args = parser.parse_args()
    if args.action == "preview":
        print(json.dumps(snapshot(BASE / "HydraStackZ92"), indent=2))
        return 0
    if os.name != "nt":
        raise SystemExit("Use Windows for pairing and reporting")
    if args.action in ("init","install"):
        MON.mkdir(parents=True, exist_ok=True)
        if not KEY.exists():
            encrypted = protect(secrets.token_hex(32).encode(), True)
            with KEY.open("xb") as f:
                f.write(encrypted)
        print("Public fingerprint", hashlib.sha256(protect(KEY.read_bytes(), False)).hexdigest())
        public_key()
        print("Project configuration ready")
        if args.action == "install":
            schedule()
        return 0
    token = protect(KEY.read_bytes(), False).decode("ascii")
    if not send(snapshot(BASE / "HydraStackZ92"), token, public_key()):
        print("Waiting for device approval or report interval")
        return 2
    print("Status accepted")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except HTTPError as exc:
        raise SystemExit("Status endpoint HTTP " + str(exc.code)) from None
    except Exception as exc:
        raise SystemExit("Monitor error " + type(exc).__name__) from None
