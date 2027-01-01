#!/bin/sh
# Rebuilds the vendored ruido bundle from the published package: ruido.iife.js, LICENSE and VERSION.
# usage: sh update.sh [version]     default: latest
# Needs npm, tar and network access. After an update, run the example film's sound and check actions, and
# update CREDITS.md when the contributors or the credits of ruido have changed.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
version=${1:-latest}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
npm pack "@anaarsonist/ruido@$version" >/dev/null
tar -xzf anaarsonist-ruido-*.tgz
printf '%s\n' \
  'export * from "./package/dist/index.js";' \
  'export { wood, synth } from "./package/dist/themes.js";' \
  'export * from "./package/dist/layers.js";' >entry.mjs
npx --yes esbuild entry.mjs --bundle --format=iife --global-name=ruido --minify --legal-comments=none --outfile="$here/ruido.iife.js"
cp package/LICENSE "$here/LICENSE"
node -p 'require("./package/package.json").version' >"$here/VERSION"
printf 'ruido %s vendored in %s\n' "$(cat "$here/VERSION")" "$here"
