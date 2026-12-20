#!/bin/sh
set -eu

# Keep this command scoped to Cloudflare's preview build. Wrangler currently
# rejects the preview-only WRANGLER_CI_MATCH_TAG even though the Worker name
# matches the existing service. Production uses its separate deploy command.
case "${WORKERS_CI_BRANCH:-}" in
  ""|main)
    echo "Refusing to use the preview Worker command without a preview branch." >&2
    exit 64
    ;;
esac

echo "Uploading Worker preview for ${WORKERS_CI_BRANCH}; clearing the mismatched preview tag."
unset WRANGLER_CI_MATCH_TAG
exec npx wrangler versions upload
