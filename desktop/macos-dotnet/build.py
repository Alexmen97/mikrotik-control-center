"""Build the macOS universal app on Windows or macOS with the .NET 10 SDK."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import plistlib
import shutil
import stat
import struct
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile


HERE = Path(__file__).resolve().parent
DESKTOP = HERE.parent
PROJECT = HERE / "ControlCenter.csproj"
INFO = DESKTOP / "macos" / "Info.plist"
ENTITLEMENTS = HERE / "Entitlements.plist"
UI_FILES = ("index.html", "style.css", "login.css", "motion.css", "theme.js", "i18n.js", "demo.js",
            "topology-graph.js", "model.js", "session.js", "topology.js", "app.js",
            "control-center.svg", "inter-latin.woff2", "OFL.txt")
CPUS = {0x01000007: "osx-x64", 0x0100000C: "osx-arm64"}
BUNDLE_MARKER = bytes.fromhex("8b1202b96a612038727b930214d7a03213f5b9e6efae3318ee3b2dce24b36aae")


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def run(*args):
    subprocess.run([str(x) for x in args], cwd=HERE, check=True)


def version():
    value = ET.parse(PROJECT).findtext("PropertyGroup/Version")
    info = plistlib.loads(INFO.read_bytes())
    require(value == info["CFBundleShortVersionString"] == info["CFBundleVersion"], "Version mismatch in Info.plist")
    require(value == ET.parse(DESKTOP / "windows/ControlCenter.csproj").findtext("PropertyGroup/Version"),
            "The Windows and macOS versions differ")
    require('id="version">v' + value + '</span>' in (DESKTOP / "ui/index.html").read_text(encoding="utf-8"),
            "UI version mismatch")
    return value


def check_executable(path, originals):
    # Confirm that combining and signing have preserved each .NET payload and
    # its offsets. A valid outer Mach-O alone cannot guarantee a working bundle.
    data = path.read_bytes()
    require(struct.unpack_from(">II", data) == (0xCAFEBABE, 2), "Expected a two-slice universal executable")
    seen = set()
    for i in range(2):
        cpu, _, offset, size, align = struct.unpack_from(">5I", data, 8 + i * 20)
        require(cpu in CPUS and cpu not in seen and offset % (1 << align) == 0, "Invalid FAT slice")
        seen.add(cpu)
        rid = CPUS[cpu]
        thin = originals[rid].read_bytes()
        piece = data[offset:offset+size]
        require(len(piece) == size and struct.unpack_from("<II", piece) == (0xFEEDFACF, cpu),
                f"{rid} missing Mach-O header")
        pos = 32
        sig = None
        for _ in range(struct.unpack_from("<I", piece, 16)[0]):
            command, length = struct.unpack_from("<II", piece, pos)
            if command == 0x1D:
                sig = struct.unpack_from("<II", piece, pos + 8)
            pos += length
        require(sig and sig[0] + sig[1] <= len(piece) and piece[sig[0]:sig[0]+4] == b"\xfa\xde\x0c\xc0",
                f"{rid} missing signature")
        marker = thin.index(BUNDLE_MARKER)
        header = struct.unpack_from("<Q", thin, marker-8)[0]
        require(marker < header < sig[0] and piece[marker-8:marker+32] == thin[marker-8:marker+32],
                f"{rid} .NET bundle offset changed")
        require(struct.unpack_from("<I", piece, header)[0] == 6 and
                b"ControlCenter.dll" in piece[header:sig[0]], f"{rid} missing managed entry point")
        # A re-sign may change the length of the signature or the preceding padding.
        old_end = signature_start(thin)
        require(old_end <= sig[0] and thin[marker:old_end] == piece[marker:old_end],
                f"{rid} .NET payload changed after signing")
        print(f"Verified {rid} · {size:,} bytes · .NET header @ {header}")


def signature_start(thin):
    pos = 32
    for _ in range(struct.unpack_from("<I", thin, 16)[0]):
        command, length = struct.unpack_from("<II", thin, pos)
        if command == 0x1D:
            return struct.unpack_from("<I", thin, pos + 8)[0]
        pos += length
    return len(thin)


def check_app(app, originals):
    contents = app / "Contents"
    info = plistlib.loads((contents / "Info.plist").read_bytes())
    check_executable(contents / "MacOS" / info["CFBundleExecutable"], originals)
    resources = plistlib.loads((contents / "_CodeSignature/CodeResources").read_bytes())["files2"]
    for file in (contents / "Resources").rglob("*"):
        if not file.is_file():
            continue
        key = file.relative_to(contents).as_posix()
        require(resources[key]["hash2"] == hashlib.sha256(file.read_bytes()).digest(),
                f"Incorrect signed resource {key}")
    for name in UI_FILES:
        require((contents / "Resources/ui" / name).read_bytes() == (DESKTOP / "ui" / name).read_bytes(),
                f"UI mismatch in {name}")
    print(f"Verified shared UI and {len(resources)} signed resources")


def package(app, output):
    # Zip on either platform with executable bits for Finder and Archive Utility.
    files = sorted(path for path in app.rglob("*") if path.is_file())
    with zipfile.ZipFile(output, "w") as archive:
        for file in files:
            entry = zipfile.ZipInfo.from_file(file, file.relative_to(app.parent).as_posix())
            entry.create_system = 3
            mode = 0o755 if file.parent.name == "MacOS" else 0o644
            entry.external_attr = (stat.S_IFREG | mode) << 16
            archive.writestr(entry, file.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
    with zipfile.ZipFile(output) as archive:
        for file in files:
            item = archive.getinfo(file.relative_to(app.parent).as_posix())
            require(archive.read(item) == file.read_bytes(), f"ZIP mismatch for {item.filename}")
            if file.parent.name == "MacOS":
                require((item.external_attr >> 16) & 0o111 == 0o111, "Executable bit missing")
    print(output, hashlib.sha256(output.read_bytes()).hexdigest())


def include_licenses(resources, rid):
    directory = resources / "Licenze"
    directory.mkdir()
    with (HERE / "obj/project.assets.json").open(encoding="utf-8-sig") as src:
        assets = json.load(src)
    package = "microsoft.netcore.app.runtime." + rid
    versions = {p["version"] for framework in assets["project"]["frameworks"].values()
                for p in framework.get("downloadDependencies", []) if p["name"].lower() == package}
    require(len(versions) == 1, "Cannot identify runtime version in project.assets.json")
    runtime = next(iter(versions)).strip("[]").split(",")[0].strip()
    folder = next((Path(p) / package / runtime for p in assets["packageFolders"]
                   if (Path(p) / package / runtime / "LICENSE.TXT").is_file()), None)
    require(folder, f"Missing license for {package} {runtime}")
    for source, target in [("LICENSE.TXT", "NET.txt"), ("THIRD-PARTY-NOTICES.TXT", "NET-notices.txt")]:
        shutil.copyfile(folder / source, directory / target)
    license_file = DESKTOP.parent / "LICENSE"
    if not license_file.exists():
        license_file = DESKTOP / "LICENSE"
    shutil.copyfile(license_file, directory / "AGPL-3.0.txt")


def build():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rcodesign", type=Path, help="Path to the rcodesign executable for cross-builds")
    parser.add_argument("--output", type=Path, help="Directory for the ZIP")
    args = parser.parse_args()
    rc = args.rcodesign.resolve() if args.rcodesign else shutil.which("rcodesign")
    native = sys.platform == "darwin" and not args.rcodesign
    if not native:
        require(rc and Path(rc).is_file(), "Pass the path to rcodesign with --rcodesign")
    number = version()
    info = plistlib.loads(INFO.read_bytes())
    output = args.output.resolve() if args.output else DESKTOP / "dist" / number
    output.mkdir(parents=True, exist_ok=True)
    name = f"MikroTik-Control-Center-Companion-{number}-macOS-Universal.zip"
    # Stage into a new private directory so failed builds leave existing ZIPs intact.
    with tempfile.TemporaryDirectory(prefix="mac-build-", dir=output) as temp:
        stage = Path(temp)
        app = stage / (info["CFBundleName"] + ".app")
        contents = app / "Contents"
        resources = contents / "Resources"
        (resources / "ui").mkdir(parents=True)
        executable = contents / "MacOS" / info["CFBundleExecutable"]
        executable.parent.mkdir()
        shutil.copyfile(INFO, contents / "Info.plist")
        icon = info["CFBundleIconFile"]
        shutil.copyfile(DESKTOP / "macos" / icon, resources / icon)
        for lang in ("it", "en"):
            directory = lang + ".lproj"
            (resources / directory).mkdir()
            shutil.copyfile(DESKTOP / "macos" / directory / "InfoPlist.strings",
                            resources / directory / "InfoPlist.strings")
        for file in UI_FILES:
            shutil.copyfile(DESKTOP / "ui" / file, resources / "ui" / file)
        originals = {}
        for rid in CPUS.values():
            run("dotnet", "publish", PROJECT, "-c", "Release", "-r", rid,
                "--self-contained", "true", "-o", stage / rid)
            originals[rid] = stage / rid / executable.name
            require(originals[rid].is_file(), f"Missing apphost for {rid}")
            require(not any(p.suffix in {".dll", ".dylib", ".json"} for p in (stage / rid).iterdir()),
                    "Expected a self-contained executable")
        include_licenses(resources, "osx-arm64")
        if native:
            run("xcrun", "lipo", "-create", *originals.values(), "-output", executable)
            executable.chmod(0o755)
            run("codesign", "--force", "--sign", "-", "--entitlements", ENTITLEMENTS, app)
            run("codesign", "--verify", "--strict", "--all-architectures", app)
        else:
            run(rc, "-C", "/dev/null", "macho-universal-create", "-o", executable, *originals.values())
            executable.chmod(0o755)
            # rcodesign parses a leading "C:" as a path scope on Windows.
            run(rc, "-C", "/dev/null", "sign", "--timestamp-url", "none",
                "--entitlements-xml-file", ENTITLEMENTS.name, app)
        check_app(app, originals)
        if sys.platform == "darwin":
            run(executable, "--smoke-test")
        package(app, stage / name)
        (stage / name).replace(output / name)
    print("Created", output / name)


if __name__ == "__main__":
    build()
