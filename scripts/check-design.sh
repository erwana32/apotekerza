#!/usr/bin/env bash
# Checks the machine-checkable UI rules of docs/design-system.md and docs/branding.md.
# Usage: bash scripts/check-design.sh   (called by `make check-design`, part of `make check`)
#   1. No colour literal (#rgb, #rrggbb, #rrggbbaa) in apps/web/src outside index.css and tests.
#   2. No Tailwind arbitrary colour value such as bg-[#0878f4].
#   3. The accent-only colours brand-blue, brand-pink, brand-green are never used as text
#      (text-brand-blue is 2.30:1 on white). Use the -dark variant.
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB="$ROOT/apps/web/src"

if [ ! -d "$WEB" ]; then
  echo "Design OK (no apps/web/src)"
  exit 0
fi

findings=""
while IFS= read -r f; do
  [ -n "$f" ] || continue
  rel="${f#"$ROOT"/}"
  out="$(
    grep -nE '#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b' "$f" \
      | grep -vE '^[0-9]+:[[:space:]]*(//|\*|/\*)' \
      | sed "s|^\([0-9]*\):.*|DESIGN: $rel:\1: colour literal; use a token from src/index.css (docs/branding.md)|"
    grep -nE '(text|bg|border|ring|outline|fill|stroke|from|via|to)-\[#' "$f" \
      | sed "s|^\([0-9]*\):.*|DESIGN: $rel:\1: arbitrary Tailwind colour; use a token from src/index.css|"
    grep -nE 'text-brand-(blue|pink|green)([^-a-zA-Z0-9]|$)' "$f" \
      | sed "s|^\([0-9]*\):.*|DESIGN: $rel:\1: accent-only colour used as text; use the -dark variant (docs/branding.md)|"
  )"
  [ -n "$out" ] && findings="$findings$out"$'\n'
done < <(find "$WEB" -type f \( -name '*.ts' -o -name '*.tsx' -o -name '*.css' \) \
  ! -path "$WEB/index.css" ! -name '*.test.ts' ! -name '*.test.tsx' ! -path '*/node_modules/*')

if [ -n "$findings" ]; then
  printf '%s' "$findings"
  exit 1
fi
echo "Design OK"
