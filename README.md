# Global CSR Intelligence Dashboard

A public, English-language CSR funding intelligence dashboard for exploring funding leads, country-level indicators and thematic funding trends.

## Publish with GitHub Pages

1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Open **Actions** and confirm that **Deploy static dashboard to GitHub Pages** completes successfully.
4. The public site will be available at: https://chaadbgr.github.io/global-csr-intelligence-dashboard/

The workflow redeploys the static site on every push to `main`. GitHub's current Pages publishing instructions: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## Google AdSense preparation

The shared AdSense integration is prepared on the adsense-preparation branch and remains disabled until a real publisher ID, approved site, consent configuration and ad-unit IDs are supplied. There is no ads.txt file until Google provides the authorised seller line. Review ADSENSE_SETUP.md for the custom-domain dependency and activation steps.

## Data and verification

- The dashboard loads its initial funding snapshot from `data.json` and the India-first Opportunity Radar from `opportunities.json`.
- The snapshot is a starting set of leads from the conversation's research report. Recheck each call's status, dates, eligibility and source before applying.
- Funding commitments, approvals, agreements, disbursements and open calls are separate stages. Never treat a commitment as a disbursement.
- A GitHub Actions workflow checks 193 targeted public Google News RSS search queries hourly and adds newly discovered articles to `data.json`. The query set now includes dedicated India, Africa, Asia-Pacific, Europe, Latin America and Caribbean, Middle East and North Africa, climate/environment, UN/multilateral and corporate-philanthropy coverage. The schedule runs at 37 minutes past each UTC hour (7 minutes past each India Standard Time hour), subject to GitHub scheduling delays.
- RSS results are discovery leads only. They are labelled **Unverified lead** with low confidence until someone checks the funder/company/NGO/government primary source. The headline or RSS snippet does not establish that a grant was paid.
- Amount, recipient, project geography and funding stage are left undisclosed/unclear unless the public headline/snippet provides a sufficiently explicit signal. Verify details on the linked source before sharing a lead as confirmed.
- **Official Grants.gov registry integration:** the refresh workflow calls the unauthenticated public `search2` and `fetchOpportunity` REST endpoints. It targets posted and forecasted records with the U.S. IRS nonprofit / unrestricted applicant facets and Grant or Cooperative Agreement instruments. Each imported record is labelled **Grant Notice** (not CSR expenditure and not a news/public notice). Forecasts are planning leads, not open calls. U.S. 501(c)(3) categories are not equivalent to Indian NGO legal registrations; foreign applicants must read the full Notice of Funding Opportunity (NOFO) to confirm permission and any U.S. registration requirements.
- The Grants.gov registry returned 889 matches on the current nonprofit / unrestricted and Grant / Cooperative Agreement query; the collection retains up to 900 current matching records alongside existing global CSR and grant leads. Posted notices and forecasts are displayed separately. The registry is U.S. federal funding, not corporate CSR; foreign applicants must confirm eligibility in the full NOFO. U.S. IRS nonprofit statuses are not equivalent to Indian NGO registrations.
- The dashboard is not directly connected to the separate ChatGPT hourly watch automation. It independently discovers public RSS results; it cannot see confidential or unpublished transfers.
- The dashboard can import JSON or CSV in the browser. Imports are session-local; to make a new dataset permanent for all visitors, update `data.json` in this repository.
- Automated records are deduplicated by source URL. Up to 1,800 records are retained, ordered by publication date.

## JSON format

Either a top-level array of records or an object with a `records` array is supported. Recommended fields:

```json
{
  "records": [
    {
      "publication_date": "2026-11-30",
      "funder": "Foundation name",
      "recipient": "Implementing NGO or not selected",
      "programme": "Programme title",
      "purpose": "Project purpose",
      "country": "India",
      "geography": "State / district",
      "theme": "Education; health",
      "amount": "INR 25 lakh",
      "stage": "Open RFP",
      "deadline": "2026-12-15",
      "source_publication": "Official source",
      "source_url": "https://example.org/call",
      "confidence": "High — primary source",
      "record_type": "Verified lead"
    }
  ]
}
```


## Independent Cloudflare scheduler

A separate Cloudflare Worker implementation is now included under cloudflare/scheduler. It uses Cloudflare Cron Triggers to check the dashboard every 15 minutes and, only when the latest successful collector run or published snapshot is stale, dispatches the existing hourly-csr-refresh-v2.yml workflow through GitHub's API. The original GitHub schedule remains enabled as a second trigger; the workflow concurrency group prevents simultaneous collectors from racing.

**Important: repository code is prepared, but the Cloudflare service is not live until it is deployed into your Cloudflare account and the GitHub token is added as an encrypted Cloudflare secret.** No Cloudflare credentials are stored in this repository.

- Cloudflare checks at UTC minutes 00, 15, 30 and 45 (India Standard Time minutes 30, 45, 00 and 15).
- It skips when a collector is already queued/running or when a recent successful run and fresh published health snapshot are both confirmed.
- It applies a 30-minute cooldown after a failed run.
- Its read-only /health endpoint reports the latest GitHub Actions run and dashboard snapshot freshness.
- A fine-grained GitHub token restricted to this repository with Actions read/write permission is required. Store it only as the Cloudflare secret GITHUB_TOKEN.

Follow the one-time installation, token creation, deploy, and verification steps in cloudflare/scheduler/README.md. A CI workflow checks JavaScript syntax and performs a Wrangler dry-run build whenever these Worker files change.

## Reliability watchdog, automatic recovery and alerts

The hourly collector is protected by a separate watchdog workflow:

- The main refresh is scheduled at 37 minutes past each UTC hour (07 minutes past each IST hour).
- A separate watchdog checks every 15 minutes at 7, 22, 37 and 52 minutes past UTC (37, 52, 07 and 22 minutes past IST), so it can detect a missed run shortly after the expected refresh window.
- If `dashboard_health.json` is missing or more than 55 minutes old, and no refresh is already queued or running, the watchdog dispatches a recovery run automatically. Recovery dispatches have a 30-minute cooldown to prevent infinite retry loops.
- The watchdog also checks every completed hourly run. A failed run opens one repository issue and mentions `@chaadbgr`; it does not create a new issue every hour. After a fresh snapshot is published, the watchdog comments on and closes the alert automatically.
- The main dashboard and Opportunity Radar re-fetch published snapshots every five minutes while the tab is open. Proposal Mapping refreshes its matching library when the main dashboard receives updated data, while preserving the visitor's NGO form values.
- The dashboard displays a stale-data warning when the published health snapshot is more than 90 minutes old.

GitHub Actions scheduling is best-effort, not a guaranteed real-time service. The watchdog adds an independent scheduled check and self-dispatch recovery within GitHub Actions, but it cannot run if GitHub Actions itself is disabled, the repository is unavailable, GitHub has a wider outage, or the repository's Actions permissions are revoked. A direct `@chaadbgr` issue mention is the alert channel; GitHub account notification preferences determine how that mention is delivered.

## Hourly refresh and source-health monitoring

The live dashboard uses a multi-source hourly discovery and source-monitoring workflow:

1. **Expanded public search-index discovery:** 193 regional and funder-specific Google News RSS searches target corporate CSR programmes, foundations, philanthropy, UN agencies, multilateral programmes, government grant notices and climate/environment funds across the regions listed above. Results are preliminary search-index leads, not direct API records or verified awards. Each item must be checked against the original funder notice.
2. **Official-source targeting:** the search set includes specific searches for official systems and funders such as the UN Partner Portal, UNOPS Grant+, EU Funding & Tenders, Global Affairs Canada, Australian DFAT/AusConnect, GEF Small Grants, Grants.gov documentation, national development agencies and corporate foundations. A search query targeting a source does not mean the dashboard has a direct API connection to it; access, eligibility, and opening status must be verified at the original source.
3. **Country, thematic and proposal-channel source checks:** every distinct official URL referenced by the country matrix, global benchmarks, thematic datasets and proposal-channel directory is checked for HTTP reachability and publisher change signals (ETag, Last-Modified, Content-Length and a bounded content fingerprint).

The dashboard's freshness panel shows:
- Last hourly scan time in Asia/Kolkata.
- Number of statistical source URLs checked and reachable.
- Sources flagged for publisher-side changes requiring review.
- Sources restricted to automated access (for example HTTP 403) and sources returning errors.
- Per-source last-checked time, publisher Last-Modified header and the reporting period attached to the displayed value.

### Important: check frequency is not publication frequency

An hourly check does **not** mean the statistical agencies publish new CSR figures every hour. For example, the MCA CSR portal currently exposes company filings through FY 2024–25 (data shown as of 31 March 2026), while OECD's total private-philanthropy dataset states that it is collected/published every three years for the 2020–2023 period. Other national surveys and annual reports follow their own release calendars.

The checker deliberately does not scrape an arbitrary PDF/HTML page and guess new financial amounts. When a source with a stable publisher validator changes, the last verified figures remain in place and the source is marked **Source changed · review required**. Pages that provide no stable validator (or rotate page/cache tokens) are still checked for availability but are labelled **change detection limited** rather than generating false alarms. The figures must be re-extracted and validated before the snapshot is updated. This avoids silently replacing financial data with an incorrect value.

The monitoring schedule checks public sources hourly, subject to scheduler delays. Availability checks and publisher change signals are shown separately from verified data updates.

### Section refresh contract

- **Funding Intelligence** and **Opportunity Radar** are rebuilt by the hourly collector from public search-index results and the Grants.gov public API. The collector retries transient failures, refuses to publish a new snapshot when fewer than half of configured RSS searches succeed, prunes unverified search leads older than 120 days, and removes official grant notices more than 30 days past their deadline.
- **Global Disbursements** and **Thematic Funding** run hourly source-health checks across their referenced official URLs. Their figures remain the latest verified published values and retain their reporting periods; a source change is flagged for review rather than guessed into a new monetary value.
- **Proposal Channels** URLs are checked in the same hourly source-monitoring pass. Curated route descriptions, intake states and eligibility caveats are not silently rewritten from an HTTP response.
- **Proposal Mapping** is calculated in the browser using the latest Funding Intelligence records and Proposal Channels directory available when the page loads, together with the NGO profile entered by the visitor.
- `dashboard_health.json` is regenerated hourly and reports a freshness state for every dashboard section. The Pages workflow runs only after collection, source checks and snapshot validation succeed.

This is automated on a best-effort hourly GitHub Actions schedule, not a 24/7 uptime guarantee. GitHub scheduling, Pages publishing, upstream rate limits and publisher outages remain external dependencies. If validation fails, the previous published snapshots are preserved and the failed Actions run remains visible for diagnosis.



### Multi-source discovery limitations

- The Google News RSS search feeds include domain-specific queries for company/foundation pages, official government and multilateral portals, and thematic / regional grant searches. They are a discovery index, not unrestricted direct access to every funder database.
- The collector does not scrape login-protected posts, private groups, browser cookies or personal accounts. It does not claim a direct API integration unless a separately documented connector exists.
- Search snippets may be incomplete, outdated or unrelated. Search-index results are classified as **Public Notice** leads and labelled by discovery source and verification confidence. The dashboard's current-open count requires an explicit future deadline and a notice that is already open; forecasted, undated and unusually distant/open-ended deadlines are not counted. Country and funder names are extracted only when explicitly mentioned in the headline/snippet; otherwise they remain undisclosed.

Official platform references:
- LinkedIn Posts API permissions: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api
- UNGM active procurement and partner notices: https://www.ungm.org/Public/Notice

## India-first Opportunity Radar

The public dashboard now includes a dedicated **Opportunity Radar** at `opportunities.html`, linked from the main dashboard. It separates:
- India CSR and institutional funding;
- global grants specifically searched for Indian NGOs;
- other international grants whose India eligibility must be checked;
- UN / multilateral procurement, implementing-partner and consortium leads;
- major philanthropic foundations and billionaire-scale grantmakers (monitoring directory, not presumed open);
- charity dinners, benefit auctions and fundraising galas (events, not grants).

The existing hourly workflow now includes 20 focused discovery queries and exports `opportunities.json` from the same public RSS / Grants.gov collection. The feed grows from 173 to 193 targeted searches. It retains source URLs, discovery queries, deadline extraction notes and last-scan timestamps. The existing schedule remains hourly (37 minutes past UTC / 07 minutes past IST), subject to GitHub scheduler delays.

**Strict status policy:** RSS/search results remain unverified leads; a headline deadline is not an official deadline; a global result is not assumed to accept Indian NGOs; a charity event is never displayed as a grant; procurement is kept distinct from grant funding. The system does not mark a lead as verified-open or India-eligible. Those flags stay false until primary-source and applicant-eligibility review is performed. The funder watchlist in `funder_directory.json` is a directory of official monitoring routes, not evidence that those organisations are currently accepting applications.

The collector cannot access private portals, login-only content or unpublished invitations. Automatic public-source discovery cannot replace review of the complete official call, FCRA restrictions, Indian statutory compliance or tender-specific consortium rules.

## Global Disbursement Observatory

The dashboard's **Global Disbursements** tab now displays only markets with source-backed numeric values. Countries without a verified numeric figure, partial single-donor context, and programme initiative values not confirmed as cash disbursed are removed from the displayed grid.

### Countries currently shown (15)

Australia, Bangladesh, Brazil, Canada, China, France, Germany, India, Italy, Netherlands, Pakistan, South Africa, South Korea, United Kingdom and United States.

Their figures are not a like-for-like ranking: statutory CSR expenditure, charitable donations, company-sample giving, tax-reported gifts and corporate social investment are distinct measures. Each row preserves the reported currency, period, coverage and source. Do not add them together into a global total.

## Thematic Funding Observatory

A separate **Thematic Funding** tab includes two distinct source-backed views:

- **India statutory CSR:** all 29 development-sector categories for FY 2024–25, based on company annual filings in the MCA21 registry and the Ministry of Corporate Affairs' official sector-wise statement to Rajya Sabha (answered 21 July 2026; data updated to 31 March 2026). The total is ₹40,794 crore. Top areas are Education (₹13,877.34 crore; 34.02%), Health Care (₹8,530.60 crore; 20.91%) and Environmental Sustainability (₹3,396.75 crore; 8.33%).
- **Global development philanthropy:** OECD's tracked private-philanthropy disbursements for development, 2020–2023 (USD 68.2bn, constant 2023 prices). Health receives USD 27.1bn (40%), Education USD 7.7bn (11%), and Government & Civil Society USD 5.1bn (7%). This is broader private philanthropy, not corporate CSR alone; it is context, not a global corporate-CSR total.

The dashboard shows top thematic allocations as horizontal bars and the full Indian 29-sector table with amount and share. The two datasets are kept separate because their coverage and definitions differ.

## Year-round CSR and proposal submission channels

The dashboard's **Proposal Channels** section separates:
- Standing registration / Request-for-Fund routes where organisations can create profiles or submit project requests.
- UN / multilateral partnership concept-note routes.
- Time-bound calls, tenders and annual grant windows.
- Organisations for which no public 365-day proposal intake was verified.

The directory now contains 44 curated proposal and funding routes. In addition to India CSR platforms and company channels, global coverage includes the UN Partner Portal, UNOPS Grant+, the EU Funding & Tenders Portal, Global Affairs Canada's international assistance funding, Australia's DFAT Direct Aid Program, the GEF Small Grants Programme, the African Women's Development Fund (watchlist; its last published call is closed), a JICA Philippines grassroots route, EEA Civil Society Fund Greece, and two Women’s Peace & Humanitarian Fund routes (country-level regular funding and year-round Rapid Response Window). These are not all live RFPs: entries distinguish standing portals, periodic calls, country-specific programmes and watchlists. Each entry carries applicant, geography, route and caveat notes.

The UN Partner Portal says participating agencies may review both solicited and unsolicited CSO concept notes; this does not guarantee review or funding. UNOPS Grant+ is a separate pilot funding-opportunity platform. EU calls, Global Affairs Canada opportunities and DFAT country rounds have call-specific applicant and geography rules. GEF Small Grants is delivered through country programmes with their own windows. AWDF's latest published call is closed, and the JICA example added here is Philippines-specific rather than a global or India-wide route. EEA Civil Society Fund Greece is restricted to eligible Greek CSOs and its first four calls close on 15 December 2026. WPHF's current Philippines Round 3 call closes on 31 December 2026 and is restricted to local qualifying organisations; its separate Rapid Response Window is only for urgent participation in formal peace processes, and Direct Support provides services rather than cash grants.

The directory is checked against official pages and manually maintained. The hourly source monitor now also checks the listed official URLs for reachability and publisher-side change signals. A URL health check does not establish that an organisation is currently accepting proposals; always read the funder's current instructions and deadline before submission.

### Main sources

- India Ministry of Corporate Affairs / Rajya Sabha Starred Question No. 17 (21 July 2026): https://sansad.in/getFile/annex/271/AS17_dnwJ73.pdf?source=pqars
- MCA official CSR data portal: https://mcacdm.nic.in/csr-data
- OECD, Private Philanthropy for Development — sector allocation and Figure 2.21: https://www.oecd.org/en/publications/private-philanthropy-for-development-third-edition_98e676c0-en/full-report/trends-in-private-philanthropy-for-sustainable-development_90c80705.html
- OECD report overview and global 2020–2023 totals: https://www.oecd.org/en/publications/private-philanthropy-for-development-third-edition_98e676c0-en.html

The country and thematic data are maintained as a manually curated snapshot in `disbursements.json`; neither is refreshed by the hourly news/RSS workflow. Update these figures when underlying official/statistical releases change.



## AI Intelligence and private Application CRM

An AI and private CRM interface has been added inside Proposal Mapping. The Cloudflare Worker API and D1 schema deployment instructions are in cloudflare/ai-platform/README.md. The new controls remain inactive until the Worker is deployed and its secret and D1 bindings are configured. The current public NGO-specific preset has been removed from the website source; older Git history is not rewritten by this change.
