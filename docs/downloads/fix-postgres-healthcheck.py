#!/usr/bin/env python3
"""Update only the stock PostgreSQL probe in an installed GHCR Compose file."""

import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile


FILE = Path("docker-compose.ghcr.yml")
OLD = "pg_isready -U mikrotik -d mikrotik_manager"
NEW = "pg_isready -h 127.0.0.1 -U mikrotik -d postgres"


def config(path):
    cli = ["docker", "compose"] if shutil.which("docker") else ["docker-compose"]
    result = subprocess.run(
        cli + ["--profile", "*", "-f", str(path), "config", "--format", "json"],
        check=True, stdout=subprocess.PIPE,
    )
    return json.loads(result.stdout)


def temporary_copy(data, suffix):
    # Keep both files on the same filesystem and backups private.
    with tempfile.NamedTemporaryFile(
        dir=FILE.parent, prefix=FILE.name + ".", suffix=suffix, delete=False
    ) as stream:
        path = Path(stream.name)
        try:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        except OSError:
            stream.close()
            path.unlink()
            raise
    return path


def main():
    info = FILE.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or not os.access(FILE, os.W_OK):
        sys.exit("Expected a writable regular file without links.")
    original = FILE.read_bytes()
    expected = config(FILE)
    probe = expected["services"]["postgres"]["healthcheck"]
    if probe.get("test") == ["CMD-SHELL", NEW]:
        print("Already updated. No changes.")
        return
    if probe.get("test") != ["CMD-SHELL", OLD] or probe.get("disable"):
        sys.exit("Custom or disabled PostgreSQL healthcheck. No changes.")

    # Never reserialize YAML. Preserve comments, quoting, variables and line endings.
    pattern = re.compile(
        rb"""(?m)^[ \t]+test:[ \t]*\[[ \t]*["']CMD-SHELL["'][ \t]*,[ \t]*["']"""
        + b"(" + re.escape(OLD.encode()) + b")"
        + rb"""["'][ \t]*\][ \t]*(?:#[^\r\n]*)?\r?$"""
    )
    matches = list(pattern.finditer(original))
    if len(matches) != 1:
        sys.exit("Missing or ambiguous stock healthcheck line. No changes.")
    start, end = matches[0].span(1)
    candidate = temporary_copy(original[:start] + NEW.encode() + original[end:], ".yml")
    try:
        probe["test"] = ["CMD-SHELL", NEW]
        if config(candidate) != expected:
            sys.exit("Unexpected Compose changes. No changes saved.")
        if hasattr(os, "chown"):
            os.chown(candidate, info.st_uid, info.st_gid)
        candidate.chmod(stat.S_IMODE(info.st_mode))
        backup = temporary_copy(original, ".bak")
        print("Backup:", backup)
        latest = FILE.lstat()
        if (not os.path.samestat(info, latest) or latest.st_ctime_ns != info.st_ctime_ns
                or latest.st_mtime_ns != info.st_mtime_ns or FILE.read_bytes() != original):
            sys.exit("File changed during validation. No changes saved.")
        os.replace(candidate, FILE)
        print("Updated services.postgres.healthcheck.test")
    finally:
        if candidate.exists():
            candidate.unlink()


if __name__ == "__main__":
    try:
        main()
    except (OSError, KeyError, TypeError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit("Cannot patch Compose: " + str(error))
