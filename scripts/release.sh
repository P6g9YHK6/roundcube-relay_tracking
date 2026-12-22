#!/usr/bin/env bash
# Cuts a release from main: sets the version in relay_tracking.php, adds the release's section on top of
# CHANGELOG.md, commits both, tags X.Y.Z and pushes. The tag does the rest: ci.yml checks it
# (scripts/check-release.sh), release.yml makes the GitHub Release, Packagist picks the tag up, site.yml republishes
# the website.
#
#   scripts/release.sh          next version from the commit types (cliff.toml)
#   scripts/release.sh minor    force a major, minor or patch bump
#   scripts/release.sh 2.9.0    exact version
#
# Needs uv (git-cliff runs through uvx) and an authenticated gh.
set -euo pipefail

die() { echo "release: $*" >&2; exit 1; }
cliff() { uvx -q git-cliff@2.14.2 "$@"; }

cd "$(git rev-parse --show-toplevel)"
repo=$(git remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')

[ "$(git branch --show-current)" = main ] || die "releases are cut from main"
[ -z "$(git status --porcelain)" ] || die "working tree isn't clean"
git fetch -q origin main --tags
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || die "main isn't in sync with origin/main, pull or push first"

case "${1:-}" in
    "") version=$(cliff --bumped-version) ;;
    major|minor|patch) version=$(cliff --bumped-version --bump "$1") ;;
    *) version=${1#v} ;;
esac
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "'$version' isn't an X.Y.Z version"
git rev-parse -q --verify "refs/tags/$version" >/dev/null && die "$version already exists"

# The tag ships whatever HEAD is, so ci has to have passed on it, not just on some earlier commit
sha=$(git rev-parse HEAD)
run_for_sha() {
    gh run list -R "$repo" --workflow ci.yml --commit "$sha" --json databaseId,status,conclusion \
        -q '[.[] | select(.conclusion != "skipped")][0] | "\(.databaseId) \(.status) \(.conclusion)"'
}
ci=$(run_for_sha)
# a commit that only touched docs has no run of its own (paths-ignore): start one on main and wait for it
if [ -z "$ci" ] || [ "$ci" = "null null null" ]; then
    echo "ci hasn't run on ${sha:0:7}, starting it"
    gh workflow run ci.yml -R "$repo" --ref main
    ci=""
    for _ in $(seq 1 30); do
        ci=$(run_for_sha)
        [ -n "$ci" ] && [ "$ci" != "null null null" ] && break
        ci=""
        sleep 5
    done
    [ -n "$ci" ] || die "the ci run for ${sha:0:7} never showed up"
fi
read -r run status conclusion <<< "$ci"
if [ "$status" != completed ]; then
    echo "Waiting for ci on ${sha:0:7}"
    gh run watch -R "$repo" "$run" --exit-status >/dev/null || die "ci failed on ${sha:0:7}"
    conclusion=$(gh run view -R "$repo" "$run" --json conclusion -q .conclusion)
fi
[ "$conclusion" = success ] || die "ci on ${sha:0:7} is '$conclusion'"

section=$(cliff --unreleased --tag "$version" --strip header)
echo "Releasing $version (last release: $(git describe --tags --abbrev=0 2>/dev/null || echo none))"
echo
echo "$section"
echo
read -rp "Push $version? [y/N] " answer
[ "$answer" = y ] || die "aborted, nothing changed"

sed -i -E "s/('version' => ')[0-9.]+(')/\1$version\2/" relay_tracking.php
# the new section goes under the "# Changelog" title, above the releases written by hand
{ head -n 2 CHANGELOG.md; echo "$section"; echo; tail -n +3 CHANGELOG.md; } > CHANGELOG.md.new
mv CHANGELOG.md.new CHANGELOG.md
[ -x node_modules/.bin/prettier ] || npm ci --no-audit --no-fund >/dev/null
npx prettier --write CHANGELOG.md >/dev/null
scripts/check-release.sh "$version" --local || die "the release check failed, nothing pushed (git checkout . to undo)"

git add relay_tracking.php CHANGELOG.md
git commit -q -m "release: $version"
git tag -a "$version" -m "$version"
# atomic so a rejected main push doesn't leave a tag on origin pointing at a commit that never landed
git push -q --atomic origin main "$version"
echo "Pushed $version: https://github.com/$repo/actions"
