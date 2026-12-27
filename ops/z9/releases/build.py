"""Deterministic code-only asset. Run from this directory."""
from pathlib import Path
import hashlib
import json
import re
import sys
import zipfile

FILES = ("VERSION", "story.py", "test_story.py")


def build():
    root = Path("worker")
    version = (root / "VERSION").read_text().strip()
    if not re.fullmatch(r"9\.\d{1,3}\.\d{1,3}", version, re.ASCII):
        raise SystemExit("Invalid worker version")
    output = Path("z2-worker-" + version + ".zip")
    with zipfile.ZipFile(output, "w") as archive:
        for name in FILES:
            data = (root / name).read_bytes().replace(b"\r\n", b"\n")
            info = zipfile.ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data)
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    print(version, digest)
    return {"version": version, "sha256": digest}


if __name__ == "__main__":
    manifest = build()
    approved = Path("approved.json")
    if sys.argv[1:] == ["--prepare"]:
        approved.write_text(json.dumps(manifest, indent=2) + "\n")
    elif json.loads(approved.read_bytes()) != manifest:
        raise SystemExit("Asset differs from approved version or digest")
