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

# Official Grants.gov new-opportunity RSS feeds. These are government registry
# listings, not third-party news summaries. They are relevant primarily to US
# federal funding and still require applicant-eligibility checks.
NATIVE_RSS_FEEDS = [
    ("Grants.gov · New opportunities by agency", "https://www.grants.gov/rss/GG_NewOppByAgency.xml"),
    ("Grants.gov · New opportunities by category", "https://www.grants.gov/rss/GG_NewOppByCategory.xml"),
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


def fetch_native_rss(feed_name: str, url: str) -> tuple[list[dict], str | None]:
    parts = urllib.parse.urlsplit(url)
    candidates = [url]
    for host in ("www07.grants.gov", "grants.gov"):
        if parts.hostname != host:
            candidates.append(urllib.parse.urlunsplit((parts.scheme, host, parts.path, parts.query, parts.fragment)))
    payload = None
    last_error = None
    for candidate in candidates:
        request = urllib.request.Request(candidate, headers={"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml"})
        try:
            context = ssl.create_default_context()
            system_bundle = Path("/etc/ssl/certs/ca-certificates.crt")
            if system_bundle.exists():
                context = ssl.create_default_context(cafile=str(system_bundle))
            with urllib.request.urlopen(request, timeout=30, context=context) as response:
                payload = response.read(12_000_000)
            if payload:
                break
        except Exception as exc:
            last_error = f"{type(exc).__name__}: {str(exc)[:180]}"
    if not payload:
        return [], f"{feed_name}: {last_error or 'feed unavailable'}"
    try:
        root = ET.fromstring(payload)
        items = [node for node in root.iter() if local_name(node.tag) in ("item", "entry")]
        found = []
        today = datetime.now(timezone.utc).date()
        for item in items:
            title = child_text(item, "title")
            link = child_text(item, "link")
            if not link:
                for child in list(item):
                    if local_name(child.tag) == "link":
                        link = child.attrib.get("href", "")
                        if link:
                            break
            pub = child_text(item, "pubDate") or child_text(item, "published") or child_text(item, "updated")
            description = child_text(item, "description") or child_text(item, "summary") or child_text(item, "content")
            published = parse_pubdate(pub)
            if not title or not link:
                continue
            if not published:
                # Atom feeds sometimes use ISO-8601 timestamps.
                try:
                    published = datetime.fromisoformat(pub.replace("Z", "+00:00")).astimezone(timezone.utc)
                except Exception:
                    continue
            if published.date() < today - timedelta(days=MAX_AGE_DAYS):
                continue
            fulltext = f"{title} {description}"
            # The feed itself is an official grant registry, but retain only
            # opportunities likely to matter to nonprofit/social-development applicants.
            relevance = r"non.?profit|non.?government|ngo|community|education|health|environment|climate|rural|agricultur|women|youth|children|humanitarian|social|housing|food|water|workforce|training|tribal|indigenous|arts|culture|justice|economic development|public health|disaster|conservation"
            if not re.search(relevance, fulltext, re.I):
                continue
            deadline = extract_deadline(fulltext)
            if deadline and not is_future_deadline(deadline):
                continue
            found.append({
                "publication_date": published.astimezone(IST).isoformat(timespec="seconds"),
                "published_at_utc": published.isoformat(timespec="seconds"),
                "funder": "Not disclosed in feed",
                "recipient": "Eligible applicant to be verified",
                "programme": title,
                "purpose": description[:1200] or "Official Grants.gov opportunity listing. Open the source notice to review programme scope.",
                "country": "United States",
                "geography": "United States; confirm whether non-US applicants are eligible",
                "theme": infer_theme(fulltext),
                "amount": extract_amount(fulltext),
                "stage": "Open RFP" if is_future_deadline(deadline) else "Unclear",
                "deadline": deadline or "Check official notice",
                "source_publication": "Grants.gov",
                "source_url": resolve_publisher_url(link),
                "confidence": "Official Grants.gov registry feed; confirm applicant eligibility, deadline and current status in the notice",
                "record_type": "Official registry lead — verification pending",
                "feed_region": "United States",
                "feed_query": feed_name,
                "discovery_method": "Official Grants.gov RSS",
            })
        return found, None
    except Exception as exc:
        return [], f"{feed_name}: XML parse {type(exc).__name__}: {str(exc)[:180]}"


def infer_stage(text: str) -> str:
    t = text.lower()
    if re.search(r"\b(call for proposals|call for application|applications? (are )?open|invites? proposals|request for proposals|\brfp\b|\beoi\b|apply now|grants? programme open)\b", t):
        return "Open RFP"
    if re.search(r"\b(disbursed|funds transferred to|grant payment released|funds released to beneficiaries|donation paid to)\b", t):
        return "Disbursed"
    if re.search(r"\b(agreement signed|signed an? (grant )?agreement|mou signed|memorandum of understanding signed)\b", t):
        return "Agreement signed"
    if re.search(r"\b(approves?|approved|sanctioned|board approval|grant awarded|awarded a grant|selected for funding)\b", t) or re.search(r"\b(awards?|awarded|grants?)\b.{0,60}(\$|grant|nonprofit|ngo|fund)", t):
        return "Approved / sanctioned"
    if re.search(r"\b(committed|commitment of|pledged|pledges|will invest|commits? .* to)\b", t):
        return "Committed"
    return "Unclear"

def extract_amount(text: str) -> str:
    """Extract only a currency amount explicitly printed in the source text."""
    match = re.search(
        r"(US\$|USD|INR|Rs\.?|₹|EUR|€|GBP|£|\$)\s?[\d,]+(?:\.\d+)?(?:\s?(?:lakh|lakhs|crore|crores|million|billion|thousand))?",
        text,
        re.I,
    )
    return match.group(0).strip() if match else "Not disclosed"


def infer_theme(text: str) -> str:
    t = text.lower()
    themes = []
    checks = [
        ("Education / skills", r"education|school|scholarship|learning|skill|vocational|training"),
        ("Health / nutrition", r"health|hospital|medical|nutrition|maternal|child health|diagnostic"),
        ("Climate / environment", r"climate|environment|conservation|water|waste|renewable|forest|biodiversity"),
        ("Livelihoods / agriculture", r"livelihood|agricultur|farmer|fpo|rural enterprise|employment"),
        ("Women / gender", r"women|girl child|gender|female|self.help group|shg"),
        ("Youth", r"youth|young people|adolescent"),
        ("Humanitarian / disaster relief", r"disaster|flood|cyclone|drought|relief|humanitarian"),
        ("Digital inclusion / technology", r"digital|technology|ai |artificial intelligence|connectivity"),
    ]
    for label, pattern in checks:
        if re.search(pattern, t):
            themes.append(label)
    return "; ".join(themes) if themes else "Not classified from headline"

def stable_key(record: dict) -> str:
    url = (record.get("source_url") or "").strip()
    if url:
        return hashlib.sha256(url.encode("utf-8")).hexdigest()
    raw = "|".join([
        (record.get("programme") or "").lower(),
        (record.get("source_publication") or "").lower(),
        (record.get("publication_date") or "")[:10],
    ])
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()

def make_feed_url(query: str, hl: str, gl: str) -> str:
    params = urllib.parse.urlencode({
        "q": query, "hl": hl, "gl": gl, "ceid": f"{gl}:{hl.split('-')[0]}"
    })
    return "https://news.google.com/rss/search?" + params

def resolve_publisher_url(url: str) -> str:
    if "news.google.com/rss/articles/" not in (url or ""):
        return url
    try:
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,*/*"})
        with urllib.request.urlopen(request, timeout=12) as response:
            final_url = response.geturl()
        if final_url and urllib.parse.urlsplit(final_url).hostname not in ("news.google.com", "news.googleusercontent.com"):
            return final_url
    except Exception:
        pass
    return url


def fetch_feed(region: str, query: str, hl: str, gl: str) -> tuple[list[dict], str | None]:
    url = make_feed_url(query, hl, gl)
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/xml, text/xml"})
    payload = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                payload = response.read(5_000_000)
            break
        except urllib.error.HTTPError as exc:
            if exc.code == 429 or 500 <= exc.code < 600:
                if attempt < 2:
                    time.sleep(4 * (attempt + 1))
                    continue
            return [], f"{region} | {query}: HTTP {exc.code}: {exc.reason}"
        except Exception as exc:
            if attempt < 2:
                time.sleep(3 * (attempt + 1))
                continue
            return [], f"{region} | {query}: {type(exc).__name__}: {exc}"
    try:
        if payload is None:
            return [], f"{region} | {query}: feed unavailable after retries"
        root = ET.fromstring(payload)
        items = [n for n in root.iter() if local_name(n.tag) == "item"]
        found = []
        for item in items:
            title = child_text(item, "title")
            link = child_text(item, "link")
            pub = child_text(item, "pubDate")
            description = child_text(item, "description")
            publisher = "Not disclosed"
            for child in list(item):
                if local_name(child.tag) == "source":
                    publisher = clean_text("".join(child.itertext())) or publisher
                    break
            published = parse_pubdate(pub)
            if not title or not link or not published:
                continue
            if not is_actionable_funding_item(title, description, query):
                continue
            if published < datetime.now(timezone.utc) - timedelta(days=MAX_AGE_DAYS):
                continue
            fulltext = f"{title} {description}"
            if not looks_like_funding_announcement(title, description):
                continue
            india_signal = bool(re.search(r"\b(india|indian|bharat|rural india)\b", fulltext, re.I))
            found.append({
                "publication_date": published.astimezone(IST).isoformat(timespec="seconds"),
                "published_at_utc": published.isoformat(timespec="seconds"),
                "funder": "Not disclosed",
                "recipient": "Not disclosed",
                "programme": title,
                "purpose": description[:900] or "See source article; programme purpose not yet extracted.",
                "country": "India" if india_signal else "Not disclosed",
                "geography": "Not disclosed",
                "theme": infer_theme(fulltext),
                "amount": extract_amount(fulltext),
                "stage": infer_stage(fulltext),
                "source_publication": publisher,
                "source_url": link,
                "confidence": "Low — RSS discovery; primary-source verification pending",
                "record_type": "Unverified lead",
                "feed_region": region,
                "feed_query": query,
                "discovery_method": "Google News public RSS — social search index" if ("site:linkedin.com" in query.lower() or "site:facebook.com" in query.lower()) else "Google News public RSS",
            })
        return found, None
    except Exception as exc:
        return [], f"{region} | {query}: {type(exc).__name__}: {exc}"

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
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        for feed in FEEDS:
            feed_jobs.append((feed, pool.submit(fetch_feed, *feed), "news"))
        for feed_name, url in NATIVE_RSS_FEEDS:
            feed_jobs.append(((feed_name, url), pool.submit(fetch_native_rss, feed_name, url), "official"))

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
            query_label = feed[1] if feed_type == "news" else feed[0]
            completed.append({
                "region": feed[0],
                "query": query_label,
                "source_type": "Public news search" if feed_type == "news" else "Official grants registry RSS",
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
        "method": "Official grants registry RSS + public news/social search index",
        "run_id": run_id,
        "run_url": run_url,
        "frequency": "Hourly GitHub Actions schedule (subject to GitHub scheduling delays)",
        "feeds_configured": len(FEEDS) + len(NATIVE_RSS_FEEDS),
        "news_search_feeds_configured": len(FEEDS),
        "official_registry_feeds_configured": len(NATIVE_RSS_FEEDS),
        "feeds_succeeded": successful_feeds,
        "feed_errors": feed_errors,
        "feed_counts": feed_counts,
        "new_leads_added": len(discovered),
        "irrelevant_legacy_leads_pruned": removed_irrelevant_leads,
        "verification_policy": "News/social-index items are unverified leads; official registry items still require applicant-eligibility and current-deadline checks.",
    }
    data["data_note"] = (
        "Automated discovery runs hourly across official grants RSS and public news/social search indexes. Search-index results are leads, not verified grants. "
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
        "official_registry_feeds": len(NATIVE_RSS_FEEDS),
        "feed_errors": feed_errors,
    }, ensure_ascii=False, indent=2))
    # Treat partial feed outages as a successful run; the workflow logs them in data.json.
    return 0

if __name__ == "__main__":
    sys.exit(main())
