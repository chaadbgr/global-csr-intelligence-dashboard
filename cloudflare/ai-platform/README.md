# Ashrujit Advisory - AI and private CRM backend

This backend companion uses Cloudflare Workers AI for language reasoning and multilingual semantic embeddings, and Cloudflare D1 for private application tracking.

## Endpoints

- POST /api/ai/thematic: evidence-grounded thematic priority analysis from project profile, CSR sector data and source-linked funding records.
- POST /api/ai/spending: interpretation of CSR and corporate-giving indicators; flags when time-series forecasting is unsupported.
- POST /api/ai/match: BGE-M3 multilingual embeddings rank candidates that already passed Proposal Mapping's rules-based screen.
- GET/POST /api/crm/applications and PATCH/DELETE /api/crm/applications/:id: private funding application CRM.
- GET/POST /api/crm/applications/:id/activity: private application activity log.
- GET /api/health: Worker and binding status.

Models: @cf/openai/gpt-oss-120b for reasoning and @cf/baai/bge-m3 for multilingual embeddings. Both are configurable in wrangler.toml. Check Cloudflare's current Workers AI model catalogue before changing IDs.

## Privacy and architecture

- The public website remains static on GitHub Pages. The Worker is a separate API using a workers.dev URL.
- No Cloudflare account key or model API key is embedded in the public website.
- APP_ADMIN_TOKEN is a Cloudflare Worker secret. The dashboard holds it in sessionStorage for the browser session and sends it only as a Bearer token.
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