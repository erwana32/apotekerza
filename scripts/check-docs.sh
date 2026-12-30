#!/usr/bin/env bash
# Checks that the documents match the code. Rules: docs/README.md ("Keeping documents current").
# Usage: bash scripts/check-docs.sh                         (static checks, run by `make check-docs` and `make check`)
#        DOCS_BASE=origin/main bash scripts/check-docs.sh   (also: changed code must come with its document;
#                                                            run by `make check-docs-diff` before a PR;
#                                                            a prompt marked done also needs source/learn.md
#                                                            and CHANGELOG.md)
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DOCS="$ROOT/docs"
SPEC="$ROOT/api/openapi.yaml"
MIGRATIONS="$ROOT/apps/backend/migrations"
INTERNAL="$ROOT/apps/backend/internal"
fail=0

err() { echo "DOCS: $1"; fail=1; }

# ---------- 1. Module status ----------
# Rule: the Status line starts with Planned, In progress, or Stable. A module that
# already has code or migrations is not Planned.
for f in "$DOCS"/modules/*.md; do
  [ -f "$f" ] || continue
  m="$(basename "$f" .md)"
  rel="docs/modules/$m.md"
  line="$(grep -m1 '^- \*\*Status:\*\*' "$f" || true)"
  if [ -z "$line" ]; then
    err "$rel: no '- **Status:**' line"
    continue
  fi
  val="$(printf '%s' "$line" | sed 's/^- \*\*Status:\*\* *//')"
  case "$val" in
    "Planned"*|"In progress"*|"Stable"*) ;;
    *) err "$rel: Status must start with Planned, In progress, or Stable (found: $val)" ;;
  esac
  has_code=0
  [ -d "$INTERNAL/$m" ] && has_code=1
  ls "$MIGRATIONS"/*_"${m}"_*.sql >/dev/null 2>&1 && has_code=1
  case "$val" in
    "Planned"*) [ "$has_code" = 1 ] && err "$rel: Status is Planned but the module already has code or migrations" ;;
  esac
done

# ---------- 2. Every table is documented in its module ----------
# Table prefixes, API paths, and permissions use short module codes (docs/conventions/naming.md, section 2). Early
# migrations created identity_* and masterdata_* tables that a later migration renamed
# (20261203090000), so those two old prefixes are translated before the lookup.
module_of_prefix() {
  case "$1" in
    id) echo identity ;; ms) echo masterdata ;; account) echo finance ;; stock) echo inventory ;;
    purchase) echo purchase ;; pos) echo pos ;; pharmacy) echo pharmacy ;; *) echo "$1" ;;
  esac
}
for t in $(grep -hoE 'CREATE TABLE [a-z_]+' "$MIGRATIONS"/*.sql 2>/dev/null | awk '{print $3}' \
    | sed -e 's/^identity_/id_/' -e 's/^masterdata_/ms_/' | sort -u); do
  m="$(module_of_prefix "${t%%_*}")"
  f="$DOCS/modules/$m.md"
  if [ ! -f "$f" ]; then
    err "table $t: there is no docs/modules/$m.md"
    continue
  fi
  grep -qF "\`$t\`" "$f" || err "table $t is not documented in docs/modules/$m.md (write its name in backticks)"
done

# ---------- 3. Every x-permission is documented in its module ----------
for p in $(grep -oE 'x-permission: [a-z_.]+' "$SPEC" 2>/dev/null | awk '{print $2}' | sort -u); do
  m="$(module_of_prefix "${p%%.*}")"
  [ "$m" = "platform" ] && continue
  f="$DOCS/modules/$m.md"
  if [ ! -f "$f" ]; then
    err "permission $p: there is no docs/modules/$m.md"
    continue
  fi
  r="${p%.*}"
  a="${p##*.}"
  esc_r="${r//./\\.}"
  # Accept the full name or the shorthand `module.resource.read|write`.
  if ! grep -qF "$p" "$f" && ! grep -qE "${esc_r}\.[a-z|]*${a}" "$f"; then
    err "permission $p is not documented in docs/modules/$m.md"
  fi
done

# ---------- 4. Every operationId is documented in its module ----------
while read -r op path; do
  [ -z "$op" ] && continue
  m="$(printf '%s' "$path" | awk -F/ '{print $4}' | tr -d ':')"
  case "$m" in health|"") continue ;; esac
  m="$(module_of_prefix "$m")"
  f="$DOCS/modules/$m.md"
  if [ ! -f "$f" ]; then
    err "operation $op ($path): there is no docs/modules/$m.md"
    continue
  fi
  grep -qw "$op" "$f" || err "operation $op is not documented in docs/modules/$m.md"
done < <(awk '/^  \/api\/v1\//{path=$1} /operationId:/{print $2, path}' "$SPEC" 2>/dev/null)

# ---------- 5. Every domain error code is documented ----------
for ef in "$INTERNAL"/*/domain/errors.go; do
  [ -f "$ef" ] || continue
  m="$(basename "$(dirname "$(dirname "$ef")")")"
  f="$DOCS/modules/$m.md"
  for c in $(grep -oE '"[A-Z][A-Z0-9]*(_[A-Z0-9]+)+"' "$ef" | tr -d '"' | sort -u); do
    case "$c" in INTERNAL_ERROR|VALIDATION_ERROR) continue ;; esac
    grep -qF "\`$c\`" "$f" 2>/dev/null || err "error code $c ($m) is not in the error table of docs/modules/$m.md"
  done
done

# ---------- 6. Links and paths in the documents resolve ----------
while IFS= read -r md; do
  [ -f "$ROOT/$md" ] || continue
  dir="$(dirname "$ROOT/$md")"
  # Markdown links ](path) relative to the file.
  for l in $(grep -oE '\]\([^)#[:space:]]+' "$ROOT/$md" | sed 's/^\](//'); do
    case "$l" in http*|mailto:*) continue ;; esac
    [ -e "$dir/$l" ] || err "$md: dead link ($l)"
  done
  # `docs/...` paths written in backticks (placeholders such as <module> are skipped).
  for p in $(grep -oE '`docs/[A-Za-z0-9_./-]+`' "$ROOT/$md" | tr -d '`' | sed 's/[.,:]$//'); do
    [ -e "$ROOT/$p" ] || err "$md: \`$p\` does not exist"
  done
done < <(git -C "$ROOT" ls-files '*.md' | grep -v node_modules)

# ---------- 6b. No leftover placeholders ----------
while IFS= read -r md; do
  [ -f "$ROOT/$md" ] || continue
  case "$md" in docs/README.md|AGENTS.md|.opencode/*|scripts/*) continue ;; esac
  grep -nE 'PR #<number>|#<number>|TODO\(docs\)|TBD' "$ROOT/$md" >/dev/null 2>&1 && err "$md: a placeholder is left (PR #<number>, TBD, or TODO(docs))"
done < <(git -C "$ROOT" ls-files '*.md' | grep -v node_modules)

# ---------- 7. The map in docs/README.md ----------
for p in $(grep -oE '^\| `[a-zA-Z0-9_./-]+`' "$DOCS/README.md" | sed 's/^| `//; s/`$//'); do
  [ -e "$DOCS/$p" ] || err "docs/README.md map: $p does not exist"
done

# ---------- 8. ADR header ----------
for f in "$DOCS"/adr/[0-9][0-9][0-9][1-9]-*.md "$DOCS"/adr/[0-9][0-9][1-9][0-9]-*.md; do
  [ -f "$f" ] || continue
  rel="docs/adr/$(basename "$f")"
  grep -qE '^- \*\*Status:\*\* (Proposed|Accepted)' "$f" || err "$rel: no '- **Status:** Proposed|Accepted' line"
  grep -qE '^- \*\*Date:\*\*' "$f" || err "$rel: no '- **Date:**' line"
done

# ---------- 9. Changed code must come with its document (only with DOCS_BASE) ----------
if [ -n "${DOCS_BASE:-}" ]; then
  changed="$( { git -C "$ROOT" diff --name-only "$DOCS_BASE"; git -C "$ROOT" ls-files --others --exclude-standard; } | sort -u)"
  doc_changed() { printf '%s\n' "$changed" | grep -qx "$1"; }
  for f in "$DOCS"/modules/*.md; do
    [ -f "$f" ] || continue
    m="$(basename "$f" .md)"
    if printf '%s\n' "$changed" | grep -qE "^apps/backend/internal/$m/|^apps/backend/migrations/[0-9]+_${m}_|^apps/web/src/features/$m/"; then
      doc_changed "docs/modules/$m.md" || err "code of module $m changed, but docs/modules/$m.md did not (update it in the same change)"
    fi
  done
  if doc_changed "api/openapi.yaml" && ! printf '%s\n' "$changed" | grep -qE '^docs/modules/'; then
    err "api/openapi.yaml changed, but no docs/modules/*.md did (permissions, operations, error codes)"
  fi
  if printf '%s\n' "$changed" | grep -qE '^apps/backend/migrations/' && ! printf '%s\n' "$changed" | grep -qE '^docs/'; then
    err "a migration changed, but no document under docs/ did"
  fi
  # A prompt marked done in the Progress table: the learning guide and the changelog must change in the same diff.
  if git -C "$ROOT" diff "$DOCS_BASE" -- source/start-setup.md | grep -E '^\+' | grep -v '^+++' | grep -qiE 'done \(PR #[0-9]+'; then
    doc_changed "source/learn.md" || err "source/start-setup.md marks a prompt as done, but source/learn.md did not change (see \"Closing a phase\" in docs/README.md)"
    doc_changed "CHANGELOG.md" || err "source/start-setup.md marks a prompt as done, but CHANGELOG.md did not change (see \"Closing a phase\" in docs/README.md)"
  fi
  if printf '%s\n' "$changed" | grep -qE '^Makefile$|^deploy/' && ! printf '%s\n' "$changed" | grep -qE '^source/learn\.md$|^deploy/AGENTS\.md$'; then
    err "Makefile or deploy/ changed, but neither source/learn.md nor deploy/AGENTS.md did"
  fi
fi

if [ "$fail" = 0 ]; then
  echo "Docs OK"
fi
exit "$fail"
