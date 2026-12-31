#!/usr/bin/env bash
# Run from the checkout after building. Only the static Vite build goes live.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -s dist/index.html && -s dist/sw.js && -s dist/manifest.webmanifest ]]
grep -qF '"/space/assets/' dist/index.html
node scripts/check-static.mjs
sudo install -d -m 755 /var/www/perilune
if [[ -e /var/www/space && ! -L /var/www/space ]]; then
  echo 'The web path is already occupied.' >&2
  exit 1
fi
# Keep the previous release and reuse unchanged texture files on disk.
version="$(date -u +%Y%m%dT%H%M%SZ)-$$"
next="/var/www/perilune/$version"
sudo install -d -m 755 "$next"
link=()
previous=
if [[ -L /var/www/space ]]; then
  previous="$(readlink -f /var/www/space)"
  [[ "$previous" == /var/www/perilune/* ]]
  link=("--link-dest=$previous")
fi
# Vite gives copied public assets fresh timestamps. Compare by content so
# identical high-resolution maps keep a shared inode across releases.
sudo rsync -rpc --chmod=D755,F644 --chown=root:root "${link[@]}" dist/ "$next/"
# Open pages can still request chunks and workers from the previous release.
if [[ -n "$previous" ]]; then
  assets="$(node deploy/previous-assets.mjs "$previous")"
  if [[ -n "$assets" ]]; then
    sudo install -d -m 755 "$next/assets"
    while IFS= read -r file; do
      dest="$next/assets/$file"
      if [[ ! -e "$dest" && ! -L "$dest" ]]; then
        sudo ln -PT -- "$previous/assets/$file" "$dest"
      fi
    done <<< "$assets"
  fi
fi
bash deploy/nginx.sh
sudo ln -s "$next" "/var/www/perilune/$version.active"
sudo mv -Tf "/var/www/perilune/$version.active" /var/www/space
printf 'Serving Perilune %s\n' "$version"
