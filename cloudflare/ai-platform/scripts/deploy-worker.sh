#!/bin/sh
set -eu

# Cloudflare's legacy preview build path runs the configured deploy command for
# branch builds too. Keep main production deployment unchanged and send every
# non-production branch through the Worker preview command.
cd "$(dirname "$0")/.."

case "${WORKERS_CI_BRANCH:-}" in
  main)
    echo "Deploying the production Worker from main."
    exec npx wrangler deploy
    ;;
  "")
    echo "Refusing Worker deployment because WORKERS_CI_BRANCH is not set." >&2
    exit 64
    ;;
  *)
    echo "Creating a Worker preview for ${WORKERS_CI_BRANCH}."
    exec sh scripts/preview-worker.sh
    ;;
esac
