#!/bin/sh
# Updates openapi/openapi.json from erp-api and regenerates the typed client in src/api/generated/
# (ADR 0007). Used by `pnpm gen:api`.
#
# The spec is read from a git ref of the erp-api checkout next to this repo, never from its working
# tree, so uncommitted API work in progress cannot leak into the web client:
#
#   pnpm gen:api                                # ../erp-api at origin/main (fetched first)
#   API_SPEC_REF=origin/feat/x pnpm gen:api     # another ref of ../erp-api
#   API_SPEC_FILE=path/to/openapi.json pnpm gen:api   # a file, for example a local API build
#   API_SPEC_SOURCE=committed pnpm gen:api      # keep openapi/openapi.json, only regenerate
#
# API_REPO overrides the erp-api checkout (default ../erp-api).
set -eu

target=openapi/openapi.json
repo=${API_REPO:-../erp-api}
ref=${API_SPEC_REF:-origin/main}

if [ "${API_SPEC_SOURCE:-}" = "committed" ]; then
  echo "Using the committed $target."
elif [ -n "${API_SPEC_FILE:-}" ]; then
  cp "$API_SPEC_FILE" "$target"
  echo "Copied $API_SPEC_FILE to $target."
else
  if [ ! -d "$repo/.git" ] && [ ! -f "$repo/.git" ]; then
    echo "No erp-api checkout at $repo. Run this inside the superproject, or set API_REPO." >&2
    exit 1
  fi
  case "$ref" in
    origin/*) git -C "$repo" fetch --quiet origin ;;
  esac
  tmp="$target.tmp"
  git -C "$repo" show "$ref:openapi.json" >"$tmp"
  mv "$tmp" "$target"
  echo "Wrote $target from $repo at $ref ($(git -C "$repo" rev-parse --short "$ref"))."
fi

pnpm exec orval --config orval.config.ts
