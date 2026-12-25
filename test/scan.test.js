import test from 'node:test';
import assert from 'node:assert/strict';
import { scan, parsePaths } from '../scan.js';

const rules = paths => scan(paths).findings.map(f => f.rule);

test('accept ordinary names, dotfiles, internal spaces and near matches', () => {
  const names = ['.github/workflows/test.yml', '.env.example', 'day 10/a.c', 'COM10', 'lpt0', 'auxiliary', 'घर/notes.md'];
  assert.deepEqual(scan(names), {checked: names.length, findings: []});
});

test('one trailing-space directory gets one finding for both children', () => {
  const {checked, findings} = scan(['day 10 /a.c', 'day 10 /b.c', 'day 10 /a.c']);
  assert.equal(checked, 2);
  assert.deepEqual(findings.map(f => [f.rule, ...f.paths]), [['trailing', 'day 10 ']]);
});

test('device names include superscript digits, extensions and directories', () => {
  for (const name of ['CoN.txt', 'PRN', 'aux /file', 'NUL.tar.gz', 'LPT¹', 'com9', 'COM².md', 'conout$', 'aux .log']) {
    assert.ok(rules([name]).includes('device'), name);
  }
});

test('detect forbidden punctuation and control bytes', () => {
  for (const char of '<>:"\\|?*\n\t\x01') assert.deepEqual(rules(['x' + char + 'y']), ['invalid-char']);
});

test('compare directory prefixes even with different leaf names', () => {
  const input = ['src/js/a.js', 'Src/css/b.css', 'SRC/data.json'];
  const out = scan(input);
  assert.deepEqual(out.findings.map(f => f.paths), [['SRC', 'Src', 'src']]);
  assert.deepEqual(out, scan(input.reverse()));
});

test('distinguish files that shadow a directory', () => {
  assert.deepEqual(rules(['Guide', 'guide/index.md']), ['file-directory']);
});

test('fold case, NFC and trailing dots for likely collisions', () => {
  assert.deepEqual(rules(['café', 'CAFE\u0301']), ['collision']);
  assert.deepEqual(rules(['A.', 'a']), ['trailing', 'collision']);
});

test('length checks use UTF-16 units per component', () => {
  assert.deepEqual(rules(['a'.repeat(255) + '/' + 'b'.repeat(255)]), []);
  assert.deepEqual(rules(['😀'.repeat(128)]), ['long-name']);
});

test('reject malformed input and preserve initial U+FEFF', () => {
  assert.deepEqual(parsePaths(Buffer.from('')), []);
  assert.deepEqual(parsePaths(Buffer.from('\ufeffx\0a\nb\0')), ['\ufeffx', 'a\nb']);
  assert.throws(() => parsePaths(Buffer.from('oops')));
  assert.throws(() => parsePaths(Buffer.from([255, 0])));
  for (const path of ['', '../up', './abc', '/foo', 'x//b', 'a\0b']) assert.throws(() => scan([path]));
  assert.throws(() => scan(['a', 'a/b']));
});
