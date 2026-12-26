#!/usr/bin/env bash
# From the repository root, using the locally installed frontend dependencies.
set -euo pipefail
out=$(mktemp -d /tmp/batchpix-builds.XXXXXXXX)
if (( $# == 0 )); then set -- df91d0a 9db0ab2; fi
for ref in "$@"; do
  sha=$(git rev-parse --short=7 --verify "$ref^{commit}")
  target="$out/$sha"
  mkdir -p "$target"
  git archive "$sha" frontend | tar -x -C "$target"
  ln -s "$PWD/frontend/node_modules" "$target/frontend/node_modules"
  npm --prefix "$target/frontend" run build:demo >&2
done
echo "$out"
