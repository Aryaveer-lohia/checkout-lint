# Contributing

A useful report starts with the smallest set of paths that reproduces the problem. Use fictional names and omit private files, credentials and repository URLs.

## Reproduce a report

With Git and Node.js 20 or later, run these commands from the project root.

```sh
node --test
node cli.js --ref HEAD
```

To check names your OS cannot create, call the scanner directly.

```sh
node --input-type=module -e "import {scan} from './scan.js'; console.log(scan(['Lib/a', 'lib/b']))"
```

Include the OS, filesystem if known, Git version, Node version, observed result and expected result. For platform-specific behavior, link to documentation or describe a reproducible checkout in a disposable directory.

## Propose a change

1. Add a small failing case to `test/scan.test.js` or `test/cli.test.js`. Include a nearby valid name to guard against false positives.
2. Keep the scanner read-only, deterministic and free of runtime dependencies. Preserve exit codes and JSON keys or explain a compatibility change.
3. Run the tests, update rule examples and include before/after results in the pull request.

Maintainers should review CI on Linux, macOS and Windows before tagging a version. Check the action example against the tag and describe behavior changes and limitations in release notes.
