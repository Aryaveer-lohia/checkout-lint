#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { parsePaths, scan } from './scan.js';

const help = [
  'checkout-lint [--repo DIR] [--ref REV] [--json]',
  'checkout-lint --stdin0 [--json]',
  '',
  'Inspect the full Git index, including staged changes. Bare clones default to HEAD.',
  '--repo DIR   Use another repository or a bare clone.',
  '--ref REV    Inspect a Git tree such as HEAD instead of the index.',
  '--stdin0     Read NUL-terminated UTF-8 Git paths from stdin.',
  '--json       Emit {checked, findings} on stdout.',
  'Exit status  0 clean, 1 findings, 2 usage, input or Git error.'
].join('\n');

function readPaths({repo, ref, stdin0}) {
  if (stdin0) {
    if (repo !== undefined || ref !== undefined) throw new Error('--stdin0 cannot be combined with --repo or --ref.');
    return readFileSync(0);
  }
  if (ref !== undefined && (!ref || ref.startsWith('-'))) throw new Error('Invalid Git revision.');
  if (repo === '') throw new Error('Expected a repository directory.');
  const git = args => execFileSync('git', args, {
    cwd: repo, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024,
    windowsHide: true, env: {...process.env, GIT_OPTIONAL_LOCKS: '0'}
  });
  try {
    if (ref === undefined && git(['rev-parse', '--is-bare-repository']).toString().trim() === 'true') {
      ref = 'HEAD';
    }
    return ref === undefined
      ? git(['ls-files', '--cached', '--full-name', '-z', '--', ':/'])
      : git(['ls-tree', '--full-tree', '-r', '-z', '--name-only', ref, '--']);
  } catch (error) {
    if (error.code === 'ENOBUFS') throw new Error('Git output exceeded 64 MiB. Try --stdin0.');
    throw new Error('Cannot list Git paths. Check Git, the directory and revision.');
  }
}

// Quote paths, including escape sequences and directional formatting controls.
function safe(text) {
  return text.replace(/[\u007f-\u009f\u2028-\u202e\u2066-\u2069]/gu,
    ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
}

function run() {
  const {values} = parseArgs({options: {
    repo: {type: 'string'}, ref: {type: 'string'}, stdin0: {type: 'boolean'},
    json: {type: 'boolean'}, help: {type: 'boolean', short: 'h'}
  }});
  if (values.help) return console.log(help);
  const result = scan(parsePaths(readPaths(values)));
  if (values.json) {
    console.log(safe(JSON.stringify(result)));
  } else {
    for (const {rule, paths, hint} of result.findings) {
      const list = paths.map(path => safe(JSON.stringify(path))).join(' <> ');
      console.log('[' + rule + '] ' + list + '\n  ' + hint);
    }
    console.log('Paths checked: ' + result.checked + ' | Findings: ' + result.findings.length);
  }
  process.exitCode = result.findings.length ? 1 : 0;
}

try {
  run();
} catch (error) {
  console.error('checkout-lint: ' + safe(JSON.stringify(error.message)));
  process.exitCode = 2;
}
