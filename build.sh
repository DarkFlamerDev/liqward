#!/bin/bash
set -e
rm -rf public
mkdir -p public
cp index.html public/
cp claims.json llms.txt AGENTS.md openapi.json mcp.json proof.mjs LIMITATIONS.md package.json robots.txt public/
