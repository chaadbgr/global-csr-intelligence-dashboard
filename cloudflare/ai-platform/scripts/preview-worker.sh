#!/bin/sh
set -eu

# Restrict the preview command to non-production Workers Builds runs.
case "${WORKERS_CI_BRANCH:-}" in
  ""|main)
    echo "Refusing to use the preview Worker command without a preview branch." >&2
    exit 64
    ;;
esac

# Workers Builds uses this command to create the branch preview and report its URL.
exec npx wrangler preview
