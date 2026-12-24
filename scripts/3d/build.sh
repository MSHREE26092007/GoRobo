#!/usr/bin/env bash
# Rebuilds public/models from source. Needs Python 3.13 and Node 22.
#   pip install bpy==5.3.1 pillow
#   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../../public/models"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
python "$here/build_models.py" "$tmp"
node "$here/optimize.mjs" "$tmp" "$out"
python "$here/build_textures.py" "$out"
