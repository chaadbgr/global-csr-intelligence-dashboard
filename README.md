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

The dashboard includes a separate **Global Disbursements** tab with a searchable and filterable matrix of **42 priority countries / markets** across Asia-Pacific, Europe, North America, Latin America, the Middle East and Africa.

### Quantified country indicators currently included

- **India:** ₹40,794 crore statutory CSR expenditure in FY 2024–25. The latest MCA21 company-filing total is disclosed in a Ministry of Corporate Affairs parliamentary answer; five-year annual trend from FY 2020–21 through FY 2024–25 is included.
- **United States:** US$43.67 billion corporate charitable giving estimate for 2025 (Giving USA / Indiana University).
- **China:** RMB 98.3 billion corporate donations received by charitable organisations in 2024 (Giving China 2025, Tsinghua University).
- **South Korea:** KRW 5.384 trillion social-contribution expenditure by 325 disclosing major companies in 2024 (Korea Enterprises Federation survey).
- **France:** €3.0 billion in company-declared mécénat donations in 2023; Admical separately estimates wider company support, including undeclared donations, at €3.8 billion.
- **United Kingdom:** £4.26 billion estimated business charitable giving in 2024 (CAF).
- **South Africa:** R13.1 billion estimated corporate social investment expenditure in 2025 (Trialogue).
- **Australia:** A$1.5 billion contributions by the top 50 corporate givers in FY 2024 (GivingLarge).
- **Bangladesh:** BDT 464.33 crore CSR expenditure in FY 2024–25 by banks and finance companies combined, based on Bangladesh Bank reporting. This is limited to regulated financial institutions, not all corporate CSR.
- **Pakistan:** approximately PKR 14 billion CSR contributions by OICCI member companies in FY 2023–24. This is a member-company cohort, not a national total.
- **Brazil:** R$4.3 billion in private social investment mobilised by companies and business organisations in the 2024 GIFE Census cohort.
- **Netherlands:** €1.751 billion estimated corporate giving in 2022.
- **Canada:** C$4.184 billion in corporate charitable donations and gifts reported in tax year 2023; includes tax-deduction/carry-forward effects and is not a pure cash-disbursement measure.
- **Germany:** approximately €1.0 billion indicative 2024 estimate derived by DZI from a limited charity-index sample; low confidence.
- **Italy:** €567.1 million historic 2020 corporate contribution estimate (partial research synthesis; not current).
- **Saudi Arabia:** more than SAR 5 billion reported value of social-responsibility initiatives on the national platform as of a 2026 ministry announcement. This is **not confirmed cash disbursement** and is labelled separately.
- Japan and Hong Kong SAR have major-giver context notes, but no national aggregate is inferred from individual institutions or companies.

The rest of the 40-market roster remains visible with **Not publicly comparable / no national aggregate verified** where a reliable current country-wide figure was not found. This is a data gap, never zero spending.

### Methodology and interpretation

- The roster is a priority-market coverage list, **not a global country ranking** and not a census of every sovereign state.
- Statutory CSR expenditure, corporate donations, business giving, CSI, company samples and tax-deducted gifts are different measures.
- Do not add values across currencies, years or incompatible definitions. The dashboard does **not** publish a fabricated single worldwide CSR total.
- Company cohorts, one major corporate giver and initiative values are clearly labelled; none is presented as a whole-country cash disbursement total.
- No hidden FX conversion is used. Amounts remain in the original reported currency.
- Global benchmarks from OECD and WEF are shown separately from country totals.
- `disbursements.json` is a manually curated source snapshot. It is not refreshed by the hourly news/RSS workflow; update it when official statistical releases change.

### Main sources

- India Ministry of Corporate Affairs / Rajya Sabha CSR expenditure disclosure: https://sansad.in/getFile/annex/271/AU1806_CtxdCE.pdf?source=pqars
- MCA Corporate Data Management CSR portal: https://mcacdm.nic.in/csr-data
- Giving USA / Indiana University: https://news.iu.edu/philanthropy/live/news/51662-giving-usa-us-charitable-giving-rose-to-61720
- Tsinghua University — Giving China 2025: https://www.sppm.tsinghua.edu.cn/info/1059/9090.htm
- Korea Enterprises Federation: https://www.fki.or.kr/kor/news/statement_detail.do?bbs_id=00036810&category=ST
- Admical France: https://admical.org/contenu/barometre-du-mecenat-dentreprise-2024
- CAF UK Corporate Giving Report: https://www.cafonline.org/docs/default-source/corporate-giving-reports-ftse-reports/caf_corporate_giving_report_2025.pdf
- Trialogue South Africa: https://trialogueknowledgehub.co.za/handbook-2025-state-of-csi-in-south-africa/
- Philanthropy Australia / GivingLarge: https://www.philanthropy.org.au/news-and-stories/corporate-giving-grows-to-1-5-billion-givinglarge-report/
- GIFE Brazil Census: https://gife.org.br/censo-gife-2024-2025-investimento-social-empresarial/
- Bangladesh Bank Annual Report 2024–25: https://www.bb.org.bd/pub/annual/anreport/ar2024-2025.pdf
- OICCI Pakistan CSR Report 2023–24: https://www.oicci.org/app/media/2025/04/CSR-report-2024.pdf
- Canada Revenue Agency: https://www.canada.ca/en/revenue-agency/programs/about-canada-revenue-agency-cra/income-statistics-gst-hst-statistics/t2-corporate-statistics/corporate-statistical-tables-2018-2023-tax-years.html
- ERNOP Netherlands: https://ernop.eu/knowledge-portal/countries/netherlands-geu/
- DZI Germany: https://www.dzi.de/wp-content/uploads/2025/12/DZI-Spenden-Almanach-2025_0.pdf
- OECD development philanthropy: https://www.oecd.org/content/dam/oecd/en/publications/reports/2026/03/private-philanthropy-for-development-third-edition_c4f4bea1/98e676c0-en.pdf
- WEF selected-market benchmark: https://www3.weforum.org/docs/WEF_The_Role_of_Corporate_Philanthropy_in_Accelerating_Climate_and_Nature_Transitions_2024.pdf

## Cost

Static files are hosted by GitHub Pages. No paid API keys or AI tokens are used. GitHub account, public repository and applicable GitHub Pages usage limits are required.
