#!/usr/bin/env bash
# The version of a build, from git only (docs/conventions/versioning.md).
# Usage: bash scripts/version.sh          print the version a build would get, or "dev"
#        bash scripts/version.sh exact    print it, and fail unless the tree is clean and HEAD is a v* tag
#        bash scripts/version.sh prod     like exact, and also fail for a pre-release (-rc) tag
# It only reads: it never creates a tag.
set -u

cd "$(dirname "$0")/.." || exit 1
mode="${1:-print}"

version="$(git describe --tags --match 'v*' --dirty 2>/dev/null)" || version="dev"

fail() { echo "VERSION: $1" >&2; exit 1; }

case "$mode" in
  print) ;;
  exact | prod)
    # --porcelain also lists untracked files, which `git describe --dirty` ignores.
    status="$(git status --porcelain)" || fail "git status failed"
    [ -z "$status" ] || fail "the working tree is not clean (uncommitted or untracked files)"
    git describe --tags --match 'v*' --exact-match HEAD >/dev/null 2>&1 ||
      fail "HEAD is not exactly on a release tag (would be: $version)"
    if [ "$mode" = prod ]; then
      case "$version" in
        *-rc*) fail "$version is a release candidate; production runs a final tag only" ;;
      esac
      [[ "$version" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "$version is not a final release tag (vX.Y.Z)"
    fi
    ;;
  *) fail "unknown mode '$mode' (use print, exact, or prod)" ;;
esac

echo "$version"
