#!/usr/bin/env bash
# Builds the extensions.gnome.org upload zip (runtime files only) into dist/.
# Plain zip, not `gnome-extensions pack`: 50.1 segfaults whenever --extra-source is used.
set -euo pipefail

UUID="screen-draw@aviel-lanzman"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/dist/$UUID.shell-extension.zip"

node "$ROOT/extension/tools/compile-po.mjs"
mkdir -p "$ROOT/dist"
rm -f "$OUT"
cd "$ROOT/extension/$UUID"
zip -q -r -X "$OUT" metadata.json stylesheet.css LICENSE ./*.js locale
echo "Wrote $OUT"
