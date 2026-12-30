#!/usr/bin/env bash
# The gate before the developer tags a release (docs/conventions/versioning.md, section 5).
# Usage: bash scripts/check-release.sh X.Y.Z   (also X.Y.Z-rc.N), or make release-check VERSION=X.Y.Z
# It only reads and reports (it fetches origin/main): it never creates a tag and never pushes.
set -u

cd "$(dirname "$0")/.." || exit 1
v="${1:-}"
if ! [[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-rc\.[0-9]+)?$ ]]; then
  echo "RELEASE: give the version without the leading v: make release-check VERSION=X.Y.Z" >&2
  exit 1
fi

fail=0
err() { echo "RELEASE: $1"; fail=1; }

# 1. Clean tree, untracked files included.
if ! status="$(git status --porcelain)" || [ -n "$status" ]; then
  err "the working tree is not clean (uncommitted or untracked files)"
fi

# 2. On main and equal to origin/main after a fetch.
branch="$(git rev-parse --abbrev-ref HEAD)"
[ "$branch" = "main" ] || err "not on main (current branch: $branch)"
if git fetch -q origin main 2>/dev/null; then
  [ "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)" ] || err "HEAD is not equal to origin/main"
else
  err "could not fetch origin/main"
fi

# 3. The changelog has the section, dated today or earlier.
heading="$(grep -E "^## \[${v//./\\.}\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\$" CHANGELOG.md 2>/dev/null | head -1)"
if [ -z "$heading" ]; then
  err "CHANGELOG.md has no '## [$v] - YYYY-MM-DD' section"
else
  date="${heading##* - }"
  today="$(date +%Y-%m-%d)"
  [[ "$date" > "$today" ]] && err "CHANGELOG.md dates $v in the future ($date)"
fi

# 4. The API contract says the same version.
spec="$(awk '/^info:/{i=1;next} /^[^ ]/{i=0} i && /^  version:/{print $2; exit}' api/openapi.yaml | tr -d "\"'")"
[ "$spec" = "$v" ] || err "api/openapi.yaml info.version is '$spec', not '$v'"

# 5. The tag is free, here and on origin.
git rev-parse -q --verify "refs/tags/v$v" >/dev/null && err "the tag v$v already exists"
remote="$(git ls-remote --tags origin "refs/tags/v$v" 2>/dev/null)" || err "could not read the tags of origin"
[ -z "${remote:-}" ] || err "the tag v$v already exists on origin"

# 6. The merge gate.
echo "RELEASE: running make check ..."
make check || err "make check failed"

if [ "$fail" = 0 ]; then
  echo "RELEASE: v$v may be tagged by the developer."
fi
exit "$fail"
