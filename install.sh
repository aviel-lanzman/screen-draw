#!/usr/bin/env bash
# Installs the screen-draw launcher and .desktop file. Optional: --shortcut '<binding>'.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAUNCHER="$HOME/.local/bin/screen-draw"
DESKTOP_FILE="$HOME/.local/share/applications/screen-draw.desktop"
MEDIA_KEYS=org.gnome.settings-daemon.plugins.media-keys
KEYBINDING_SCHEMA="$MEDIA_KEYS.custom-keybinding"
KEYBINDING_BASE=/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings

shortcut=""
while [ $# -gt 0 ]; do
  case "$1" in
    --shortcut) shortcut="${2:?--shortcut needs a binding, e.g. '<Shift><Super>s'}"; shift 2 ;;
    *) echo "usage: install.sh [--shortcut '<binding>']" >&2; exit 2 ;;
  esac
done

install_launcher() {
  mkdir -p "$(dirname "$LAUNCHER")" "$(dirname "$DESKTOP_FILE")"
  cat > "$LAUNCHER" <<LAUNCH
#!/bin/sh
PYTHONPATH="$REPO_DIR\${PYTHONPATH:+:\$PYTHONPATH}" exec python3 -m screen_draw "\$@"
LAUNCH
  chmod +x "$LAUNCHER"
  cat > "$DESKTOP_FILE" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Screen Draw
Comment=Screenshot and annotate
Exec=$LAUNCHER
Icon=applets-screenshooter
Categories=Utility;Graphics;
DESKTOP
  echo "installed $LAUNCHER and $DESKTOP_FILE"
}

# Path of an existing custom keybinding that already runs our launcher, if any.
find_existing_binding() {
  local current path
  current="$(gsettings get "$MEDIA_KEYS" custom-keybindings)"
  for path in $(echo "$current" | grep -o "$KEYBINDING_BASE/[^']*"); do
    if [ "$(gsettings get "$KEYBINDING_SCHEMA:$path" command)" = "'$LAUNCHER'" ]; then
      echo "$path"
      return
    fi
  done
}

# First free /custom<N>/ path; other entries of the list are never touched.
next_free_binding() {
  local current n=0
  current="$(gsettings get "$MEDIA_KEYS" custom-keybindings)"
  while echo "$current" | grep -q "$KEYBINDING_BASE/custom$n/"; do n=$((n + 1)); done
  echo "$KEYBINDING_BASE/custom$n/"
}

add_shortcut() {
  local binding="$1" path current
  path="$(find_existing_binding)"
  if [ -z "$path" ]; then
    path="$(next_free_binding)"
    current="$(gsettings get "$MEDIA_KEYS" custom-keybindings)"
    if [ "$current" = "@as []" ] || [ "$current" = "[]" ]; then
      gsettings set "$MEDIA_KEYS" custom-keybindings "['$path']"
    else
      gsettings set "$MEDIA_KEYS" custom-keybindings "${current%]}, '$path']"
    fi
  fi
  gsettings set "$KEYBINDING_SCHEMA:$path" name 'Screen Draw'
  gsettings set "$KEYBINDING_SCHEMA:$path" command "$LAUNCHER"
  gsettings set "$KEYBINDING_SCHEMA:$path" binding "$binding"
  echo "shortcut $binding -> $LAUNCHER ($path)"
}

install_launcher
if [ -n "$shortcut" ]; then
  add_shortcut "$shortcut"
fi
