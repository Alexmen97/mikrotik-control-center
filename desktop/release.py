"""Prepare desktop assets and print the Markdown to append to the server release."""

import hashlib
import json
from pathlib import Path
import plistlib
import re
import subprocess
import sys
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]


def prepare(directory):
    version = json.loads((ROOT / "frontend/package.json").read_text(encoding="utf-8"))["version"]
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Expected a stable server version")
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    prefix = f"MikroTik-Control-Center-Companion-{version}-"
    windows, mac, sources, sums = [directory / (prefix + suffix) for suffix in
                                   ("Windows-x64.zip", "macOS-Universal.zip", "sorgenti.zip", "SHA256SUMS.txt")]
    name = "MikroTik Control Center - Companion"
    with ZipFile(windows) as win, ZipFile(mac) as app:
        if win.testzip() or app.testzip():
            raise ValueError("Corrupt desktop archive")
        if not win.read(f"{name}/{name}.exe").startswith(b"MZ"):
            raise ValueError("Missing Windows executable")
        bundle = f"{name}.app/Contents/"
        info = plistlib.loads(app.read(bundle + "Info.plist"))
        executable = app.getinfo(bundle + "MacOS/" + info["CFBundleExecutable"])
        if info["CFBundleShortVersionString"] != version or not (executable.external_attr >> 16) & 0o111:
            raise ValueError("Incorrect macOS version or executable permissions")
        for resource in (ROOT / "desktop/ui").iterdir():
            if app.read(bundle + "Resources/ui/" + resource.name) != resource.read_bytes():
                raise ValueError(f"Stale macOS resource {resource.name}")

    # Archive only the committed sources, never local profiles or build output.
    subprocess.run(["git", "archive", "--format=zip", f"--prefix={name}/", "-o", str(sources),
                    commit, "LICENSE", "desktop"], cwd=ROOT, check=True)
    with sums.open("w", encoding="ascii", newline="\n") as out:
        for path in (windows, mac, sources):
            out.write(f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n")

    repo = "https://github.com/Alexmen97/mikrotik-control-center"
    download = f"{repo}/releases/download/v{version}"
    print(f"""
---

## MikroTik Control Center - Companion v{version} BETA

[Windows x64]({download}/{windows.name}) · [macOS Universal]({download}/{mac.name}) · [Sorgenti / Source]({download}/{sources.name}) · [SHA-256]({download}/{sums.name})

**Italiano** — L'app permette di consultare il server in sola lettura e include una demo offline.
Windows richiede WebView2 e l'eseguibile è privo di firma digitale.
Il pacchetto per macOS 13 o successivo supporta Apple Silicon e Intel, ha una firma ad hoc e non è notarizzato da Apple.
[Guida all'avvio](https://alexmen97.github.io/mikrotik-control-center/latest/it/configuration/#desktop-app)

**English** — The app provides read-only access to the server and includes an offline demo.
The unsigned Windows app requires WebView2.
The macOS 13+ package supports Apple Silicon and Intel, is ad hoc signed and has no Apple notarization.
[Getting started](https://alexmen97.github.io/mikrotik-control-center/latest/configuration/#desktop-app)

[Codice desktop / Desktop source · {commit[:8]}]({repo}/tree/{commit}/desktop)""")


if __name__ == "__main__":
    prepare(Path(sys.argv[1]).resolve())
