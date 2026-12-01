# Cloudflare independent scheduler

This Worker provides an independent Cloudflare Cron Trigger for the Global CSR Intelligence Dashboard. It does not replace the Python collector: Cloudflare checks freshness and dispatches the existing GitHub Actions workflow, hourly-csr-refresh-v2.yml, through GitHub's REST API.

## Schedule and behaviour

- Cloudflare Cron Trigger: every 15 minutes (0,15,30,45 * * * * UTC).
- India Standard Time: every hour at :30, :45, :00 and :15.
- The existing GitHub hourly schedule remains enabled as a second trigger. Cloudflare checks after it and does not dispatch if a recent successful workflow and fresh published snapshot are present.
- If a run is queued or in progress, Cloudflare skips dispatching.
- If the latest run failed, Cloudflare waits for a 30-minute retry cooldown before dispatching again.
- Cloudflare only considers the system healthy when the most recent workflow run succeeded within 65 minutes and the published dashboard_health.json snapshot is no more than 70 minutes old.
- The GitHub Actions workflow concurrency group remains the final safeguard against overlapping collector runs.
- GET /health (and /) returns a read-only JSON status summary. It never returns the GitHub token.

A successful HTTP 204 from GitHub means the dispatch request was accepted; it does not mean the collector has finished. The next health check verifies the actual Actions run and the published snapshot.

## One-time setup

### 1. Create a narrowly scoped GitHub token

1. In GitHub, open **Settings → Developer settings → Personal access tokens → Fine-grained tokens**.
2. Select **Generate new token**.
3. Set **Resource owner** to **chaadbgr**.
4. Under **Repository access**, choose **Only select repositories** and select **global-csr-intelligence-dashboard**.
5. Under **Repository permissions**, set **Actions: Read and write**. No Contents, Issues, Administration or Pages permission is needed.
6. Generate the token and copy it once. Do not paste it into this repository, a workflow file, README, browser code or a chat message.

### 2. Install Wrangler and deploy the Worker

Run these commands from the repository root in a terminal with Node.js installed:

\`\`\`bash
cd cloudflare/scheduler
npx wrangler@latest login
npx wrangler@latest deploy
\`\`\`

Choose the Cloudflare account that hosts your site. The first deploy creates the Worker and registers its Cron Trigger. The configuration is in wrangler.toml; keep it as the source of truth for the schedule.

### 3. Store the GitHub token as an encrypted Cloudflare secret

From the same cloudflare/scheduler directory, run:

\`\`\`bash
npx wrangler@latest secret put GITHUB_TOKEN
\`\`\`

Paste the fine-grained token at the hidden prompt. Wrangler uploads it as an encrypted Worker secret. Never add it to wrangler.toml.

If you update the Worker later, deploy again with npx wrangler@latest deploy. The secret remains stored unless you explicitly delete or replace it.

### 4. Verify that the scheduler is live

1. In Cloudflare Dashboard, open **Workers & Pages → global-csr-intelligence-scheduler → Triggers** and confirm the Cron Trigger is listed.
2. Open the Worker URL followed by /health, for example https://global-csr-intelligence-scheduler.<your-subdomain>.workers.dev/health.
3. The JSON should show "status": "operational", the latest GitHub Actions workflow run and the published dashboard snapshot.
4. In the Worker page, open **Logs / Observability** and inspect scheduled invocation logs. A healthy cycle normally reports skipped_fresh; a stale dashboard reports dispatched.
5. In GitHub, open **Actions → Hourly CSR intelligence refresh** and confirm a workflow_dispatch run starts after a stale-data dispatch.

The Worker URL is account-specific; do not assume the example hostname is your deployed URL.

## Operations and security

- The GitHub token is stored only as a Cloudflare encrypted secret. Rotate it in GitHub and run wrangler secret put GITHUB_TOKEN again if it expires or is revoked.
- The token is restricted to one repository and Actions permission only.
- The public /health route exposes only public workflow metadata and dashboard freshness. It does not expose credentials or accept trigger requests.
- GitHub Actions remains responsible for running Python, writing JSON snapshots and publishing GitHub Pages. This Worker independently schedules and checks those runs; it cannot overcome a GitHub Actions outage, disabled Actions, revoked token or collector failure.
- The GitHub watchdog remains in place as an additional recovery path. Cloudflare Cron Trigger delivery and GitHub Actions availability are separate services, but neither should be described as an absolute uptime guarantee.
