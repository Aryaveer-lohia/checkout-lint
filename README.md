# checkout-lint

Catch Git paths that can prevent a Windows checkout or collide on a case-insensitive filesystem. Run it in a pre-commit check, a Linux CI job or a bare clone. Requires Git and Node.js 20 or later. No package installation, runtime dependencies or network calls by the scanner.

## Why this exists

A C exercise repository had 99 tracked files. Two lived in a folder called `day 10 ` with a space after the zero. A normal directory listing made the mistake easy to miss. Scanning the Git tree identified the shared directory once.

```text
[trailing] "day 10 "
  Remove trailing spaces and dots from this name.
Paths checked: 99 | Findings: 1
```

A [regression test](test/scan.test.js) reproduces it with two path strings. You can run the test even if your OS cannot create that folder.

## Try it

```sh
git clone https://github.com/Aryaveer-lohia/checkout-lint.git
node checkout-lint/cli.js --repo checkout-lint
```

This scans the tool itself. To inspect a different repository, replace the value after `--repo` with its local path. For ongoing use, keep the tool alongside your projects.

### When a working copy is impossible

Clone only the Git repository. Replace the example URL with the repository you want to diagnose.

```sh
git clone --bare --depth=1 https://github.com/Aryaveer-lohia/checkout-lint.git example.git
node checkout-lint/cli.js --repo example.git --ref HEAD
```

### Check pull requests

Run on Linux so a Windows-only naming problem can be reported before a Windows runner tries to check out the change. In a GitHub Actions workflow with read access to repository contents, use these steps. Pin the tool to a reviewed commit for reproducible builds.

```yaml
steps:
  - uses: actions/checkout@v7
    with:
      persist-credentials: false
  - uses: actions/setup-node@v7
    with:
      node-version: 24
  - uses: Aryaveer-lohia/checkout-lint@v0.1.0
```

The composite action checks `HEAD`. Optional inputs are `repo` (local directory) and `revision` (a fetched tree or commit). It uses Bash and the Node executable on the runner.

## CLI reference

| Command or option | What it checks |
| --- | --- |
| `node cli.js` | Full Git index, including staged changes, even from a subdirectory. Bare repositories use HEAD. |
| `--repo DIR` | Another local Git repository |
| `--ref REV` | A specific tree such as HEAD, ignoring staged changes |
| `--stdin0` | A NUL-terminated UTF-8 file list, e.g. `git ls-files -z \| node cli.js --stdin0` in Bash |
| `--json` | Emit a JSON object with a unique file count and an array of findings |

Exit codes are **0** for no findings, **1** for one or more findings and **2** for input, Git or usage errors. Errors go to stderr. When piping from Git, enable `pipefail` or check Git's exit code separately. An empty stream is a valid empty list.

```json
{"checked":2,"findings":[{"rule":"file-directory","paths":["Guide","guide"],"hint":"Rename the file or the directory so their names differ."}]}
```

## What triggers a finding

| Rule | Example | Suggested fix |
| --- | --- | --- |
| `trailing` | `docs./index.md` | Remove final dots or spaces from each affected component. |
| `device` | `aux.txt`, `COM¹` | Prefix the reserved name, e.g. `_aux.txt`. |
| `invalid-char` | `notes:today.md` | Replace Windows punctuation and control characters. |
| `long-name` | A single component over 255 UTF-16 units | Shorten the component. |
| `collision` | `Lib/a` and `lib/b` | Check both directories and choose one consistent spelling. |
| `file-directory` | File `Guide` and folder `guide/` | Give the file and directory distinct names. |

For a case-only rename on a case-insensitive computer, use a unique temporary name with two `git mv` commands. If both variants already exist, work on a case-sensitive filesystem and compare contents first. The tool never renames files.

## Scope and limitations

The scanner reads path names from Git, without opening tracked files. Reports can include sensitive filenames. Review them before sharing. Only run Git in repositories you trust.

- Names are compared after trimming final ASCII dots and spaces, normalizing to NFC and lowercasing in JavaScript. This approximates several filesystems. It can miss collisions or flag names that coexist on a specific system.
- A finding on a directory applies to its descendants. The count covers unique input paths, including submodule entries. Submodule contents, untracked paths, full checkout path length and OS-specific Git settings are outside the scan.
- Git output is buffered up to 64 MiB. For larger lists, use `--stdin0` with enough memory. Invalid UTF-8 fails the scan.
- See [Microsoft's naming conventions](https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions) for Windows details.

## Development

Run `node --test` from this directory. See [Contributing](CONTRIBUTING.md) for how to reproduce a mismatch and submit a test. The initial implementation and tests were developed with Codex assistance.

[MIT license](LICENSE)
