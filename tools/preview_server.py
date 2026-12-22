"""Serve BetterCompass+ with the same dummy Compass data as the probes.

Usage:
    python3 tools/preview_server.py
    # open http://127.0.0.1:8765/

This is deliberately a source preview, not a zip/extension install. Every page
load reads the current manifest, content scripts, and timetable.css from disk,
so a new checkout/release is visible on refresh. It has no external dependencies
and binds only to localhost by default.
"""
from __future__ import annotations

import argparse
import json
import mimetypes
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import mock_compass as mock

ROOT = Path(__file__).resolve().parents[1]


def manifest():
    return json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))


PREVIEW_BOOTSTRAP = r"""
// Normal-page shim for the small browser.* surface used by the content scripts.
// The preview server itself supplies the Compass service responses.
window.Compass = { organisationUserId: 1, userId: 1 };
window.wrappedJSObject = window;
window.__previewErrors = [];
window.addEventListener('error', event => window.__previewErrors.push(String(event.error?.stack || event.message || event)));
window.addEventListener('unhandledrejection', event => window.__previewErrors.push('unhandled rejection: ' + String(event.reason?.stack || event.reason)));
const previewStorageKey = 'bcPreviewStorageV1';
let previewSaved = {};
try { previewSaved = JSON.parse(localStorage.getItem(previewStorageKey) || '{}') || {}; } catch {}
const previewValues = new Map([
  ['prefs', { enabled: true, view: 'home', ...(previewSaved.prefs || {}) }],
  ['userId', 1],
  ...Object.entries(previewSaved).filter(([k]) => k !== 'prefs'),
]);
const previewPersist = () => {
  try { localStorage.setItem(previewStorageKey, JSON.stringify(Object.fromEntries(previewValues))); } catch {}
};
const previewManifest = __MANIFEST__;
const previewWeather = {
  current: { temperature_2m: 18, apparent_temperature: 17, relative_humidity_2m: 62,
    weather_code: 1, wind_speed_10m: 8, is_day: 1 },
  current_units: { wind_speed_10m: 'km/h' },
  daily: { weather_code: [1, 2, 61, 0, 0, 2, 1],
    temperature_2m_max: [22, 21, 19, 24, 23, 20, 22],
    temperature_2m_min: [12, 13, 11, 14, 13, 12, 12],
    precipitation_probability_max: [10, 20, 80, 0, 5, 25, 10] },
};
const previewGet = async keys => {
  const all = Object.fromEntries(previewValues);
  if (keys == null) return all;
  if (typeof keys === 'string') return { [keys]: previewValues.get(keys) };
  if (Array.isArray(keys)) return Object.fromEntries(keys.map(k => [k, previewValues.get(k)]));
  return { ...keys, ...Object.fromEntries(Object.keys(keys).map(k => [k, previewValues.get(k) ?? keys[k]])) };
};

// Replicate the host-attribute logic from content/settings.js applySettingsToHost()
function previewApplyGlassSettings() {
  const host = document.getElementById('cct-tt-host');
  if (!host) return;
  const settings = previewValues.get('settings') || { appearance: { liquid: { on: false, mode: 'refraction', blur: 20, overlayOpacity: 30, refraction: 50, lessons: true, rows: true, inner: true, controls: false } } };
  const a = settings.appearance;
  const L = a.liquid, lg = L.on;
  const frostedOn = lg && L.mode === 'frosted';
  const on = (name, v) => host.toggleAttribute(name, !!v);
  on('data-liquid', lg);
  on('data-refract', lg && L.mode === 'refraction' && L.refraction > 0);
  on('data-glass-frosted', frostedOn);
  on('data-glass-lessons', lg && L.lessons);
  on('data-glass-rows', lg && L.rows);
  on('data-glass-inner', lg && L.inner);
  on('data-glass-controls', lg && L.controls);
  // CSS variables
  host.style.setProperty('--lg-blur', L.blur + 'px');
  host.style.setProperty('--lg-a', String(L.overlayOpacity / 100));
  const hex = /^#[0-9a-fA-F]{6}$/.test(L.overlayColor) ? L.overlayColor : null;
  if (hex) host.style.setProperty('--lg-tint', [1,3,5].map(i => parseInt(hex.slice(i, i+2), 16)).join(', '));
  else host.style.removeProperty('--lg-tint');
  // In frosted mode, ensure data-refract-live is NOT present
  if (frostedOn) host.removeAttribute('data-refract-live');
}

window.browser = {
  storage: {
    local: {
      get: previewGet,
      set: async values => {
        for (const [k, v] of Object.entries(values || {})) previewValues.set(k, v);
        previewPersist();
        if (values && values.settings) previewApplyGlassSettings();
      },
      remove: async keys => {
        for (const k of Array.isArray(keys) ? keys : [keys]) previewValues.delete(k);
        previewPersist();
      },
    },
    onChanged: { addListener() {} },
  },
  runtime: {
    getManifest: () => previewManifest,
    getURL: path => '/' + String(path).replace(/^\/+/, ''),
    openOptionsPage: async () => {},
    sendMessage: async message => {
      if (message?.type === 'getStylesheet') {
        try {
          const response = await fetch('/content/timetable.css', { cache: 'no-store' });
          return { ok: response.ok, css: await response.text(), error: response.ok ? undefined : `HTTP ${response.status}` };
        } catch (error) { return { ok: false, error: String(error) }; }
      }
      if (message?.type === 'fetchJson') {
        const url = String(message.url || '');
        if (url.includes('geocoding-api.open-meteo.com')) {
          return { ok: true, data: { results: [{ latitude: -37.81, longitude: 144.96, name: 'Preview', admin1: 'Dummy data' }] } };
        }
        if (url.includes('api.open-meteo.com')) return { ok: true, data: previewWeather };
        try {
          const response = await fetch(url, { cache: 'no-store' });
          return { ok: response.ok, data: await response.json(), error: response.ok ? undefined : `HTTP ${response.status}` };
        } catch (error) { return { ok: false, error: String(error) }; }
      }
      if (message?.type === 'fetchImage') return { ok: false, error: 'Remote images are disabled in the local preview.' };
      if (message?.type === 'openOptions') return { ok: true };
      return { ok: false, error: `Preview does not implement ${message?.type || 'that message'}` };
    },
  },
};
previewApplyGlassSettings();
console.info('[BetterCompass+ preview] current source, dummy Compass data');
"""


class PreviewHandler(mock.Handler):
    """Mock Compass API plus the current extension source files."""

    def _bytes(self, body, content_type):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _source(self, path):
        # Only serve the extension's own content scripts/styles, never arbitrary
        # files or paths containing traversal components.
        relative = path.lstrip("/")
        target = (ROOT / relative).resolve()
        if ROOT not in target.parents or ".." in Path(relative).parts:
            self.send_error(403)
            return
        if not target.is_file() or target.suffix not in {".js", ".css", ".json"}:
            self.send_error(404)
            return
        content_type = mimetypes.guess_type(target.name)[0] or "text/plain"
        self._bytes(target.read_bytes(), content_type + "; charset=utf-8")

    def _preview_page(self):
        current = manifest()
        scripts = current["content_scripts"][0]["js"]
        bootstrap = PREVIEW_BOOTSTRAP.replace("__MANIFEST__", json.dumps(current))
        tags = [f'<script>{bootstrap}</script>']
        tags.extend(f'<script src="/{name}?preview=1"></script>' for name in scripts)
        note = (
            '<div style="position:fixed;right:12px;bottom:12px;z-index:0;'
            'padding:5px 9px;border-radius:6px;background:#111827cc;color:white;'
            'font:11px system-ui">dummy Compass data · source preview · v'
            + current["version"] + "</div>"
        )
        page = mock.PAGE.replace("<title>Compass</title>", f"<title>BetterCompass+ preview · v{current['version']}</title>")
        page = page.replace("</body>", note + "\n" + "\n".join(tags) + "\n</body>")
        self._bytes(page.encode("utf-8"), "text/html; charset=utf-8")

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in {"/", "/index.html", "/preview", "/preview.html"}:
            self._preview_page()
            return
        if path == "/manifest.json" or path.startswith("/content/"):
            self._source(path)
            return
        super().do_GET()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1", help="bind address (default: localhost only)")
    parser.add_argument("--port", type=int, default=8765, help="HTTP port (default: 8765)")
    parser.add_argument("--delay-ms", type=int, default=0, help="delay every Compass service answer (error/loading states)")
    parser.add_argument("--fail-path", action="append", default=[], help="return HTTP 503 for a service path containing this text; repeatable")
    parser.add_argument("--signed-out", action="store_true", help="return HTTP 401 for every Compass service call")
    parser.add_argument("--today", default="", help="freeze mock data dates to YYYY-MM-DD (deterministic screenshots)")
    args = parser.parse_args()
    mock.MOCK_TODAY = args.today
    server = ThreadingHTTPServer((args.host, args.port), PreviewHandler)
    server.daemon_threads = True
    server.delay_ms = max(0, args.delay_ms)
    server.fail_paths = tuple(args.fail_path)
    server.signed_out = bool(args.signed_out)
    print(f"BetterCompass+ source preview: http://{args.host}:{args.port}/", flush=True)
    print("Dummy Compass API + current content files; refresh after a release/checkout.", flush=True)
    if server.delay_ms or server.fail_paths or server.signed_out:
        print(f"Test modes: delay={server.delay_ms}ms fail={list(server.fail_paths)} signed_out={server.signed_out}", flush=True)
    print("Press Ctrl-C to stop.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping preview.", flush=True)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
