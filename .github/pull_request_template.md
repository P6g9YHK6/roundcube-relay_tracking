## What and why

<!-- What does this change, and what problem does it fix? Link the issue if there is one. -->

## Checklist

- [ ] `php tests/php/plugin_test.php`, `tests/collector/collector_test.sh` and `tests/consistency_test.sh` pass
- [ ] `npx prettier --check .` passes (after `npm ci`)
- [ ] `node tests/js/box_test.js` and `node tests/browser/box_page_test.mjs` pass (if the box changed)
- [ ] Tests added for new behaviour
- [ ] Commit messages start with a type (`feat:`, `fix:`, `docs:`...), see CONTRIBUTING.md
- [ ] README updated (if behaviour or settings changed)
