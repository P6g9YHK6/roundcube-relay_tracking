#!/usr/bin/env bash
# Release check, run by ci.yml on every version tag and by scripts/release.sh before it pushes: the tag, the version
# in relay_tracking.php and the top of CHANGELOG.md agree, the version went up, and (in CI) the tag is on main.
#   scripts/check-release.sh <version> [--local]
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
v=${1:?usage: check-release.sh <version> [--local]}
local=${2:-}
fail=0
check(){ if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1"; echo "     expected: $2"; echo "     got:      $3"; fail=$((fail + 1)); fi; }

check 'the version is X.Y.Z' 1 "$([[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] && echo 1 || echo 0)"
check 'relay_tracking.php has the version' "$v" "$(grep -oP "'version' => '\K[0-9.]+" relay_tracking.php)"
check 'CHANGELOG.md starts with the version' "$v" "$(grep -m1 -oP '^## \K[0-9.]+(?= \()' CHANGELOG.md)"
check 'the CHANGELOG section is not empty' 1 "$(awk -v v="$v" '$0 ~ "^## "v" " {p=1; next} /^## / {p=0} p && /^- / {n++} END {print (n > 0)}' CHANGELOG.md)"

# the previous version tag (not this one) must be lower
prev=$(git tag -l '[0-9]*.[0-9]*.[0-9]*' | grep -vx "$v" | sort -V | tail -n1)
if [ -n "$prev" ]; then
  check "the version went up from $prev" "$v" "$(printf '%s\n%s\n' "$prev" "$v" | sort -V | tail -n1)"
fi

if [ "$local" != --local ]; then
  git fetch -q origin main 2>/dev/null
  check 'the tag is on main' 1 "$(git merge-base --is-ancestor "$v^{commit}" origin/main 2>/dev/null && echo 1 || echo 0)"
fi

[ "$fail" = 0 ] && echo "all passed" || echo "$fail failed"
exit $(( fail > 0 ))
