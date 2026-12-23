#!/bin/sh
set -eu

repo_root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
router="$repo_root/cloudflare/ai-platform/scripts/deploy-worker.sh"
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT

cat > "$tmp_dir/npx" <<'STUB'
#!/bin/sh
printf '%s\n' "$*" > "$WORKER_ROUTING_CAPTURE"
STUB
chmod +x "$tmp_dir/npx"

WORKER_ROUTING_CAPTURE="$tmp_dir/main.txt" WORKERS_CI_BRANCH=main PATH="$tmp_dir:$PATH" sh "$router"
grep -Fxq "wrangler deploy" "$tmp_dir/main.txt"

WORKER_ROUTING_CAPTURE="$tmp_dir/preview.txt" WORKERS_CI_BRANCH=fix/test-preview PATH="$tmp_dir:$PATH" sh "$router"
grep -Fxq "wrangler preview" "$tmp_dir/preview.txt"

if WORKER_ROUTING_CAPTURE="$tmp_dir/rejected-main.txt" WORKERS_CI_BRANCH=main PATH="$tmp_dir:$PATH" sh "$repo_root/cloudflare/ai-platform/scripts/preview-worker.sh"; then
  echo "The preview-only command should refuse the production branch." >&2
  exit 1
fi

if env -u WORKERS_CI_BRANCH WORKER_ROUTING_CAPTURE="$tmp_dir/missing.txt" PATH="$tmp_dir:$PATH" sh "$router"; then
  echo "Worker routing should fail closed when the build branch is missing." >&2
  exit 1
fi

echo "PASS Worker production and preview build routing"
