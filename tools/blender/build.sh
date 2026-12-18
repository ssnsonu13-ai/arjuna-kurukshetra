#!/usr/bin/env bash
# Rebuild the Blender-made models into public/models. Needs Blender 4 (with numpy) and Node.
#   bash tools/blender/build.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp=$(mktemp -d)
npx vite-node tools/blender/export-body.ts "$tmp/body.json"
mkdir -p public/models
blender -b -noaudio -P tools/blender/build_hero.py -- "$tmp/body.json" public/models/hero-body.glb 0.0115
blender -b -noaudio -P tools/blender/build_hero.py -- "$tmp/body.json" public/models/hero-body-lite.glb 0.016
rm -rf "$tmp"
ls -l public/models
