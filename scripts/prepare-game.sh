#!/usr/bin/env sh
set -eu
ARCHIVE="${1:-Sansad-Smash.html.zip}"
OUT="${2:-public}"
if [ ! -f "$ARCHIVE" ]; then echo "Game archive not found: $ARCHIVE" >&2; exit 1; fi
rm -rf "$OUT"
mkdir -p "$OUT"
unzip -oq "$ARCHIVE" -d "$OUT"
ENTRY="$(find "$OUT" -type f \( -iname 'index.html' -o -iname '*.html' -o -iname '*.htm' \) | sort | head -n 1)"
if [ -z "$ENTRY" ]; then echo "No HTML game entry point found inside $ARCHIVE" >&2; exit 1; fi
SOURCE_DIR="$(dirname "$ENTRY")"
if [ "$SOURCE_DIR" != "$OUT" ]; then cp -a "$SOURCE_DIR"/. "$OUT"/; fi
if [ ! -f "$OUT/index.html" ]; then cp "$ENTRY" "$OUT/index.html"; fi
test -s "$OUT/index.html"
echo "Prepared browser game at $OUT/index.html"