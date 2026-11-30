#!/usr/bin/env python3
"""Discover public CSR/philanthropy news leads from public Google News RSS feeds.

RSS results are leads only: a human must verify every item against a primary source.
"""
from __future__ import annotations

import calendar
import concurrent.futures
import hashlib
import html
import json
import os
import re
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = ROOT / "data.json"
IST = ZoneInfo("Asia/Kolkata")
USER_AGENT = "GlobalCSRIntelligenceDashboard/1.0 (public RSS reader)"
MAX_AGE_DAYS = 30
MAX_RECORDS = 600
# Google News RSS is used only as a discovery index; every item remains unverified
# until the original publisher's notice is checked.
FEEDS = [
    ("India", "India CSR funding NGO grant", "en-IN", "IN"),
    ("India", '"corporate social responsibility" India NGO funding', "en-IN", "IN"),
    ("India", "India CSR RFP NGO call for proposals", "en-IN", "IN"),
    ("India", "India corporate foundation grant NGO", "en-IN", "IN"),
    ("India", '"CSR implementation partner" RFP India NGO', "en-IN", "IN"),
    ("India", '"call for proposals" corporate foundation India NGO', "en-IN", "IN"),
    ("India", 'site:ongccsr.co.in (RFP OR "call for" OR proposal)', "en-IN", "IN"),
    ("India", 'site:gailonline.com CSR (NGO OR proposal OR "call for")', "en-IN", "IN"),
    ("India", 'site:sbifoundation.in (RFP OR "call for proposals" OR EOI)', "en-IN", "IN"),
    ("India", 'site:infosys.org/infosys-foundation (grant OR "call for" OR proposal)', "en-IN", "IN"),
    ("India", 'site:azimpremjifoundation.org (grant OR "apply for a grant" OR "call for")', "en-IN", "IN"),
    ("India", 'site:yesfoundation.in (RFP OR "call for proposals" OR NGO partner)', "en-IN", "IN"),
    ("India", 'IndianOil ONGC CSR NGO project proposal implementation partner', "en-IN", "IN"),
    ("India", '"CSR project proposal" (PSU OR company OR foundation) India', "en-IN", "IN"),
    ("Global", '"corporate foundation" grants nonprofit funding', "en-US", "US"),
    ("Global", '"corporate philanthropy" grants NGO funding', "en-US", "US"),
    ("Global", '"call for proposals" corporate foundation NGO', "en-GB", "GB"),
    ("Global", 'international NGO grant "call for proposals" deadline', "en-GB", "GB"),
    ("Global", '"call for implementing partners" NGO UN 2026', "en-GB", "GB"),
    ("Global", 'WHO UNICEF UNDP grant "call for proposals" NGO', "en-GB", "GB"),
    ("Global", 'site:ungm.org/Public/Notice ("call for implementing partners" OR "grant support" OR RFP)', "en-GB", "GB"),
    ("Global", 'site:unpartnerportal.org/landing/opportunities (call OR partner OR concept note)', "en-GB", "GB"),
    ("Global", 'site:procurement-notices.undp.org ("call for proposals" OR NGO OR partner)', "en-GB", "GB"),
    ("Global", 'site:ec.europa.eu/info/funding-tenders (NGO OR civil society) "call for proposals"', "en-GB", "GB"),
    ("Global", 'site:wellcome.org/grant-funding "open" OR "funding call"', "en-GB", "GB"),
    ("Global", 'site:amplifychange.org (grant OR "opportunity grant" OR "call for")', "en-GB", "GB"),
    ("Global", 'site:rabofoundation.com "call for proposals"', "en-GB", "GB"),
    ("Global", 'site:linkedin.com/posts (CSR OR NGO OR grants) ("call for proposals" OR RFP OR funding)', "en-GB", "GB"),
    ("Global", 'site:facebook.com (CSR OR NGO OR grants) ("call for proposals" OR RFP OR funding)', "en-US", "US"),
    ("Global", 'NGO "call for proposals" funding foundation humanitarian climate health 2026', "en-GB", "GB"),
]

# Official Grants.gov search2 API. Queries focus on grant themes relevant to
# civil society and development. Results are US federal assistance listings,
# not corporate CSR; applicant eligibility must be checked in each notice.
GRANTS_API_QUERIES = [
    "community development",
    "education",
    "public health",
    "climate change",
    "environmental justice",
    "rural development",
    "workforce development",
    "food security",
]

def now_ist() -> datetime:
    return datetime.now(timezone.utc).astimezone(IST)

def clean_text(value: str) -> str:
    value = html.unescape(value or "")
    value = re.sub(r"<[^>]*>", " ", value)
    return re.sub(r"\s+", " ", value).strip()

def local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]

def child_text(node: ET.Element, name: str) -> str:
    for child in list(node):
        if local_name(child.tag) == name:
            return clean_text("".join(child.itertext()))
    return ""

def parse_pubdate(value: str) -> datetime | None:
    if not value:
        return None
    try:
        dt = parsedate_to_datetime(value)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        return None

def looks_like_funding_announcement(title: str, description: str) -> bool:
    text = f"{title} {description}".lower()
    # Exclude explainers, generic donor lists and hypothetical questions.
    excluded = (
        "how to", "7 steps", "who gives", "which donors", "can an ngo",
        "how can", "who pays", "donor calendar", "finding grants",
        "grant guide", "fundraising guide", "what is", "checklist"
    )
    title_lower = title.lower().strip()
    numbered_listicle = bool(re.match(r"^\d+\s+(steps|international|corporate|foundations|grantmakers|donors|ways|reasons|companies|african)", title_lower))
    if (any(term in text for term in excluded)
            or "?" in title
            or title_lower.startswith(("how ", "which ", "who ", "can ", "what "))
            or numbered_listicle
            or "icmr " in title_lower
            or title_lower.startswith(("mca proposes",))
            or re.match(r"^\d+%", title_lower)):
        return False
    signals = (
        "announc", "launch", "award", "grant", "fund", "disburs",
        "sanction", "approv", "commit", "pledge", "donat", "partnership",
        "mou", "agreement", "call", "rfp", "eoi", "invite", "selected",
        "recipient", "beneficiar"
    )
    return any(term in text for term in signals)

def is_actionable_funding_item(title: str, description: str, query: str = "") -> bool:
    """Keep concrete funding events and application calls; reject general donor-advice articles."""
    headline = clean_text(title).lower()
    text = f"{headline} {clean_text(description).lower()}"
    if re.match(r"^(which|who|how|where|why|can|what|before|7 steps|8 ways|\d+ (foundations|grantmakers))\b", headline):
        return False
    call = re.search(r"\b(call for proposals|call for applications|applications? (are )?open|invites? proposals|request for proposals|\brfp\b|\beoi\b|open call|seeking (an? )?(ngo|partner|implementing partner))\b", text)
    event = re.search(r"\b(awards?|awarded|approves?|approved|sanctions?|sanctioned|disburses?|disbursed|commits?|committed|pledges?|pledged|donates?|donated|released|announced|launches?|signed)\b", text)
    supplier_procurement = re.search(r"\b(vehicle insurance|insurance services|supply of|procurement of goods|purchase of|vendor registration|construction works|office supplies|hardware supply|software development services|individual consultant|consultancy services|third.party services|facility management|vehicle maintenance)\b", text)
    implementing_call = re.search(r"\b(call for proposals|call for applications|call for implementing partners|implementing partner|ngo partner|non.?profit|civil society|community organisation|community organization|grant support.call for proposal)\b", text)
    if supplier_procurement and not implementing_call:
        return False
    if "site:linkedin.com" in query.lower() or "site:facebook.com" in query.lower():
        social_open_call = re.search(r"\b(open call|call for proposals|call for applications|applications? (are )?open|apply now|request for proposal|\brfp\b|deadline|submissions? open|invites? applications)\b", text)
        social_target = re.search(r"\b(ngo|non.?profit|charity|civil society|community (?:group|organisation|organization)|implementing partner|women.led|youth.led|social enterprise|foundation|registered organisation|registered organization)\b", text)
        if not (social_open_call and social_target):
            return False
    money = re.search(r"(\$|₹|€|£)\s?\d|\b(?:INR|USD|EUR|GBP|Rs\.?)\s?\d|\b\d[\d,]*(?:\.\d+)?\s?(?:lakh|lakhs|crore|crores|million|billion|thousand)\b", text)
    named_target = re.search(r"\b(to|for|towards)\b.{0,100}\b(ngo|nonprofit|charit|project|programme|program|community|organization|organisation|school|hospital|beneficiar|farmers|women|children|initiative)\b", text)
    partnership = re.search(r"\b(partners? with|partnership with|agreement signed|mou signed)\b", text)
    grant_award_amount = re.search(r"\b(grants?|awards?)\b.{0,60}(\$|₹|€|£)\s?\d", text)
    return bool(call or grant_award_amount or (event and (money or named_target or partnership)))


def extract_deadline(text: str) -> str | None:
    """Extract a clearly labelled closing/deadline date; never guess from an arbitrary date."""
    plain = clean_text(text)
    patterns = [
        r"\b(?:current\s+)?closing date(?: for applications)?\s*[:\-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})",
        r"\b(?:application )?deadline\s*[:\-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})",
        r"\b(?:due date|close date)\s*[:\-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})",
        r"\b(?:current\s+)?closing date(?: for applications)?\s*[:\-]?\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})",
        r"\b(?:application )?deadline\s*[:\-]?\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})",
        r"\b(?:due date|close date)\s*[:\-]?\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})",
        r"\b(?:current\s+)?closing date(?: for applications)?\s*[:\-]?\s*(\d{4}-\d{2}-\d{2})",
        r"\b(?:application )?deadline\s*[:\-]?\s*(\d{4}-\d{2}-\d{2})",
    ]
    for pattern in patterns:
        match = re.search(pattern, plain, re.I)
        if not match:
            continue
        raw = match.group(1).replace(",", "").strip()
        for fmt in ("%m/%d/%Y", "%m-%d-%Y", "%B %d %Y", "%b %d %Y", "%Y-%m-%d"):
            try:
                return datetime.strptime(raw, fmt).date().isoformat()
            except ValueError:
                pass
    return None


def is_future_deadline(deadline: str | None) -> bool:
    if not deadline:
        return False
    try:
        return datetime.strptime(deadline[:10], "%Y-%m-%d").date() >= datetime.now(timezone.utc).date()
    except ValueError:
        return False


def parse_grants_date(value: str) -> str | None:
    raw = clean_text(str(value or ""))
    for fmt in ("%m/%d/%Y", "%m-%d-%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(raw, fmt).date().isoformat()
        except ValueError:
            continue
    return None


def find_grants_hits(payload: object) -> list[dict]:
    """Find the Grants.gov search2 oppHits array without assuming one response wrapper."""
    found: list[dict] = []
    def walk(node: object) -> None:
        if isinstance(node, dict):
            for key, value in node.items():
                if str(key).lower() == "opphits" and isinstance(value, list):
                    found.extend(x for x in value if isinstance(x, dict))
                else:
                    walk(value)
        elif isinstance(node, list):
            for item in node:
                walk(item)
    walk(payload)
    if found:
        return found
    if isinstance(payload, list):
        return [x for x in payload if isinstance(x, dict) and (x.get("opportunityId") or x.get("title"))]
    return []


def fetch_grants_api(keyword: str) -> tuple[list[dict], str | None]:
    """Read official Grants.gov search2 results; no login or API key is required."""
    url = "https://api.grants.gov/v1/api/search2"
    body = {
        "keyword": keyword,
        "fundingInstrument": "G",
        "status": "posted",
        "maxResults": 100,
        "startRecordNum": 0,
    }
    encoded = json.dumps(body).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=encoded,
        method="POST",
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
            "Content-Type": "application/json",
        },
    )
    try:
        context = ssl.create_default_context()
        system_bundle = Path("/etc/ssl/certs/ca-certificates.crt")
        if system_bundle.exists():
            context = ssl.create_default_context(cafile=str(system_bundle))
        with urllib.request.urlopen(request, timeout=40, context=context) as response:
            raw = response.read(12_000_000)
        payload = json.loads(raw.decode("utf-8"))
    except Exception as exc:
        return [], f"Grants.gov API · {keyword}: {type(exc).__name__}: {str(exc)[:200]}"

    if not isinstance(payload, (dict, list)):
        return [], f"Grants.gov API · {keyword}: unexpected response type"
    error_code = payload.get("errorCode") if isinstance(payload, dict) else None
    if error_code not in (None, 0, "0", "SUCCESS"):
        message = payload.get("msg") or payload.get("message") or payload.get("errorMessage") or "API returned a non-zero error"
        return [], f"Grants.gov API · {keyword}: {error_code} · {str(message)[:180]}"

    hits = find_grants_hits(payload)
    today = datetime.now(timezone.utc).astimezone(IST).date()
    found: list[dict] = []
    for hit in hits:
        title = clean_text(str(hit.get("title") or hit.get("opportunityTitle") or ""))
        if not title:
            continue
        status = clean_text(str(hit.get("status") or hit.get("oppStatus") or hit.get("opportunityStatus") or "")).lower()
        document_type = clean_text(str(hit.get("documentType") or hit.get("docType") or "Grants Notice"))
        # Ignore non-grant notices even if a search result unexpectedly includes them.
        if "grant" not in document_type.lower() and document_type:
            continue
        close_date = parse_grants_date(str(hit.get("closeDate") or hit.get("close_date") or ""))
        open_date = parse_grants_date(str(hit.get("openDate") or hit.get("open_date") or ""))
        if status and status not in ("posted", "open", "active"):
            continue
        if close_date:
            close_day = datetime.strptime(close_date, "%Y-%m-%d").date()
            if close_day < today:
                continue
        elif status not in ("posted", "open", "active"):
            continue

        agency = clean_text(str(hit.get("agency") or hit.get("agencyName") or hit.get("agencyCode") or "US federal agency"))
        opportunity_id = str(hit.get("opportunityId") or hit.get("id") or "").strip()
        opportunity_number = str(hit.get("opportunityNumber") or hit.get("opportunityNumberCode") or "").strip()
        link = str(hit.get("grantsGovUrl") or hit.get("url") or "").strip()
        if not link and opportunity_id:
            link = "https://www.grants.gov/search-results-detail/" + urllib.parse.quote(opportunity_id)
        if not link:
            continue
        listing_text = " ".join(str(hit.get(k) or "") for k in ("title", "agency", "agencyCode", "description", "cfdaNumbers"))
        date_value = open_date or now_ist().date().isoformat()
        published = datetime.strptime(date_value, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        found.append({
            "publication_date": published.astimezone(IST).isoformat(timespec="seconds"),
            "published_at_utc": published.isoformat(timespec="seconds"),
            "funder": agency,
            "recipient": "Eligible applicant to be confirmed",
            "programme": title,
            "purpose": clean_text(str(hit.get("description") or ""))[:1000] or "Official Grants.gov federal grant opportunity. Open the notice to review full programme details.",
            "country": "United States",
            "geography": "United States federal programme; confirm whether non-US / India-based applicants are eligible",
            "theme": infer_theme(listing_text),
            "amount": extract_amount(listing_text),
            "stage": "Open RFP" if close_date else "Potential RFP · deadline unverified",
            "deadline": close_date or "Check official Grants.gov notice",
            "source_publication": "Grants.gov · official federal grant registry",
            "source_url": link,
            "confidence": "Official Grants.gov API result; applicant eligibility, full deadline and current notice status must be confirmed on the official listing",
            "record_type": "Official registry lead — verification pending",
            "feed_region": "United States",
            "feed_query": keyword,
            "discovery_method": "Official Grants.gov REST API",
            "opportunity_number": opportunity_number,
            "opportunity_id": opportunity_id,
            "agency_code": clean_text(str(hit.get("agencyCode") or "")),
            "assistance_listing_numbers": hit.get("cfdaNumbers") or hit.get("assistanceListings") or [],
        })
    return found, None

def main() -> int:
    try:
        payload = json.loads(DATA_FILE.read_text(encoding="utf-8"))
        if isinstance(payload, list):
            data = {"records": payload}
        elif isinstance(payload, dict):
            data = payload
        else:
            raise ValueError("data.json must contain an object or array")
    except FileNotFoundError:
        data = {"records": []}

    records = data.get("records", [])
    if not isinstance(records, list):
        raise ValueError("data.json 'records' must be an array")

    # Remove older RSS listicles, explainers and hypothetical questions that
    # slipped into earlier discovery runs; keep curated starter records intact.
    records = [
        r for r in records
        if not (
            isinstance(r, dict)
            and r.get("record_type") == "Unverified lead"
            and not looks_like_funding_announcement(r.get("programme", ""), r.get("purpose", ""))
        )
    ]

    # Prune generic donor-advice articles captured by earlier broad searches; preserve the hand-curated snapshot.
    before_prune = len(records)
    records = [r for r in records if not (isinstance(r, dict) and "unverified" in str(r.get("record_type", "")).lower() and not is_actionable_funding_item(str(r.get("programme", "")), str(r.get("purpose", ""))))]
    removed_irrelevant_leads = before_prune - len(records)
    existing = {stable_key(r) for r in records if isinstance(r, dict)}
    discovered: list[dict] = []
    feed_errors: list[str] = []
    successful_feeds = 0
    feed_counts = []

    feed_jobs = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        for feed in FEEDS:
            feed_jobs.append((feed, pool.submit(fetch_feed, *feed), "news"))
        for keyword in GRANTS_API_QUERIES:
            feed_jobs.append((("United States", keyword), pool.submit(fetch_grants_api, keyword), "grants_api"))

        completed = []
        for feed, future, feed_type in feed_jobs:
            try:
                items, error = future.result()
            except Exception as exc:
                items, error = [], f"{feed[0]}: {type(exc).__name__}: {str(exc)[:180]}"
            if error:
                feed_errors.append(error)
            else:
                successful_feeds += 1
            added = 0
            for item in items:
                key = stable_key(item)
                if key in existing:
                    continue
                existing.add(key)
                discovered.append(item)
                added += 1
            query_label = feed[1]
            source_type = "Official Grants.gov REST API" if feed_type == "grants_api" else "Public news / social search index"
            completed.append({
                "region": feed[0],
                "query": query_label,
                "source_type": source_type,
                "items_seen": len(items),
                "new_items": added,
                "error": error,
            })
    feed_counts = completed

    # Keep the newest discoveries while preserving the hand-curated starter snapshot.
    all_records = records + discovered
    all_records.sort(key=lambda r: r.get("publication_date", ""), reverse=True)
    data["records"] = all_records[:MAX_RECORDS]
    now = now_ist()
    data["updated_at"] = now.isoformat(timespec="seconds")
    data["last_run_at"] = now.isoformat(timespec="seconds")
    run_id = os.getenv("GITHUB_RUN_ID", "")
    repo = os.getenv("GITHUB_REPOSITORY", "chaadbgr/global-csr-intelligence-dashboard")
    run_url = f"https://github.com/{repo}/actions/runs/{run_id}" if run_id else ""
    data["automation"] = {
        "method": "Official Grants.gov REST API + public news/social search index",
        "run_id": run_id,
        "run_url": run_url,
        "frequency": "Hourly GitHub Actions schedule (subject to GitHub scheduling delays)",
        "feeds_configured": len(FEEDS) + len(GRANTS_API_QUERIES),
        "news_search_feeds_configured": len(FEEDS),
        "official_registry_queries_configured": len(GRANTS_API_QUERIES),
        "feeds_succeeded": successful_feeds,
        "feed_errors": feed_errors,
        "feed_counts": feed_counts,
        "new_leads_added": len(discovered),
        "irrelevant_legacy_leads_pruned": removed_irrelevant_leads,
        "verification_policy": "News/social-index items are unverified leads; official Grants.gov entries require applicant-eligibility and current-deadline checks.",
    }
    data["data_note"] = (
        "Automated discovery runs hourly across the official Grants.gov REST API and public news/social search indexes. Search-index results are leads, not verified grants. "
        "Confirm each item on the funder/company/NGO/government primary source before relying on it. "
        "Amounts, recipients, locations and funding stages are not inferred when absent or ambiguous. "
        "Private, login-restricted or unindexed social posts and unpublished transfers are not visible to this collector. "
        "Country and thematic statistical source pages are checked separately each hour; their reported figures change only when publishers release new data."
    )
    DATA_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "run_at": now.isoformat(timespec="seconds"),
        "feeds_configured": len(FEEDS),
        "feeds_succeeded": successful_feeds,
        "new_leads_added": len(discovered),
        "google_news_queries": len(FEEDS),
        "official_registry_queries": len(GRANTS_API_QUERIES),
        "feed_errors": feed_errors,
    }, ensure_ascii=False, indent=2))
    # Treat partial feed outages as a successful run; the workflow logs them in data.json.
    return 0

if __name__ == "__main__":
    sys.exit(main())
