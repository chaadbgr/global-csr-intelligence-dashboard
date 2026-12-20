# Ashrujit Advisory - AI and private CRM backend

This backend companion uses Cloudflare Workers AI for language reasoning and multilingual semantic embeddings, and Cloudflare D1 for private application tracking.

## Endpoints

- POST /api/ai/thematic: evidence-grounded thematic priority analysis from project profile, CSR sector data and source-linked funding records.
- POST /api/ai/spending: interpretation of CSR and corporate-giving indicators; flags when time-series forecasting is unsupported.
- POST /api/ai/match: BGE-M3 multilingual embeddings rank candidates that already passed Proposal Mapping's rules-based screen.
- POST /api/internal/primary-source-verify: admin-token-protected Workers AI verification of candidate official announcement pages. This endpoint is intended for the GitHub Actions collector, never the public browser.
- GET/POST /api/crm/applications and PATCH/DELETE /api/crm/applications/:id: private funding application CRM.
- GET/POST /api/crm/applications/:id/activity: private application activity log.
- GET /api/health: Worker and binding status.

Models: @cf/openai/gpt-oss-120b for reasoning and @cf/baai/bge-m3 for multilingual embeddings. Both are configurable in wrangler.toml. Check Cloudflare's current Workers AI model catalogue before changing IDs.

## Privacy and architecture

- The public website is deployed to the existing Cloudflare Pages project. The API remains the separate `ashrujit-csr-intelligence-api` Worker using the existing workers.dev URL and D1 binding.
- No Cloudflare account key or model API key is embedded in the public website.
- APP_ADMIN_TOKEN is a Cloudflare Worker secret. The dashboard holds it in sessionStorage for the browser session and sends it only as a Bearer token. The internal primary-source endpoint also requires this token and must only be called by the collector.
- D1 stores only application metadata and internal notes. The MVP does not store client documents. Do not enter PAN, Aadhaar, bank-account details, passwords or confidential identity data in notes.
- Enable Cloudflare Access or individual user identity before adding staff or client logins. Establish a privacy, access and data-retention policy before production onboarding.
- The public NGO-specific sample preset was removed from the current website source; historical Git commits were not rewritten.

## Deploy

1. Install Wrangler: npm install -g wrangler. Authenticate: wrangler login.
2. Create D1: wrangler d1 create ashrujit-csr-intelligence.
3. Copy wrangler.toml.example to wrangler.toml and replace REPLACE_WITH_DATABASE_ID with the database ID returned by Wrangler.
4. Apply the schema: wrangler d1 migrations apply ashrujit-csr-intelligence --remote.
5. Generate a random 32-byte token locally, for example openssl rand -hex 32. Run wrangler secret put APP_ADMIN_TOKEN and paste the token into the terminal prompt. Never commit the token.
6. Deploy: wrangler deploy.
7. Copy the generated workers.dev URL into Proposal Mapping > AI Intelligence > Cloudflare Worker API URL. Enter the same token and click Connect & check backend.

## Hardening and model limitations

- Protect /api/crm with Cloudflare Access and per-user identity before multiple staff use the CRM.
- Add audit, export and deletion/retention procedures before commercial client onboarding.
- Future confidential document storage must use private R2 behind authenticated endpoints; do not put client files in the public repo.
- Vectorize can be added when the corpus grows. The first version computes BGE-M3 embeddings at request time for only the candidates passed by deterministic rules.
- A supervised company-spending forecast is not claimed. It needs a validated multi-year company panel with consistent definitions and historic outcomes. Current country indicators mix different scopes and should not be summed.

## Primary-source-only funding feed

The public Funding Intelligence Feed and Opportunity Radar publish only the original announcement page on the funder, foundation, issuing company or government publisher's own domain. FundsforNGOs, CSRBOX, Google News and other search/discovery pages are transient backend inputs: their URLs and names are not written to the public feed.

The GitHub Actions collector:
1. Reads a discovery article privately.
2. Extracts candidate links on funder-owned domains listed in the funder directory or whose host clearly matches the named funder.
3. Fetches the candidate announcement page and checks title/content overlap.
4. Sends the candidate pages to `POST /api/internal/primary-source-verify`.
5. Publishes a record only when Workers AI selects one of the supplied official URLs with High confidence. Otherwise the record is discarded.

Primary-source verification is not the same as applicant eligibility verification. FCRA, geography, legal form, deadline and other call conditions remain separate checks.

### Required GitHub Actions secrets

After deploying this Worker version, add these repository secrets under **Settings → Secrets and variables → Actions**:

- `CSR_AI_WORKER_URL`: the base workers.dev URL for `ashrujit-csr-intelligence-api` (without a trailing slash).
- `APP_ADMIN_TOKEN`: the same 32+ character token configured as the Cloudflare Worker secret. Do not commit or paste the token into source files.

Deploy the Worker from the repository root with:

```bash
npx wrangler@latest deploy --config cloudflare/ai-platform/wrangler.toml
```

If either GitHub secret is absent or the AI verifier cannot confirm a candidate, the collector publishes no aggregator-derived record. This fail-closed behaviour is intentional.
