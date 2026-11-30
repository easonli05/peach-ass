#!/bin/sh
# Renders tools/icon.svg to the PNG icons with headless Chrome (macOS). ✍️ Claude · 2026-12-01
set -e
cd "$(dirname "$0")/.."
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP="$(mktemp -d)"
for s in 180 192 512; do
  printf '<html><body style="margin:0"><img src="file://%s/tools/icon.svg" width="%s" height="%s" style="display:block"></body></html>' "$PWD" "$s" "$s" > "$TMP/i.html"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files --window-size=$s,$s --screenshot="$TMP/$s.png" "file://$TMP/i.html" >/dev/null 2>&1
done
cp "$TMP/180.png" icons/apple-touch-icon.png
cp "$TMP/192.png" icons/icon-192.png
cp "$TMP/512.png" icons/icon-512.png
rm -rf "$TMP"
echo "icons written"
