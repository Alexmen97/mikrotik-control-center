"""Package the Windows x64 app already published by desktop/windows/build.ps1."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import tempfile
import xml.etree.ElementTree as ET
import zipfile


HERE = Path(__file__).resolve().parent
DESKTOP = HERE.parent
APP = "MikroTik Control Center - Companion"


def package_dir(assets, name):
    """NuGet records ordinary libraries and SDK runtime downloads separately."""
    key = name.lower()
    paths = {Path(info["path"]) for package, info in assets["libraries"].items()
             if package.partition("/")[0].lower() == key}
    for framework in assets["project"]["frameworks"].values():
        for dependency in framework.get("downloadDependencies", []):
            if dependency["name"].lower() != key:
                continue
            # SDK downloads specify an exact version as [x] or [x, x].
            version = re.fullmatch(r"\[([\w.-]+)(?:,\s*\1)?\]", dependency["version"])
            if not version:
                raise ValueError(f"Expected an exact version for {name} in project.assets.json")
            paths.add(Path(key) / version[1].lower())
    if len(paths) != 1:
        raise ValueError(f"Cannot identify a unique path for {name} in project.assets.json")
    relative = paths.pop()
    if relative.parent != Path(key) or not re.fullmatch(r"\d[\w.-]*", relative.name):
        raise ValueError(f"Unexpected NuGet path for {name}")
    for root in assets["packageFolders"]:
        directory = Path(root) / relative
        if directory.is_dir():
            return directory
    raise FileNotFoundError(f"Missing restored NuGet package {relative}")


def lucide_license():
    html = (DESKTOP / "ui/index.html").read_text(encoding="utf-8")
    comments = re.findall(r"<!--(.*?)-->", html, re.DOTALL)
    licenses = [text.strip() for text in comments if text.strip().startswith("ISC License")
                and "Lucide Icons and Contributors" in text and "The MIT License (MIT)" in text]
    if len(licenses) != 1 or not licenses[0].endswith("SOFTWARE."):
        raise ValueError("Missing or incomplete Lucide and Feather license in ui/index.html")
    # The original separator cannot appear inside an HTML comment.
    return (licenses[0].replace("\n===\n", "\n---\n") + "\n").encode("utf-8")


def package(output):
    version = ET.parse(HERE / "ControlCenter.csproj").findtext("PropertyGroup/Version")
    if not re.fullmatch(r"\d+\.\d+\.\d+(?:-[\w.-]+)?", version or ""):
        raise ValueError("Invalid version in ControlCenter.csproj")
    release = DESKTOP / "dist" / version
    exe = release / "Windows-x64" / f"{APP}.exe"
    restored = HERE / "obj/project.assets.json"
    if not exe.is_file() or not restored.is_file():
        raise FileNotFoundError("Run desktop/windows/build.ps1 before packaging")
    assets = json.loads(restored.read_text(encoding="utf-8-sig"))
    if assets["project"]["version"] != version:
        raise ValueError("Restored version differs from ControlCenter.csproj. Rebuild the app")
    binary = exe.read_bytes()
    pe = int.from_bytes(binary[0x3C:0x40], "little")
    if not binary.startswith(b"MZ") or pe < 64 or binary[pe:pe + 6] != b"PE\0\0\x64\x86":
        raise ValueError(f"{exe.name} is not a Windows x64 executable")

    runtime = package_dir(assets, "Microsoft.NETCore.App.Runtime.win-x64")
    windows = package_dir(assets, "Microsoft.WindowsDesktop.App.Runtime.win-x64")
    webview = package_dir(assets, "Microsoft.Web.WebView2")
    license_file = DESKTOP.parent / "LICENSE"
    if not license_file.is_file():
        license_file = DESKTOP / "LICENSE"  # Standalone desktop sources.
    entries = {
        "LICENSE": license_file.read_bytes(),
        "LEGGIMI.md": (DESKTOP / "LEGGIMI.md").read_bytes(),
        exe.name: binary,
        "Licenze/Inter.txt": (DESKTOP / "ui/OFL.txt").read_bytes(),
        "Licenze/Lucide.txt": lucide_license(),
        "Licenze/NET.txt": (runtime / "LICENSE.TXT").read_bytes(),
        "Licenze/NET-notices.txt": (runtime / "THIRD-PARTY-NOTICES.TXT").read_bytes(),
        "Licenze/WindowsDesktop.txt": (windows / "LICENSE").read_bytes(),
        "Licenze/WebView2.txt": (webview / "LICENSE.txt").read_bytes(),
        "Licenze/WebView2-notices.txt": (webview / "NOTICE.txt").read_bytes(),
    }

    output = output or release
    output.mkdir(parents=True, exist_ok=True)
    target = output / f"MikroTik-Control-Center-Companion-{version}-Windows-x64.zip"
    # Never replace a previous ZIP with a partial or unverified archive.
    with tempfile.TemporaryDirectory(dir=output) as temp:
        staged = Path(temp) / target.name
        with zipfile.ZipFile(staged, "w") as archive:
            for name, content in entries.items():
                if not content:
                    raise ValueError(f"Empty release file: {name}")
                entry = zipfile.ZipInfo.from_file(exe, f"{APP}/{name}")
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                archive.writestr(entry, content, compress_type=zipfile.ZIP_DEFLATED)
        with zipfile.ZipFile(staged) as archive:
            if archive.namelist() != [f"{APP}/{name}" for name in entries] or archive.testzip():
                raise ValueError("Unexpected or corrupt ZIP entries")
            for name, content in entries.items():
                if archive.read(f"{APP}/{name}") != content:
                    raise ValueError(f"ZIP verification failed for {name}")
        staged.replace(target)
    print(f"Created {target} ({len(entries)} files verified)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, help="Directory for the ZIP (default: desktop/dist/<version>)")
    try:
        package(parser.parse_args().output)
    except (OSError, ValueError, KeyError, TypeError, ET.ParseError, zipfile.BadZipFile) as error:
        parser.exit(1, f"Packaging failed: {error}\n")
