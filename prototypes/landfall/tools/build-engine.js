#!/usr/bin/env node
'use strict';
/**
 * Build the Tumult engine bundle that Landfall plays on.
 *
 *   node prototypes/landfall/tools/build-engine.js           write game/tumult-engine.js
 *   node prototypes/landfall/tools/build-engine.js --check   exit 1 if the file on disk is not what would be written
 *
 * The bundle is the files of the "engine" list in src/manifest.json, in that order, each one unmodified, in
 * one file. Loading it defines the global `T` as tools/load.js does:
 *
 *   <script src="tumult-engine.js"></script>     a page:   window.T
 *   const T = require('./tumult-engine.js');     Node:     global.T (also returned)
 *   importScripts('tumult-engine.js');           a worker: self.T
 *
 * Every source file ends `})(typeof window !== 'undefined' ? (window.T = window.T || {}) : (global.T = global.T || {}))`.
 * A page has `window` and Node has `global`; a worker has neither, so the bundle's first line makes `global`
 * name the worker's own scope. Nothing else is added but a header, a banner before each file and one last
 * line that hands T to `require`.
 *
 * Zero dependencies. The output depends only on the sources and the commit they are at.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(__dirname, '..', 'game', 'tumult-engine.js');

function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch (e) {
    return '';
  }
}

function bundle() {
  const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const commit = git(['rev-parse', '--short', 'HEAD']) || 'unknown';
  // the commit that last changed the sources: it stays the same while HEAD moves on for other reasons
  const srcCommit = git(['log', '-1', '--format=%h', '--', 'src']) || 'unknown';
  // the engine sources as they are on disk may be ahead of the commit: say so rather than name the wrong one
  const dirty = git(['status', '--porcelain', '--', 'src']) ? ' + uncommitted changes under src/' : '';
  const files = manifest.engine;
  const header = [
    '/* ============================================================================',
    '   TUMULT ENGINE BUNDLE for Tumult: Landfall. GENERATED FILE, DO NOT EDIT.',
    '   Written by prototypes/landfall/tools/build-engine.js; run it again after any change under src/.',
    '',
    `   Source commit: ${commit}${dirty} (HEAD when built; src/ last changed in ${srcCommit})`,
    `   Tumult version: ${pkg.version}`,
    `   Contents: the ${files.length} files of the "engine" list in src/manifest.json, in order, unmodified:`,
    ...files.map((f) => '     src/' + f),
    '',
    '   Loading it defines the global T (data, rules, AI, run layer; no UI, no DOM) exactly as',
    '   tools/load.js does: window.T on a page, global.T in Node (require returns it), self.T in a worker.',
    '   ========================================================================== */',
    '// a worker has neither `window` nor `global`, which the sources reach T through: there, `global` names its scope',
    "if (typeof window === 'undefined' && typeof global === 'undefined') globalThis.global = globalThis;",
    '',
  ].join('\n');
  const body = files
    .map((rel) => `\n/* ───── src/${rel} ───── */\n` + fs.readFileSync(path.join(SRC, rel), 'utf8'))
    .join('\n');
  const footer = [
    '',
    '/* ───── end of the sources ───── */',
    "if (typeof module !== 'undefined' && module.exports) module.exports = (typeof window !== 'undefined' ? window : global).T;",
    '',
  ].join('\n');
  return { text: header + body + footer, commit, dirty, files };
}

function main() {
  const check = process.argv.includes('--check');
  const b = bundle();
  const kb = (Buffer.byteLength(b.text) / 1024).toFixed(0);
  const rel = path.relative(ROOT, OUT).split(path.sep).join('/');
  if (check) {
    // current means the same sources: the line naming the commit moves with every commit, whatever it touched
    const body = (t) => t.replace(/^ {3}Source commit: .*$/m, '');
    const same = fs.existsSync(OUT) && body(fs.readFileSync(OUT, 'utf8')) === body(b.text);
    console.log(`${same ? 'current' : 'STALE'} ${rel} (${kb} KB, ${b.files.length} files, commit ${b.commit}${b.dirty})`);
    process.exit(same ? 0 : 1);
  }
  // compile it once before writing: a syntax error in the concatenation should fail here, not in the game
  new (require('vm').Script)(b.text, { filename: 'tumult-engine.js' });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  // written beside it and moved into place, so a script loading the bundle never reads half of it
  const tmp = OUT + '.tmp' + process.pid;
  fs.writeFileSync(tmp, b.text);
  fs.renameSync(tmp, OUT);
  console.log(
    `built ${rel}: ${Buffer.byteLength(b.text)} bytes (${kb} KB), ${b.text.split('\n').length} lines, ` +
      `${b.files.length} files, commit ${b.commit}${b.dirty}`,
  );
}

if (require.main === module) main();
module.exports = { bundle, OUT };
