#!/bin/sh
# Rebuilds the padded PNG icons from the artwork in public/icon.svg (macOS: uses sips).
# Maskable icons keep the mark inside the central 80% safe zone on a full-bleed
# background; the Apple touch icon is square because iOS rounds the corners itself.
set -e
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# The mark from public/icon.svg without its rounded background; its box is centred on (96, 83.5).
art=$(sed -e 's/.*<g /<g /' -e 's/<\/svg>.*//' public/icon.svg)
padded() { # $1 = scale
  printf '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect width="192" height="192" fill="#0d1130"/><g transform="translate(96 96) scale(%s) translate(-96 -83.5)">%s</g></svg>' "$1" "$art"
}
padded 0.72 > "$tmp/maskable.svg"
padded 0.8 > "$tmp/apple.svg"
sips -s format png -z 192 192 "$tmp/maskable.svg" --out public/icon-maskable-192.png >/dev/null
sips -s format png -z 512 512 "$tmp/maskable.svg" --out public/icon-maskable-512.png >/dev/null
sips -s format png -z 180 180 "$tmp/apple.svg" --out src/app/apple-icon.png >/dev/null
echo "Wrote public/icon-maskable-{192,512}.png and src/app/apple-icon.png"
