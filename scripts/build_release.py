#!/usr/bin/env python3
"""Build a lean BetterCompass+ release zip.

Only the runtime files, README.md, LICENSE and THIRD_PARTY_NOTICES.md are included.
Tests, scripts, configs, tools, other docs and source styles are left out.

Usage:
    python3 scripts/build_release.py v0.57.0
    python3 scripts/build_release.py v0.57.0 --out ../releases/bettercompass-plus-v0.57.0.zip
    python3 scripts/build_release.py --worktree --out /tmp/bettercompass-plus-dev.zip

With no ref, HEAD is packaged. --worktree packages the files on disk (for
testing uncommitted changes). Version checks compare the tag (when it looks
like vX.Y.Z), manifest.json, package.json and the top changelog entry.
The script will not replace an existing zip unless --force is passed.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import re
import subprocess
import sys
import time
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
ROOT_FILES = {
    "manifest.json",
    "endpoint.js",
    "background.js",
    "popup.html",
    "popup.js",
    "options.html",
    "options.js",
    "options.css",
    "LICENSE",
    "README.md",
    "THIRD_PARTY_NOTICES.md",
}
RUNTIME_DIRS = ("content/", "icons/")


def fail(message: str) -> "NoReturn":
    print(f"release failed: {message}", file=sys.stderr)
    raise SystemExit(1)


def git(*args: str) -> str:
    proc = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True)
    if proc.returncode != 0:
        fail(f"git {' '.join(args)} failed: {proc.stderr.strip()}")
    return proc.stdout


def resolve_commit(ref: str) -> str:
    return git("rev-parse", "--verify", f"{ref}^{{commit}}").strip()


def read_ref_file(commit: str, name: str) -> bytes:
    proc = subprocess.run(["git", "show", f"{commit}:{name}"], cwd=ROOT, capture_output=True)
    if proc.returncode != 0:
        fail(f"missing {name} at {commit}")
    return proc.stdout


def runtime_files(ref: str | None) -> dict[str, bytes]:
    """Return the runtime file map from a git commit or the working tree."""
    names: list[str] = []
    files: dict[str, bytes] = {}
    if ref is not None:
        commit = resolve_commit(ref)
        for name in git("ls-tree", "-r", "--name-only", commit).splitlines():
            if name in ROOT_FILES or name.startswith(RUNTIME_DIRS):
                names.append(name)
        for name in sorted(set(names)):
            files[name] = read_ref_file(commit, name)
        return files

    for name in sorted(ROOT_FILES):
        path = ROOT / name
        if path.is_file():
            files[name] = path.read_bytes()
    for folder in RUNTIME_DIRS:
        base = ROOT / folder.rstrip("/")
        if not base.is_dir():
            continue
        for path in sorted(base.rglob("*")):
            if path.is_file():
                name = path.relative_to(ROOT).as_posix()
                files[name] = path.read_bytes()
    return files


def version_checks(files: dict[str, bytes], ref: str | None) -> str:
    try:
        manifest = json.loads(files["manifest.json"].decode("utf-8"))
    except KeyError:
        fail("manifest.json is missing")
    except json.JSONDecodeError as err:
        fail(f"manifest.json is not valid JSON: {err}")
    version = str(manifest.get("version", "")).strip()
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        fail(f"manifest.json has an invalid version: {version!r}")

    # package.json is development-only and is not in the zip, so read it from the same ref/disk.
    if ref is not None:
        package_raw = read_ref_file(resolve_commit(ref), "package.json")
    else:
        pkg = ROOT / "package.json"
        if not pkg.is_file():
            fail("package.json is missing")
        package_raw = pkg.read_bytes()
    try:
        package = json.loads(package_raw.decode("utf-8"))
    except json.JSONDecodeError as err:
        fail(f"package.json is not valid JSON: {err}")
    if str(package.get("version")) != version:
        fail(f"package.json version {package.get('version')!r} does not match manifest.json {version!r}")

    changelog = files.get("content/changelog.js", b"").decode("utf-8", "replace")
    top = re.search(r"\{\s*v:\s*'([^']+)'", changelog)
    if not top:
        fail("could not find the top entry in content/changelog.js")
    if top.group(1) != version:
        fail(f"top changelog version {top.group(1)!r} does not match manifest.json {version!r}")

    if ref and re.fullmatch(r"v\d+\.\d+\.\d+", ref) and ref[1:] != version:
        fail(f"tag {ref} does not match manifest.json version v{version}")
    return version


def validate(files: dict[str, bytes]) -> None:
    manifest = json.loads(files["manifest.json"].decode("utf-8"))
    required = {
        "manifest.json",
        "background.js",
        "popup.html",
        "popup.js",
        "options.html",
        "options.js",
    }
    required.update(manifest.get("content_scripts", [{}])[0].get("js", []))
    for entry in manifest.get("web_accessible_resources", []):
        required.update(entry.get("resources", []))
    for path in (manifest.get("icons") or {}).values():
        required.add(path)
    for path in ((manifest.get("action") or {}).get("default_icon") or {}).values():
        required.add(path)
    background = manifest.get("background") or {}
    if background.get("service_worker"):
        required.add(background["service_worker"])
    for path in background.get("scripts") or []:
        required.add(path)
    missing = sorted(p for p in required if p not in files)
    if missing:
        fail(f"runtime files missing from package: {', '.join(missing)}")

    for name in files:
        if name not in ROOT_FILES and not name.startswith(RUNTIME_DIRS):
            fail(f"non-runtime file in package: {name}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("ref", nargs="?", help="git ref or tag to build (default: HEAD)")
    parser.add_argument("--worktree", action="store_true", help="package current working tree files instead of a git ref")
    parser.add_argument("--out", help="output zip path (default: ../releases/bettercompass-plus-vVERSION.zip)")
    parser.add_argument("--force", action="store_true", help="replace the output zip if it already exists")
    args = parser.parse_args()
    if args.worktree and args.ref:
        parser.error("pass either a ref or --worktree, not both")

    ref = None if args.worktree else (args.ref or "HEAD")
    files = runtime_files(ref)
    version = version_checks(files, None if args.worktree else args.ref)
    validate(files)

    out = pathlib.Path(args.out).expanduser() if args.out else ROOT.parent / "releases" / f"bettercompass-plus-v{version}.zip"
    if not out.is_absolute():
        out = (pathlib.Path.cwd() / out).resolve()
    if out.exists() and not args.force:
        fail(f"output already exists: {out} (pass --force to replace it)")
    out.parent.mkdir(parents=True, exist_ok=True)

    stamp = time.gmtime(int(git("show", "-s", "--format=%ct", resolve_commit(ref)).strip())) if ref else time.localtime()
    date_time = tuple(stamp[:6])
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name in sorted(files):
            info = zipfile.ZipInfo(name, date_time=date_time)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, files[name])

    size = out.stat().st_size
    print(f"Built {out}")
    print(f"  version {version} from {'working tree' if ref is None else ref}")
    print(f"  {len(files)} files, {size:,} bytes ({size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
