# Global CSR Intelligence Dashboard

A public, English-language CSR funding intelligence dashboard for exploring funding leads, country-level indicators and thematic funding trends.

## Publish with GitHub Pages

1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Open **Actions** and confirm that **Deploy static dashboard to GitHub Pages** completes successfully.
4. The public site will be available at: https://chaadbgr.github.io/global-csr-intelligence-dashboard/

The workflow redeploys the static site on every push to `main`. GitHub's current Pages publishing instructions: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## Data and verification

- The dashboard loads its initial snapshot from `data.json`.
- The snapshot is a starting set of leads from the conversation's research report. Recheck each call's status, dates, eligibility and source before applying.
- Funding commitments, approvals, agreements, disbursements and open calls are separate stages. Never treat a commitment as a disbursement.
- A GitHub Actions workflow checks seven public Google News RSS search feeds hourly and adds newly discovered articles to `data.json`. The schedule runs at 17 minutes past each UTC hour (47 minutes past each India Standard Time hour), subject to GitHub scheduling delays.
- RSS results are discovery leads only. They are labelled **Unverified lead** with low confidence until someone checks the funder/company/NGO/government primary source. The headline or RSS snippet does not establish that a grant was paid.
- Amount, recipient, project geography and funding stage are left undisclosed/unclear unless the public headline/snippet provides a sufficiently explicit signal. Verify details on the linked source before sharing a lead as confirmed.
- The dashboard is not directly connected to the separate ChatGPT hourly watch automation. It independently discovers public RSS results; it cannot see confidential or unpublished transfers.
- The dashboard can import JSON or CSV in the browser. Imports are session-local; to make a new dataset permanent for all visitors, update `data.json` in this repository.
- Automated records are deduplicated by source URL. Up to 600 recent records are retained.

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


## Hourly refresh and source-health monitoring

The live dashboard uses a multi-source hourly discovery and source-monitoring workflow:

1. **Public search-index discovery:** 69 targeted Google News RSS search queries cover Indian corporate CSR/foundation portals, global foundations, multilateral agencies, sector calls, and publicly indexed LinkedIn/Facebook posts. These are search-index leads—not a direct login-based scrape or a complete social-media feed. Matches remain unverified until the original publisher’s notice is checked.
2. **Official federal grant registry:** eight thematic searches use the public Grants.gov `search2` REST API for posted U.S. federal grant notices. These are shown as a separate source class, not as corporate CSR. Many are restricted by applicant type, geography or U.S. registration requirements; Indian NGOs must confirm eligibility on each official notice.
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


### Multi-source discovery limitations

- The Google News RSS search feeds include domain-specific queries for company/foundation pages and queries for public LinkedIn/Facebook posts that are indexed by the search engine. They do not provide unrestricted access to all posts on those platforms.
- LinkedIn's official Posts API restricts organisation-post retrieval to organisations where the authenticated member has an authorised company-page role; member-post retrieval is a restricted permission available only to approved developers. Facebook Page feed access for Pages not managed by the app requires the Page Public Content Access feature. The dashboard therefore does not scrape login-protected posts, private groups, browser cookies or personal accounts.
- Search snippets may be incomplete, outdated or unrelated. Each result is labelled by discovery source and verification confidence. The dashboard's current-open count requires an explicit future deadline and a notice that is already open; forecasted, undated and unusually distant/open-ended deadlines are not counted.
- U.S. Grants.gov opportunities are federal grants, not corporate CSR awards. They are included for global funding intelligence, but U.S. applicant-registration, country, agency and programme restrictions may make them ineligible for an India-based NGO.

Official platform references:
- Grants.gov API Guide: https://www.grants.gov/api/api-guide
- Grants.gov Search2 endpoint: https://www.grants.gov/api/common/search2
- LinkedIn Posts API permissions: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api
- UNGM active procurement and partner notices: https://www.ungm.org/Public/Notice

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

The directory includes official channels for the National CSR eXchange Portal, ONGC CSR, GAIL Sahaj, Azim Premji Foundation, Infosys Foundation and the UN Partner Portal, plus separate monitoring routes for IndianOil, BPCL, UNDP, WHO and UNDEF. Each entry carries eligibility notes and an explicit caveat so a portal is not mistaken for a guaranteed year-round funding window.

The UN Partner Portal says participating agencies may review both solicited and unsolicited CSO concept notes; its current participating-agency list includes WHO. UNDP is handled separately through project-specific procurement / partner calls. WHO's Alliance for Health Policy and Systems Research, by contrast, says it accepts proposals only against published calls and does not review unsolicited proposals.

The directory is checked against official pages and manually maintained. The hourly source monitor now also checks the listed official URLs for reachability and publisher-side change signals. A URL health check does not establish that an organisation is currently accepting proposals; always read the funder's current instructions and deadline before submission.

### Main sources

- India Ministry of Corporate Affairs / Rajya Sabha Starred Question No. 17 (21 July 2026): https://sansad.in/getFile/annex/271/AS17_dnwJ73.pdf?source=pqars
- MCA official CSR data portal: https://mcacdm.nic.in/csr-data
- OECD, Private Philanthropy for Development — sector allocation and Figure 2.21: https://www.oecd.org/en/publications/private-philanthropy-for-development-third-edition_98e676c0-en/full-report/trends-in-private-philanthropy-for-sustainable-development_90c80705.html
- OECD report overview and global 2020–2023 totals: https://www.oecd.org/en/publications/private-philanthropy-for-development-third-edition_98e676c0-en.html

The country and thematic data are maintained as a manually curated snapshot in `disbursements.json`; neither is refreshed by the hourly news/RSS workflow. Update these figures when underlying official/statistical releases change.

