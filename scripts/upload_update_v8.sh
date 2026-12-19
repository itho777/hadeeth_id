#!/usr/bin/env bash
# Upload every links/update_v8 object to the R2 bucket.
# Per-object wrangler runs take seconds each, so this runs in the background and
# is verified afterwards by reading the objects back over the CDN.
set -u
cd "$(dirname "$0")/.." || exit 1
SRC='Map From Muse/matan-map-v6/Update/update_v8'
fail=0
for f in "$SRC"/*.ndjson; do
  key="links/update_v8/$(basename "$f")"
  if npx wrangler r2 object put "hadeeth-id-static/$key" --file "$f" \
      --content-type application/x-ndjson --remote --force >/dev/null 2>&1; then
    echo "ok $key"
  else
    echo "FAIL $key"
    fail=$((fail + 1))
  fi
done
echo "done fail=$fail"
