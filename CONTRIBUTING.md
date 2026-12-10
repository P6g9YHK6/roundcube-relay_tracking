# Contributing

Bug reports, ideas and pull requests are welcome. For anything bigger than a small fix, open an issue first so we can
agree on the approach. Support for another relay is welcome too: see [Relays](README.md#relays) for what a driver
needs.

## Running it

Install the plugin into a test Roundcube as described in [Installation](README.md#installation). Self tracking works
without any relay, which is the quickest way to see the tracking box.

## Before opening a pull request

Everything CI runs lives in `tests/` and runs on its own, see [Tests](README.md#tests). The quick ones:

```bash
php tests/php/plugin_test.php
tests/collector/collector_test.sh
node --check relay_tracking.js
npx --yes prettier@3.3.3 --check .
```

CI also lints the PHP on 7.3 to 8.4, tests the SQL schemas on every supported database, runs the JS tests with jsdom
and runs actionlint.

## Releases

1. Add the changes to `CHANGELOG.md`
2. Tag the version (e.g. `2.4.1`); Packagist picks the tag up

## Style

- Match the surrounding code; `.prettierrc.json` covers JS, YAML and Markdown
- Keep pull requests focused on one thing
- Contributions are under the [GPL-3.0-or-later](LICENSE), same as the rest of the project
