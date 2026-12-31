#!/usr/bin/env bash
# Render first with the script for the selected tour.
# Use scripts/fleet-film.mjs for the vehicle tour or scripts/film.mjs for the survey.
set -euo pipefail
cd "$(dirname "$0")/.."
folder=checks/film
seconds=42
title="Perilune · Flight and star atlas"
comment="WebGL game footage with cabin sound captured at 24 fps. Mission speed is at the top right. Cloud time-lapse controls appear below the planet."
case "${1:-web}" in
  fleet)
    out=checks/Perilune-fleet.mp4
    folder=checks/fleet-film
    seconds=30
    title="Perilune · Flight deck"
    comment="In-game footage and mechanical cabin sounds. Three vehicle models in separate flights. Earth entry and landing are shown at the simulator’s automatic speed. The carrier is fictional."
    args=(-preset medium -crf 17 -maxrate 6200k -bufsize 10M) ;;
  survey)
    out=checks/Perilune-survey.mp4
    folder=checks/survey-film
    title="Perilune · Worlds in motion"
    comment="Captured in WebGL at 24 fps with simulated cabin audio. Jump from Saturn to TRAPPIST-1 e and fly through storms. Cuts show independent flights. The weather camera displays its time multiplier."
    args=(-preset medium -crf 18 -maxrate 5000k -bufsize 9M) ;;
  web) out=checks/preview.mp4; args=(-preset medium -crf 20 -maxrate 5000k -bufsize 9M) ;;
  master) out=checks/Perilune-gameplay.mp4; args=(-preset fast -crf 16) ;;
  horizon)
    out=checks/Perilune-horizon.mp4
    folder=checks/horizon-film
    seconds=37
    title="Perilune · Through the event horizon of 3C 273"
    comment="WebGL gameplay with cabin effects. The first ten seconds show the orbit time-lapse at triple video speed. The descent uses the in-game playback controls."
    args=(-preset fast -crf 16) ;;
  gargantua)
    out=checks/Perilune-Gargantua.mp4
    folder=checks/gargantua-film
    seconds=26
    title="Perilune · Gargantua and its three worlds"
    comment="WebGL simulator footage with in-game sound. Time multipliers show the simulation speed. After the dimensional jump to Miller, cuts switch between orbits and surface visits."
    args=(-preset fast -crf 15) ;;
  *) exit 2 ;;
esac
frames=$((24*seconds))
for ((i=0;i<frames;i++)); do
  printf -v frame "$folder/%04d.jpg" "$i"
  [[ -s "$frame" ]] || { echo "Missing frame $frame" >&2; exit 1; }
done
[[ "$(stat -c %s "$folder/cabin.pcm")" == $((seconds*48000*4)) ]]
ffmpeg -v error -y -nostdin -threads 2 -framerate 24 -start_number 0 -i "$folder/%04d.jpg" \
 -f f32le -ar 48000 -ac 1 -i "$folder/cabin.pcm" -f ffmetadata -i "$folder/chapters.txt" \
 -map 0:v:0 -map 1:a:0 -map_chapters 2 -t "$seconds" \
 -vf 'scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p' \
 -colorspace bt709 -color_trc bt709 -color_primaries bt709 -color_range tv -c:v libx264 "${args[@]}" -threads 2 \
 -g 48 -af "highpass=f=32,volume=10dB,afade=t=out:st=$((seconds-1)).68:d=0.32" -c:a aac -b:a 136k -movflags +faststart \
 -metadata title="$title" -metadata comment="$comment" "$out"
ffmpeg -nostdin -v error -xerror -threads 2 -i "$out" -f null -
[[ "$(ffprobe -v error -select_streams v:0 -show_entries stream=nb_frames -of csv=p=0 "$out")" == "$frames" ]]
ffprobe -v error -show_entries format=duration,size:stream=codec_name,avg_frame_rate,width,height,nb_frames -of compact "$out"
