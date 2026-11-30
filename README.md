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
- The dashboard can import JSON or CSV in the browser. Imports are session-local; to make a new dataset permanent for all visitors, update `data.json` in this repository.
- It does not fetch live grant announcements automatically. There is no verified public data feed from the user's hourly ChatGPT watch automation connected to this site.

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

## Cost

Static files are hosted by GitHub Pages. No paid API keys or AI tokens are used. GitHub account, public repository and applicable GitHub Pages usage limits are required.
