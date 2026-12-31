#!/bin/bash
set -e
rm -rf public
mkdir -p public
cp index.html public/
mkdir -p public/profile
cp profile/profile.css profile/profile.js public/profile/
cp claims.json llms.txt AGENTS.md openapi.json mcp.json proof.mjs LIMITATIONS.md package.json robots.txt public/
cp README.md LICENSE public/
cp -R vendor favicon.ico icon-*.png preview.png sitemap.xml manifest.json public/
cp walkthrough.mp4 public/
node - <<'NODE'
const fs = require('node:fs');
const crypto = require('node:crypto');
const files = fs.readdirSync('public').sort();
const manifest = {
  ...require("./manifest.json"),
  format: 'static-html-v1',
  entrypoint: 'index.html',
  built_at: new Date().toISOString(),
  asset_count: files.length,
  files,
  content_sha256: crypto.createHash('sha256').update(fs.readFileSync('public/index.html')).digest('hex')
};
fs.writeFileSync('public/manifest.json', JSON.stringify(manifest, null, 2)+'\n');
NODE
