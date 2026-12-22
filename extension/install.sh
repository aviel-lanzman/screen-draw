#!/usr/bin/env bash
# Copies the Screen Draw GNOME Shell extension into the user's extensions directory.
# It does not enable it: that is a separate, explicit step.
set -euo pipefail

UUID="screen-draw@aviel-lanzman"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$UUID"
DEST="$HOME/.local/share/gnome-shell/extensions/$UUID"

node "$(dirname "$SRC")/tools/compile-po.mjs"
rm -rf "$DEST"
mkdir -p "$DEST"
cp -r "$SRC"/. "$DEST"/
echo "Installed to $DEST"
echo "Next steps:"
echo "  1. Log out and back in (Wayland needs a new session to see a new extension)."
echo "  2. gnome-extensions enable $UUID"
echo "  3. Press Print Screen, select an area, press the draw button in the panel."
