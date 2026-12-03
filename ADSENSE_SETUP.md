# Google AdSense preparation

The AdSense integration is prepared on this branch and remains inactive. The publisher ID and all ad-unit IDs are blank, and all activation switches default to false. No ads.txt file is included.

## Domain and hosting

The dashboard is published by GitHub Actions to GitHub Pages from the repository root. The current README names the GitHub Pages URL, and the root does not contain a CNAME file. This repository therefore does not evidence a configured custom domain. Google's AdSense site URL must be a standard domain without a path; the current GitHub Pages URL includes a repository path and is not suitable for AdSense registration. Google only allows subdomains for specified host-partner sites. See Google's [site URL requirements](https://support.google.com/adsense/answer/2784438?hl=en).

Before registering a new domain, confirm whether you own and still use ashrujitadvisory.services. That domain is referenced by the account authentication allowlist and the contact form's thank-you redirect. The authentication service also restricts Google sign-in to that origin and its www host. A new domain needs coordinated updates to the Pages custom-domain configuration, the authentication service's CORS and Google-origin allowlists, the Google sign-in client, and the contact form redirect. Do not change DNS until the selected domain and those dependent settings are ready.

After confirming the domain, set it in the repository's GitHub Pages settings and publish the matching CNAME file at the repository root through the Actions artifact. Add only the DNS records GitHub Pages specifies for the chosen apex or subdomain, then enable HTTPS. Keep the site hosted on GitHub Pages; the Cloudflare Worker in this repository is a scheduler and API service, not the website host.

## Account and site approval

1. Use the Google account that will own the AdSense publisher account.
2. Register at https://adsense.google.com/start/ and select the correct payments country and account type. Google says the country or territory must be where you live and can receive its mailed PIN, and it cannot be changed later. An individual account pays the account holder; an organization account pays the organization. Enter the legal payee name, postal address, phone, tax and payment details directly in Google. Do not put private payment or identity information in this repository or send it in chat. See Google's [account setup](https://support.google.com/adsense/answer/7402253) and [payment information](https://support.google.com/adsense/answer/47333).
3. Add the confirmed standard custom domain as the site in AdSense. Connect it using the verification method Google presents, such as its ad-code snippet, a meta tag or Search Console ownership verification. If Google asks for the AdSense site tag, enter the publisher ID in adsense-config.js and set verificationOnly to true. Keep adsEnabled false; this mode loads the Google verification tag only and does not create ad units or send slot requests.
4. Request the site review. Google says review usually takes a few days but can take 2–4 weeks. Google may also require identity verification before ads and payments are enabled. See [Connect your site to AdSense](https://support.google.com/adsense/answer/7584263).

## Create ad units and enable delivery

The reusable responsive placements are dashboardTop, dashboardInFeed, and opportunitiesTop. The first two sit on the shared dashboard content, so they are eligible while viewing ordinary public dashboard content whether signed out or signed in. They are hidden while login/OTP/authentication screens or private company-research and proposal-mapping tools are open. The Opportunity Radar placement is public content. Contact forms, account/security flows, and payment/checkout screens have no placements.

After the site is approved, create the matching responsive display ad units in AdSense and copy each real unit ID into the corresponding slot in adsense-config.js. Then set siteApproved, consentConfigured and adsEnabled to true, set verificationOnly to false, and keep the publisher ID in the ca-pub- format Google provides. The config is public browser code; never place secrets in it. Test the consent message and ad suppression before enabling ads for all visitors.

For personalised ads shown to users in the EEA, UK or Switzerland, use a Google-certified consent-management platform that integrates with the IAB Transparency and Consent Framework. Google's Privacy & Messaging consent tools are available in AdSense. Requirements may differ by region; configure the consent flow for the site's actual audience and applicable laws before serving ads. See Google's [publisher consent requirements](https://support.google.com/adsense/answer/13554116).

## ads.txt instructions

Do not create or publish ads.txt while there is no AdSense publisher ID. Once AdSense provides the authorised seller line, create a plain-text file named ads.txt in the repository root and copy the exact line from the AdSense account. Do not publish sample, guessed or placeholder IDs. The Pages workflow uploads the repository root, so the deployed file will be available at https://YOUR-REGISTERED-DOMAIN/ads.txt after the domain is live. Confirm that exact URL returns the Google-generated text after deployment. See Google's [ads.txt guide](https://support.google.com/adsense/answer/9785052).

## Privacy and deployment

The privacy.html page describes the ad-related disclosures and the currently visible contact and account data flows. The repository does not define a retention period for account or enquiry records; the site operator should confirm the retention and service-provider details in that notice before AdSense is activated.

The GitHub Pages workflow now includes the new configuration, loader, styling, privacy page, setup instructions, CNAME and ads.txt in its deployment triggers. It syntax-checks the shared JavaScript and checks that privacy.html is present. Merge this branch to main only after reviewing the privacy notice and confirming the domain and authentication-origin plan.
