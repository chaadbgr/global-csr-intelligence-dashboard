# Global CSR Intelligence Dashboard

A free, static, English-language CSR funding intelligence dashboard. It uses plain HTML, CSS and JavaScript and requires no paid hosting, AI API, database subscription or AI tokens.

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
- The workflow uses Python's standard library and GitHub's built-in Actions token. It does not use paid APIs, paid feeds, third-party Python packages, or AI tokens.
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


## Global Disbursement Observatory

The dashboard includes a separate **Global Disbursements** tab. It does not calculate a single worldwide CSR total because the public country datasets found use different definitions and reporting years.

### Included reference series

- **India:** ₹144,159.05 crore of development-related CSR expenditure over FY 2019–20 to FY 2023–24, based on MCA21 annual company filings disclosed in a parliamentary answer. The MCA Corporate Data Management portal separately exposes company/state/district/sector CSR reporting through FY 2024–25.
- **United States:** US$43.67 billion estimated corporate charitable giving in 2025, as reported by Giving USA / Indiana University. This is broader corporate charitable giving, not a statutory CSR measure directly comparable with India.
- **OECD development philanthropy:** US$68.2 billion in domestic and cross-border development philanthropy during 2020–2023, across a dataset/report covering 506 philanthropic organisations. This is not all corporate CSR worldwide.
- **Russia:** no nationally comprehensive, comparable public corporate CSR disbursement aggregate was verified for this release. The dashboard shows a reporting gap, not zero.
- **Historical global context:** the WEF's approximate US$71 billion 2022 corporate-philanthropy estimate covers selected markets and includes non-cash/in-kind contributions. It is not a cash-only global CSR disbursement total.

### Interpretation rules

- Never add the India, US and OECD indicators together: they represent different populations, definitions, periods and currencies.
- Do not treat commitments, announced budgets, awards or open calls as disbursements.
- A missing country figure means **not publicly comparable / not disclosed**, not zero.
- Amounts are shown in their original reported currency; no implied exchange-rate conversion is applied.
- The disbursement reference file `disbursements.json` is manually curated from the linked public statistical sources. It is not refreshed by the hourly news/RSS workflow. Update it when the underlying official statistical releases change.

### Key source links

- MCA official CSR data: https://mcacdm.nic.in/csr-data
- Government of India / PIB five-year CSR expenditure series: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2226018&lang=3&reg=3
- Giving USA / Indiana University 2025 corporate giving estimate: https://news.iu.edu/philanthropy/live/news/51662-giving-usa-us-charitable-giving-rose-to-61720
- OECD Private Philanthropy for Development (Third Edition): https://www.oecd.org/content/dam/oecd/en/publications/reports/2026/03/private-philanthropy-for-development-third-edition_c4f4bea1/98e676c0-en.pdf
- World Economic Forum corporate philanthropy benchmark: https://www3.weforum.org/docs/WEF_The_Role_of_Corporate_Philanthropy_in_Accelerating_Climate_and_Nature_Transitions_2024.pdf

## Cost

Static files are hosted by GitHub Pages. No paid API keys or AI tokens are used. GitHub account, public repository and applicable GitHub Pages usage limits are required.
