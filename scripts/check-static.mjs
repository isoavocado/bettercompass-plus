#!/usr/bin/env node
// Static checks used by npm run check and CI.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd, args, label) => {
  try {
    execFileSync(cmd, args, { cwd: root, stdio: 'pipe' });
  } catch (err) {
    const out = `${err.stdout ?? ''}${err.stderr ?? ''}`.trim();
    throw new Error(`${label} failed${out ? `:\n${out}` : ''}`);
  }
};

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (pkg.version !== manifest.version) throw new Error(`package.json version ${pkg.version} does not match manifest.json ${manifest.version}`);
for (const icon of Object.values(manifest.icons ?? {})) {
  if (!fs.existsSync(path.join(root, icon))) throw new Error(`manifest lists missing icon: ${icon}`);
}
for (const icon of Object.values(manifest.action?.default_icon ?? {})) {
  if (!fs.existsSync(path.join(root, icon))) throw new Error(`action lists missing icon: ${icon}`);
}
const background = manifest.background ?? {};
for (const entry of [background.service_worker, ...(background.scripts ?? [])].filter(Boolean)) {
  if (!fs.existsSync(path.join(root, entry))) throw new Error(`manifest lists missing background script: ${entry}`);
}
const scripts = manifest.content_scripts?.[0]?.js ?? [];
if (!scripts.length) throw new Error('manifest has no content scripts');
const seen = new Set();
for (const script of scripts) {
  if (seen.has(script)) throw new Error(`duplicate content script in manifest: ${script}`);
  seen.add(script);
  if (!fs.existsSync(path.join(root, script))) throw new Error(`manifest lists missing script: ${script}`);
}
for (const resource of manifest.web_accessible_resources?.[0]?.resources ?? []) {
  if (!fs.existsSync(path.join(root, resource))) throw new Error(`missing web-accessible resource: ${resource}`);
}
if (!scripts.includes('content/bc-core.js')) throw new Error('content/bc-core.js must run before the other scripts');
if (!scripts.includes('content/timetable.css') && !fs.existsSync(path.join(root, 'content/timetable.css'))) {
  throw new Error('content/timetable.css is missing');
}

const jsFiles = fs.readdirSync(path.join(root, 'content'))
  .filter(f => f.endsWith('.js'))
  .map(f => path.join('content', f));
for (const file of [...jsFiles, 'endpoint.js', 'background.js', 'options.js', 'popup.js']) {
  run(process.execPath, ['--check', file], `syntax check ${file}`);
}
for (const file of ['scripts/build_release.py', 'tools/mock_compass.py', 'tools/preview_server.py', 'tools/firefox_probe.py', 'tools/marionette.py']) {
  run('python3', ['-m', 'py_compile', file], `python syntax check ${file}`);
}
run('python3', ['dupcheck.py'], 'duplicate global check');
run('git', ['diff', '--check'], 'git diff whitespace check');
console.log(`STATIC_OK (${scripts.length} content scripts, ${jsFiles.length} JS files)`);
