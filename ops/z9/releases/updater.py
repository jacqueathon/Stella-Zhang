"""Run from %LOCALAPPDATA%/Z2ai-9.2 with py -3 -I updater.py [--install]."""
import argparse
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

REPO = "jacqueathon/Stella-Zhang"
MANIFEST = "ops/z9/releases/approved.json"
API = "https://api.github.com/repos/" + REPO
CODE = ("VERSION", "story.py", "test_story.py")
DATA = ("employers.json", "notes.json", "Evidence.html")
LIMIT = 8 * 1024 * 1024


def fetch(url):
    with urllib.request.urlopen(url, timeout=45) as response:
        data = response.read(LIMIT + 1)
    if len(data) > LIMIT:
        raise ValueError("Oversized download")
    return data


def approved(get=fetch):
    # Bind the manifest to a real GitHub merge, never to a Git author email.
    history = json.loads(get(API + "/commits?sha=main&path=" + MANIFEST + "&per_page=1"))
    commit = history[0]
    sha = commit["sha"]
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError("Invalid commit")
    links = json.loads(get(API + "/commits/" + sha + "/pulls"))
    number = next((p["number"] for p in links if p["base"]["ref"] == "main" and p["merged_at"]), None)
    if type(number) is not int:
        raise ValueError("No merged approval PR")
    pr = json.loads(get(API + "/pulls/" + str(number)))
    merge = pr["merge_commit_sha"]
    if (not pr["merged"] or (pr.get("merged_by") or {}).get("id") != 313173123
            or pr["base"]["repo"]["full_name"] != REPO or pr["base"]["ref"] != "main"
            or not re.fullmatch("[0-9a-f]{40}", merge)):
        raise ValueError("Unrecognised approval")
    def at(ref):
        return get(f"https://raw.githubusercontent.com/{REPO}/{ref}/{MANIFEST}")
    raw = at(merge)
    if raw != at("main"):
        raise ValueError("Manifest no longer active")
    doc = json.loads(raw)
    v, digest = doc["version"], doc["sha256"]
    if not re.fullmatch(r"9\.\d{1,3}\.\d{1,3}", v, re.ASCII) or not re.fullmatch("[a-f0-9]{64}", digest):
        raise ValueError("Invalid approval manifest")
    return v, digest


def assemble(asset, version, digest, previous, output):
    if hashlib.sha256(asset).hexdigest() != digest:
        raise ValueError("Release checksum mismatch")
    with zipfile.ZipFile(io.BytesIO(asset)) as src:
        if sorted(src.namelist()) != sorted(CODE) or sum(i.file_size for i in src.infolist()) > LIMIT:
            raise ValueError("Unexpected release contents")
        if src.read("VERSION").decode("ascii").strip() != version:
            raise ValueError("Wrong release version")
        with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as dst:
            for name in CODE:
                dst.writestr("app/" + name, src.read(name))
            for name in DATA:
                dst.writestr("app/" + name, (previous / name).read_bytes())
    return hashlib.sha256(output.read_bytes()).hexdigest()


def main(m, install, get=fetch):
    if m.running() or m.active():
        print("Busy. Deferred until the next check.")
        return 0
    previous = m.current()
    version, digest = approved(get)
    if tuple(map(int, version.split("."))) <= m.version(previous):
        print("Current or newer worker already installed. No change.")
        return 0
    url = f"https://github.com/{REPO}/releases/download/z2-worker-v{version}/z2-worker-{version}.zip"
    asset = get(url)
    with tempfile.TemporaryDirectory() as tmp:
        output = Path(tmp) / "local.zip"
        local_digest = assemble(asset, version, digest, previous, output)
        print("Verified code", version, digest)
        if not install:
            return 0
        # The existing manager checks the digest, takes both locks and tests before activation.
        if m.current() != previous or m.running() or m.active():
            print("Worker changed or busy. Deferred.")
            return 0
        command = [sys.executable, "-I", str(m.ROOT / "manager.py")]
        result = subprocess.run(command + ["update", str(output), "--sha256", local_digest])
        if result.returncode:
            return result.returncode
    return subprocess.run(command + ["pilot", "--wake-ollama"]).returncode


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--install", action="store_true")
    args = parser.parse_args()
    root = Path(os.environ["LOCALAPPDATA"]) / "Z2ai-9.2"
    if Path.cwd() != root or (root / "manager.py").resolve().parent != root:
        parser.error("Use the original local Z2ai-9.2 directory only")
    spec = importlib.util.spec_from_file_location("manager", root / "manager.py")
    manager = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(manager)
    raise SystemExit(main(manager, args.install))
