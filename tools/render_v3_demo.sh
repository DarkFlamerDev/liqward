#!/usr/bin/env bash
set -euo pipefail
out="${1:-demo-v3-output}"
python3 tools/render_v3_demo.py "$out"
cd "$out"
for n in 1 2 3 4 5 6; do
  ffmpeg -v error -y -loop 1 -i "scene$n.png" -t 10 -r 12 -c:v libx264 -crf 29 -pix_fmt yuv420p -preset fast -an "part$n.mp4"
done
printf "file 'part1.mp4'\nfile 'part2.mp4'\nfile 'part3.mp4'\nfile 'part4.mp4'\nfile 'part5.mp4'\nfile 'part6.mp4'\n" > concat.txt
ffmpeg -v error -y -f concat -safe 0 -i concat.txt -c copy -movflags +faststart liqward-v3-walkthrough.mp4
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height -of json liqward-v3-walkthrough.mp4
