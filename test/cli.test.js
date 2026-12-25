import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';

const cli = fileURLToPath(new URL('../cli.js', import.meta.url));
const run = (args, input = '') => spawnSync(process.execPath, [cli, ...args], {input, encoding: 'utf8'});

test('JSON keeps unusual Git filenames intact', () => {
  const name = 'a\nb\t\u001b[31m\u202efile';
  const res = run(['--stdin0', '--json'], name + '\0');
  assert.equal(res.status, 1);
  assert.doesNotMatch(res.stdout, /[\u001b\u202e]/u);
  assert.equal(JSON.parse(res.stdout).findings[0].paths[0], name);
});

test('print helpful plain text and return 0 for clean trees', () => {
  const result = run(['--stdin0'], 'src/file.js\0');
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Paths checked: 1/);
  assert.match(run(['--stdin0'], 'x. \0').stdout, /Remove trailing/);
  assert.equal(run(['--help']).status, 0);
});

test('return 2 on invalid options and incomplete streams', () => {
  for (const args of [['--bad'], ['--ref=-a'], ['--stdin0', '--ref', 'HEAD'], ['--stdin0']]) {
    const res = run(args, 'file\n');
    assert.equal(res.status, 2);
    assert.equal(res.stdout, '');
    assert.match(res.stderr, /checkout-lint/);
  }
});

test('real Git index, subdirectory, revision and bare clone', t => {
  const dir = mkdtempSync(join(tmpdir(), 'checkout lint '));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const git = (...args) => execFileSync('git', args, {cwd: dir, stdio: 'pipe'});
  git('init', '-b', 'main');
  mkdirSync(join(dir, 'docs'));
  writeFileSync(join(dir, 'read me'), 'hello');
  git('add', 'read me');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgSign=false', 'commit', '-m', 'fixture');
  writeFileSync(join(dir, 'docs', 'guide.md'), 'hello');
  git('add', 'docs');
  writeFileSync(join(dir, 'untracked'), '');
  git('clone', '--bare', '.', 'copy.git');
  for (const [path, args, count] of [
    [dir, [], 2], [join(dir, 'docs'), [], 2], [dir, ['--ref', 'HEAD'], 1],
    [join(dir, 'copy.git'), [], 1], [join(dir, 'copy.git'), ['--ref', 'HEAD'], 1]
  ]) {
    const res = run(['--repo', path, '--json', ...args]);
    assert.equal(res.status, 0, res.stderr);
    assert.deepEqual(JSON.parse(res.stdout), {checked: count, findings: []});
  }
  assert.equal(run(['--repo', dir, '--ref', 'missing']).status, 2);
});
