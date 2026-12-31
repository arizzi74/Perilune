#!/usr/bin/env bash
# Install the two static site snippets. Revert on failed validation.
set -euo pipefail
cd "$(dirname "$0")/.."
conf=/etc/nginx/sites-available/default
include='include /etc/nginx/snippets/perilune-locations.conf;'
tmp=$(mktemp -d)
changed=()
save_file(){
  local path=$1
  changed+=("$path")
  if sudo test -f "$path"; then sudo cp -a "$path" "$tmp/$(basename "$path")"; fi
}
finish_install(){
  local status=$? path backup
  trap - EXIT
  if (( status != 0 )); then
    for path in "${changed[@]}"; do
      backup="$tmp/$(basename "$path")"
      if sudo test -f "$backup"; then sudo cp -a "$backup" "$path"
      else sudo rm -f -- "$path"; fi
    done
  fi
  sudo rm -r -- "$tmp"
  exit "$status"
}
trap finish_install EXIT
for file in deploy/perilune-{locations,headers}.conf; do
  path="/etc/nginx/snippets/$(basename "$file")"
  save_file "$path"
  sudo install -m 644 "$file" "$path"
done
# Retire the earlier voice proxy if it was installed on this host.
for path in /etc/nginx/conf.d/perilune-voice.conf /etc/nginx/snippets/perilune-{auth,proxy}.conf; do
  if sudo test -f "$path"; then
    save_file "$path"
    sudo rm -- "$path"
  fi
done
if ! sudo grep -qF "$include" "$conf"; then
  anchor='include /etc/nginx/snippets/horizon-locations.conf;'
  [[ "$(sudo grep -cF "$anchor" "$conf")" == 1 ]]
  save_file "$conf"
  sudo sed -i "\\|$anchor|a\    $include" "$conf"
fi
sudo nginx -t
sudo systemctl reload nginx
