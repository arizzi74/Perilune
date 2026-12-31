#!/usr/bin/env bash
# Join the two actual WebGL recordings without a second lossy encode.
set -euo pipefail
cd "$(dirname "$0")/../checks"
list="$(mktemp ./shots.XXXXXXXX)"
trap 'rm -f -- "$list" ./fall.tmp.mp4' EXIT
printf 'file mann-sky.mp4\nfile tesseract.mp4\n' >"$list"
ffmpeg -v error -y -f concat -safe 1 -i "$list" -an -c:v copy -movflags +faststart fall.tmp.mp4
ffmpeg -v error -xerror -threads 2 -i fall.tmp.mp4 -f null -
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json','fall.tmp.mp4']))
assert.equal(streams.length,1)
const [v]=streams
assert.deepEqual([v.codec_name,v.pix_fmt,v.width,v.height,+v.nb_frames,+v.duration],['h264','yuv420p',960,540,540,27])
JS
mv -f fall.tmp.mp4 fall.mp4
echo 'Verified 27 s, H.264, 540 frames'
