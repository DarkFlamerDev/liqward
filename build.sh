#!/bin/bash
set -e
rm -rf public
mkdir -p public/assets
cp index.html public/
cp assets/liqward-demo-v6.vtt public/assets/
cp assets/liqward-demo-v6.mp4 public/assets/
base64 -d assets/liqward-demo-v6-poster.png.b64 > public/assets/liqward-demo-v6-poster.png
