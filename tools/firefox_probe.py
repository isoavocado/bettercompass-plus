#!/usr/bin/env python3
"""Drive Complus inside real Firefox and report what the interface does.

The harness:
  1. copies the extension to a temporary build and adds the local mock host to
     the manifest, so it can run on http://127.0.0.1 without the real Compass;
  2. serves a mock Compass page (and a few JSON API answers) from a local server;
  3. starts Firefox with its Marionette port open and installs the extension as
     a temporary add-on;
  4. runs the probes in tools/probes/*.js inside that page and writes a JSON
     report plus screenshots into the output folder.

The extension's own files are never modified: the manifest is patched in the
temporary copy only.

Usage:
    python3 tools/firefox_probe.py                    # every probe
    python3 tools/firefox_probe.py --probe glass      # just one
    python3 tools/firefox_probe.py --out tools/out    # where to put the report
"""

import argparse
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from marionette import Marionette, MarionetteError        # noqa: E402
from mock_compass import MockCompass                     # noqa: E402

FIREFOX = os.environ.get("FIREFOX_BIN") or shutil.which("firefox") or "/usr/bin/firefox"
EXTENSION_ID = "complus@isoavocado.github.io"

# Runs in Firefox's own (chrome) context: grants the extension the host
# permission it needs, so its content script is injected into the mock page.
GRANT_HOST_PERMISSION = """
const [id, origin] = arguments;
const done = arguments[arguments.length - 1];
(async () => {
  try {
    const { ExtensionPermissions } = ChromeUtils.importESModule(
      "resource://gre/modules/ExtensionPermissions.sys.mjs");
    await ExtensionPermissions.add(id, { permissions: [], origins: [origin] });
    const held = await ExtensionPermissions.get(id);
    done({ granted: true, origins: (held && held.origins) || [] });
  } catch (err) {
    done({ granted: false, error: String(err && err.message ? err.message : err) });
  }
})();
"""


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def build_extension(repo, origin, workdir):
    """Copy the extension and let it run on the mock host."""
    build = workdir / "extension"
    build.mkdir(parents=True, exist_ok=True)
    for name in ("content", "icons", "manifest.json", "background.js", "endpoint.js",
                 "popup.html", "popup.js", "options.html", "options.js", "options.css"):
        source = repo / name
        if source.is_dir():
            shutil.copytree(source, build / name, dirs_exist_ok=True)
        elif source.exists():
            shutil.copy2(source, build / name)

    manifest = json.loads((build / "manifest.json").read_text())
    pattern = origin + "/*"
    for entry in manifest.get("content_scripts", []):
        if pattern not in entry.get("matches", []):
            entry.setdefault("matches", []).append(pattern)
    if pattern not in manifest.get("host_permissions", []):
        manifest.setdefault("host_permissions", []).append(pattern)
    (build / "manifest.json").write_text(json.dumps(manifest, indent=2))
    return build


# Runs in the page: puts a small stand-in for the browser extension APIs in
# place, then runs the real content scripts, in the order the manifest lists
# them, exactly as the browser would.
INJECT = """
const [source, origin, userId, signedOut, demoMode] = arguments;
// How this run was set up. A probe that only makes sense in one mode (signed out,
// restrictive CSP, demo data) reads this and skips itself in the others, so a
// pass/fail in the report always means something.
window.__cctMode = { signedOut: !!signedOut, demoMode: !!demoMode, enabled: !!arguments[5],
                     restrictCsp: !!arguments[6], origin };
const store = { settings: { advanced: { demo: !!demoMode } }, prefs: { enabled: !!arguments[5], view: 'home' } };
const listeners = [];
const browserShim = {
  storage: {
    local: {
      async get(keys) {
        if (keys == null || keys === undefined) return Object.assign({}, store);
        const list = Array.isArray(keys) ? keys : [keys];
        const out = {};
        for (const key of list) if (key in store) out[key] = store[key];
        return out;
      },
      async set(items) {
        const changes = {};
        for (const key of Object.keys(items)) {
          changes[key] = { oldValue: store[key], newValue: items[key] };
          store[key] = items[key];
        }
        for (const fn of listeners) { try { fn(changes, 'local'); } catch (err) {} }
      },
      async remove(keys) {
        const list = Array.isArray(keys) ? keys : [keys];
        for (const key of list) delete store[key];
      },
      async clear() { for (const key of Object.keys(store)) delete store[key]; },
    },
    onChanged: { addListener(fn) { listeners.push(fn); } },
  },
  runtime: {
    getURL(path) { return origin + '/__cct/' + path; },
    getManifest() { return { version: '0.0.0-probe' }; },
    async sendMessage(message) {
      // This is a privileged background response, not a fetch from the page.
      // The real background reads the packaged resource even under a strict CSP.
      if (message?.type === 'getStylesheet') {
        return { ok: true, css: document.getElementById('cct-probe-css')?.textContent || '' };
      }
      return null;
    },
  },
};
Object.defineProperty(window, 'browser', { value: browserShim, configurable: true, writable: true });
// Compass puts the signed-in user here; the probe can leave it out to act as a
// visitor who has been logged out.
if (userId) window.wrappedJSObject = { Compass: { organisationUserId: userId } };
// A Compass whose session has ended answers its services with 401.
if (signedOut) {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = String(input && input.url ? input.url : input || '');
    if (/\\/Services\\//i.test(url)) {
      return new Response('signed out', { status: 401, headers: { 'Content-Type': 'text/plain' } });
    }
    return realFetch(input, init);
  };
}
// Collect runtime errors so a probe can assert that a page rendered cleanly.
// Installed before the content scripts run, or it would miss their errors.
window.__cctErrors = [];
window.addEventListener('error', e => {
  window.__cctErrors.push(String(e && e.message ? e.message : e));
});
window.addEventListener('unhandledrejection', e => {
  const r = e && e.reason;
  window.__cctErrors.push('unhandled rejection: ' + String(r && r.message ? r.message : r));
});
try {
  (0, eval)(source);
} catch (err) {
  window.__cctInjectError = String(err && err.stack ? err.stack : err).slice(0, 900);
}
return { injected: true, error: window.__cctInjectError || null };
"""


def content_script_source(repo):
    """Every content script, in the order the manifest lists them, as one file.

    They share one global scope in the browser, so they are joined here too:
    that way a name used twice is a real error, exactly as it would be in Firefox.
    """
    manifest = json.loads((repo / "manifest.json").read_text())
    parts = []
    for entry in manifest.get("content_scripts", []):
        for name in entry.get("js", []):
            path = repo / name
            if path.exists():
                parts.append(f"/* ---- {name} ---- */\n{path.read_text()}")
    return "\n".join(parts)


def make_profile(workdir, marionette_port):
    profile = workdir / "profile"
    profile.mkdir(parents=True, exist_ok=True)
    prefs = {
        "marionette.port": marionette_port,
        "marionette.enabled": True,
        "browser.shell.checkDefaultBrowser": False,
        "browser.startup.homepage_override.mstone": "ignore",
        "browser.aboutwelcome.enabled": False,
        "datareporting.policy.dataSubmissionEnabled": False,
        "toolkit.telemetry.enabled": False,
        "extensions.update.enabled": False,
        "browser.tabs.remote.autostart": True,
        "dom.disable_beforeunload": True,
        "devtools.console.stdout.content": True,
        "gfx.webrender.all": True,
        "layers.acceleration.disabled": True,
        "ui.prefersReducedMotion": 0,
    }
    lines = [f'user_pref("{key}", {json.dumps(value)});' for key, value in prefs.items()]
    (profile / "user.js").write_text("\n".join(lines) + "\n")
    return profile


def launch_firefox(profile, log_path):
    log = open(log_path, "w")
    process = subprocess.Popen(
        [FIREFOX, "--headless", "--marionette", "--no-remote",
         "--profile", str(profile), "about:blank"],
        stdout=log, stderr=subprocess.STDOUT, env={**os.environ, "MOZ_HEADLESS": "1"})
    return process, log


WAIT_FOR_MOUNT = """
const done = arguments[arguments.length - 1];
const limit = Date.now() + (arguments[0] || 20000);
const start = Date.now();
(function check() {
  const host = document.getElementById('cct-tt-host');
  const root = host && host.shadowRoot;
  if (root && root.querySelector('.appbar') && root.querySelector('.main')) {
    // Unless testing a saved enabled preference, turn custom view on as a person would.
    const shell = root.querySelector('.shell');
    const fab = root.querySelector('.fab');
    if (!arguments[1] && shell && shell.hidden && fab && !fab.hidden) fab.click();
    done({ mounted: true, ms: Date.now() - start, enabled: !(shell && shell.hidden) });
    return;
  }
  if (Date.now() > limit) { done({ mounted: false, ms: Date.now() - start }); return; }
  setTimeout(check, 120);
})();
"""


def run_probe(marionette, name, script, timeout=180):
    started = time.time()
    # a probe whose name starts with "chrome-" runs in Firefox's own context,
    # which is where the browser's extension APIs live
    sandbox = "system" if name.startswith("chrome-") else None
    try:
        result = marionette.execute_async(script, [], sandbox=sandbox)
    except MarionetteError as exc:
        return {"probe": name, "ok": False, "error": str(exc)[:500]}
    return {"probe": name, "ok": True, "seconds": round(time.time() - started, 2),
            "result": result}


# Drives one scene of a full-sweep probe. The probe installs
# window.__cctFullSweepSetup(scene) and returns { scenes: [...] }; the harness then
# calls the setup for each scene and screenshots the result.
SETUP_SCENE = """
const scene = arguments[0];
const done = arguments[arguments.length - 1];
(async () => {
  try {
    if (typeof window.__cctFullSweepSetup !== 'function') {
      done({ error: 'window.__cctFullSweepSetup was not installed by the probe' });
      return;
    }
    const diag = await window.__cctFullSweepSetup(scene);
    done(diag || { ok: true });
  } catch (err) {
    done({ error: String(err && err.stack ? err.stack : err).slice(0, 600) });
  }
})();
"""


def collect_probes(only=None):
    probes = {}
    wanted = None
    if only:
        wanted = {name.strip() for name in only.split(",") if name.strip()}
    for path in sorted((HERE / "probes").glob("*.js")):
        if wanted and path.stem not in wanted:
            continue
        probes[path.stem] = path.read_text()
    return probes


def main():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--repo", default=str(HERE.parent), help="extension folder")
    parser.add_argument("--out", default=str(HERE / "out"), help="report folder")
    parser.add_argument("--probe", default=None, help="run just this probe")
    parser.add_argument("--signed-out", action="store_true",
                        help="act like a Compass whose session has ended (the services answer 401)")
    parser.add_argument("--width", type=int, default=0, help="window width in pixels")
    parser.add_argument("--height", type=int, default=800, help="window height in pixels")
    parser.add_argument("--keep", action="store_true", help="keep the temp build")
    parser.add_argument("--demo-mode", action="store_true", help="enable demo mode (advanced.demo = true)")
    parser.add_argument("--path", default="/", help="mock Compass path to open, e.g. /login.aspx")
    parser.add_argument("--enabled", action="store_true", help="restore a saved enabled preference instead of clicking the toggle")
    parser.add_argument("--restrict-csp", action="store_true",
                        help="serve a CSP that blocks inline styles, like a restrictive login page")
    args = parser.parse_args()

    repo = Path(args.repo).resolve()
    out = Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)

    probes = collect_probes(args.probe)
    if not probes:
        print("no probes found", file=sys.stderr)
        return 2

    workdir = Path(tempfile.mkdtemp(prefix="cct-probe-"))
    css = (repo / "content" / "timetable.css").read_text()
    mock = MockCompass(css=css, restrict_csp=args.restrict_csp).start()
    marionette_port = free_port()
    build = build_extension(repo, mock.origin, workdir)
    profile = make_profile(workdir, marionette_port)
    log_path = out / "firefox.log"
    process, log = launch_firefox(profile, log_path)

    report = {"started": time.time(), "repo": str(repo), "probes": {}}
    try:
        marionette = Marionette(port=marionette_port).connect()
        marionette.new_session()
        marionette.set_timeouts(script=240000, page_load=60000, implicit=5000)
        marionette.navigate(mock.origin + args.path)
        if args.width:
            marionette.set_window_rect(args.width, args.height)
            time.sleep(1.0)
        # The real content scripts, run in the page with a stand-in for the
        # extension APIs. (A temporary install cannot ask for a host
        # permission, so the browser would not inject them on its own.)
        injected = marionette.execute(INJECT, [content_script_source(repo), mock.origin,
                                              4242, bool(args.signed_out), bool(args.demo_mode),
                                              bool(args.enabled), bool(args.restrict_csp)])
        report["inject"] = injected
        mounted = marionette.execute_async(WAIT_FOR_MOUNT, [25000, bool(args.enabled)])
        report["mounted"] = mounted
        if not mounted.get("mounted"):
            print("the extension did not mount", file=sys.stderr)
            print(json.dumps(injected, indent=2), file=sys.stderr)
        for name, script in probes.items():
            print(f"--- probe: {name}", flush=True)
            result = run_probe(marionette, name, script)
            report["probes"][name] = result
            print(json.dumps(result, indent=2)[:4000], flush=True)
            try:
                marionette.screenshot(str(out / f"{name}.png"))
            except MarionetteError:
                pass
            # A probe may declare a list of scenes; each one is set up and screenshotted.
            scenes = result.get("result", {}).get("scenes")
            if scenes:
                scene_results = []
                for scene in scenes:
                    try:
                        diag = marionette.execute_async(SETUP_SCENE, [scene],
                                                        sandbox="system" if name.startswith("chrome-") else None)
                        shot = out / f"{name}-{scene.get('name', 'scene')}.png"
                        try:
                            marionette.screenshot(str(shot))
                        except MarionetteError:
                            shot = None
                        scene_results.append({"scene": scene, "diagnostics": diag,
                                              "shot": str(shot) if shot else None})
                    except MarionetteError as exc:
                        scene_results.append({"scene": scene, "error": str(exc)[:300]})
                report["probes"][name]["scenes"] = scene_results
                print(f"    captured {len(scene_results)} scenes", flush=True)
        marionette.close()
    except Exception as exc:                       # noqa: BLE001 - report, do not crash
        report["fatal"] = f"{type(exc).__name__}: {exc}"
        print(report["fatal"], file=sys.stderr)
    finally:
        process.terminate()
        try:
            process.wait(timeout=15)
        except subprocess.TimeoutExpired:
            process.kill()
        log.close()
        mock.stop()
        if not args.keep:
            shutil.rmtree(workdir, ignore_errors=True)
        else:
            print(f"temp build kept at {workdir}")

    report["finished"] = time.time()
    report_path = out / "report.json"
    report_path.write_text(json.dumps(report, indent=2, default=str))
    print(f"\nreport: {report_path}")
    passed = (report.get("mounted", {}).get("mounted") and not report.get("fatal")
              and all(result.get("result", {}).get("ok") is not False
                      for result in report["probes"].values()))
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
