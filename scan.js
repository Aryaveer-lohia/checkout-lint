// Compare every prefix, so that "Lib/a" and "lib/b" also expose directory drift.
const device = /^(?:aux|con|prn|nul|conin\$|conout\$|(?:com|lpt)[1-9¹²³])$/i;
const forbidden = /[<>:"\\|?*\u0000-\u001f]/;
const trimEnd = name => name.replace(/[ .]+$/u, '');
const fold = name => trimEnd(name).normalize('NFC').toLowerCase();

function checkName(name, emit) {
  if (forbidden.test(name)) {
    emit('invalid-char', 'Replace control characters and Windows punctuation with a hyphen.');
  }
  if (trimEnd(name) !== name) {
    emit('trailing', 'Remove trailing spaces and dots from this name.');
  }
  if (device.test(name.split('.')[0].replace(/ +$/u, ''))) {
    emit('device', 'Prefix this reserved Windows device name with an underscore.');
  }
  if (name.length > 255) {
    emit('long-name', 'Shorten this component to 255 UTF-16 code units or fewer.');
  }
}

export function scan(paths) {
  const names = new Map();
  const groups = new Map();
  const findings = [];
  const unique = [...new Set(paths)].sort();
  for (const path of unique) {
    if (typeof path !== 'string' || path.includes('\0')) throw new Error('Expected Git path strings.');
    const parts = path.split('/');
    let prefix = '';
    let key = '';
    for (const [index, name] of parts.entries()) {
      if (!name || name === '.' || name === '..') throw new Error('Expected repository-relative Git paths.');
      prefix = prefix ? prefix + '/' + name : name;
      key += '/' + fold(name);
      const kind = index === parts.length - 1 ? 'file' : 'directory';
      if (names.has(prefix)) {
        if (names.get(prefix) !== kind) throw new Error('Input contains both a file and a directory at the same path.');
        continue;
      }
      names.set(prefix, kind);
      checkName(name, (rule, hint) => findings.push({rule, paths: [prefix], hint}));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(prefix);
    }
  }
  for (const variants of groups.values()) {
    if (variants.length < 2) continue;
    const mixed = new Set(variants.map(path => names.get(path))).size > 1;
    findings.push({
      rule: mixed ? 'file-directory' : 'collision',
      paths: variants,
      hint: mixed ? 'Rename the file or the directory so their names differ.'
        : 'Use distinct names or consolidate directory spellings. Check contents before renaming.'
    });
  }
  return {checked: unique.length, findings};
}

export function parsePaths(buffer) {
  if (!buffer.length) return [];
  if (buffer.at(-1) !== 0) throw new Error('Expected NUL-terminated input. Use Git with -z.');
  const decoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true});
  return decoder.decode(buffer.subarray(0, -1)).split('\0');
}
