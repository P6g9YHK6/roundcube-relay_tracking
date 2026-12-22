# Contributing

Bug reports, ideas and pull requests are welcome. For anything bigger than a small fix, open an issue first so we can
agree on the approach. Support for another relay is welcome too: see [Relays](README.md#relays) for what a driver
needs. Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Building

There is nothing to build: see [Build](README.md#build) in the README to run it in a test Roundcube and to run the
tests. Self tracking works without any relay, which is the quickest way to see the tracking box.

## Before opening a pull request

```bash
npm ci                                  # test tools: prettier, jsdom, puppeteer-core, axe-core
tests/consistency_test.sh               # must pass
php tests/php/plugin_test.php           # must pass
tests/collector/collector_test.sh       # if you touched the collector or a driver
node tests/js/box_test.js               # if you touched the tracking box
node tests/browser/box_page_test.mjs    # same, in Chrome: keyboard, dark mode, phone width, axe-core
node scripts/site-build.mjs && node tests/browser/site_test.mjs   # if you touched site/
npx prettier --check .                  # must pass
```

The browser test also checks [accessibility](ACCESSIBILITY.md): contrast, names for screen readers and keyboard use.
It needs Chrome or Chromium (`CHROME=/path/to/chrome` if it isn't found). If the box looks different afterwards, run
`node scripts/media/capture.mjs` and commit the new pictures.

CI also lints the PHP on 7.3 to 8.4, runs the endpoint test, tests the SQL schemas on MySQL, PostgreSQL and SQLite,
and runs shellcheck, ruff and actionlint; each job writes its results in the run's summary.

## Commits

A type, then one sentence in sentence case that says what changes, for the user where possible: `feat: Mark the first
opening in the timeline`, `fix: ...`, `docs: ...`. Types: feat, fix, docs, build, ci, test, chore, refactor; `feat!:`
when someone upgrading has to change something. The changelog and the next version come from them.

## Releases

Done by the maintainer with `scripts/release.sh`: it picks the version from the commit types (git-cliff,
[`cliff.toml`](cliff.toml)), sets it in `relay_tracking.php`, adds the section to `CHANGELOG.md`, then tags and pushes.
CI checks the tag (`scripts/check-release.sh`), the release workflow makes the GitHub Release and Packagist picks the
tag up.

## Style

- Match the surrounding code; `.editorconfig` and `.prettierrc.json` cover the basics
- Keep pull requests focused on one thing
- Contributions are under the [GPL-3.0-or-later](LICENSE), same as the rest of the project
