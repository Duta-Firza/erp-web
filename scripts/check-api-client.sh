#!/bin/sh
# Regenerates the API client from the committed spec (openapi/openapi.json) and fails when the
# result differs from the committed src/api/generated/ (ADR 0007). Used by `pnpm gen:api:check` in CI.
set -eu

pnpm exec orval --config orval.config.ts --quiet

changes=$(git status --porcelain -- src/api/generated)
if [ -n "$changes" ]; then
  echo "src/api/generated/ does not match openapi/openapi.json:" >&2
  echo "$changes" >&2
  echo "Run 'pnpm gen:api' and commit the result. Never edit generated files by hand." >&2
  exit 1
fi
echo "The generated API client matches openapi/openapi.json."
