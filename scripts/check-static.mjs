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
for (const file of [...jsFiles, 'background.js', 'options.js', 'popup.js']) {
  run(process.execPath, ['--check', file], `syntax check ${file}`);
}
for (const file of ['tools/mock_compass.py', 'tools/preview_server.py', 'tools/firefox_probe.py', 'tools/marionette.py']) {
  run('python3', ['-m', 'py_compile', file], `python syntax check ${file}`);
}
run('python3', ['dupcheck.py'], 'duplicate global check');
run('git', ['diff', '--check'], 'git diff whitespace check');
console.log(`STATIC_OK (${scripts.length} content scripts, ${jsFiles.length} JS files)`);
