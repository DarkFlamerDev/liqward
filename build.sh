#!/bin/bash
set -e
rm -rf public
mkdir -p public/assets
cp index.html public/
cp assets/liqward-demo-v4.vtt public/assets/
base64 -d assets/liqward-demo-v4-poster.png.b64 > public/assets/liqward-demo-v4-poster.png
