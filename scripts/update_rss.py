#!/usr/bin/env python3
"""Discover CSR/philanthropy news leads from public Google News RSS feeds.
No paid APIs, API keys, third-party packages, or AI tokens are used.
RSS matches are leads only and are NOT treated as verified grants.
"""
from __future__ import annotations
import datetime as dt
import email.utils
import hashlib
import html
import json
import os
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = ROOT / "data.json"
NOW = dt.datetime.now(dt.timezone.utc)
USER_AGENT = "GlobalCSRIntelligenceDashboard/1.0 (public RSS discovery; contact: repository owner)"
FEEDS = [
    ("India", "India CSR grant NGO funding announcement corporate foundation when:30d", "en-IN", "IN", "IN:en"),
    ("India", "India CSR RFP EOI corporate foundation NGO call for proposals when:30d", "en-IN", "IN", "IN:en"),
    ("India", "India company CSR grant NGO award disbursement foundation when:30d", "en-IN", "IN", "IN:en"),
    ("India", "India corporate philanthropy foundation partnership social impact grant when:30d", "en-IN", "IN", "IN:en"),
    ("Rest of world", "global corporate foundation grant nonprofit call for proposals philanthropy when:30d", "en-US", "US", "US:en"),
    ("Rest of world", "corporate philanthropy grant awarded NGO foundation funding commitment when:30d", "en-US", "US", "US:en"),
    ("Rest of world", "company foundation open grant call nonprofit RFP when:30d", "en-US", "US", "US:en"),
]

FUNDER_NAMES = [
    "Tata Trusts", "Tata Group", "Tata Steel Foundation", "Tata Power", "Reliance Foundation",
    "HCLFoundation", "HCL Foundation", "Infosys Foundation", "Wipro Foundation", "SBI Foundation",
    "ICICI Foundation", "JSW Foundation", "Adani Foundation", "Mahindra", "M3M Foundation",
    "M3M Group", "NTPC", "ONGC", "Coal India", "Indian Oil", "BPCL", "GAIL", "Power Grid",
    "Hindustan Zinc", "Vedanta", "Sanofi Foundation", "Google.org", "Microsoft Philanthropies",
    "Rockefeller Foundation", "OpenAI Foundation", "Atlassian Foundation", "Cisco Foundation",
    "Walmart Foundation", "Ford Foundation", "Mastercard Foundation", "Visa Foundation",
    "Amazon", "Salesforce", "The Coca-Cola Foundation", "PepsiCo Foundation"
]

def parse_date(value: str):
    if not value:
        return None
    try:
        parsed = email.utils.parsedate_to_datetime(value)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.timezone.utc)
        return parsed.astimezone(dt.timezone.utc)
    except Exception:
        return None

def clean_text(value: str) -> str:
    value = re.sub(r"<[^>]+>", " ", value or "")
    return re.sub(r"\s+", " ", html.unescape(value)).strip()

def get_text(node, name):
    found = node.find(name)
    return clean_text(found.text or "") if found is not None else ""

def source_url_for_query(query, hl, gl, ceid):
    params = urllib.parse.urlencode({"q": query, "hl": hl, "gl": gl, "ceid": ceid})
    return "https://news.google.com/rss/search?" + params

def stage_for(text):
    t = text.lower()
    if any(k in t for k in ("call for proposals", "open call", "request for proposal", "rfp", "expression of interest", " eoi ", "invites applications", "applications open")):
        return "Open RFP — verify deadline"
    if any(k in t for k in ("disbursed", "funds released", "grant released", "payment made", "transferred to")):
        return "Disbursed — reported; verify primary source"
    if any(k in t for k in ("sanctioned", "approved a grant", "grant approval", "sanction order")):
        return "Approved / sanctioned — reported; verify primary source"
    if any(k in t for k in ("agreement signed", "mou signed", "grant agreement")):
        return "Agreement signed — reported; verify primary source"
    if any(k in t for k in ("committed", "pledged", "commitment of", "will provide funding")):
        return "Announced / committed — reported; verify primary source"
    return "Unclear — verify primary source"

def infer_funder(text):
    low = text.lower()
    for name in FUNDER_NAMES:
        if name.lower() in low:
            return name
    return "Not identified in RSS headline — verify source"

def stable_key(record):
    url = (record.get("source_url") or "").split("?utm_")[0].strip()
    title = re.sub(r"\W+", " ", (record.get("programme") or "").lower()).strip()
    raw = url or title
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()

def fetch_feed(query, hl, gl, ceid):
    url = source_url_for_query(query, hl, gl, ceid)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/xml, text/xml"})
    with urllib.request.urlopen(req, timeout=25) as response:
        payload = response.read()
    root = ET.fromstring(payload)
    items = root.findall(".//item")
    out = []
    for item in items:
        title = get_text(item, "title")
        link = get_text(item, "link")
        pub = parse_date(get_text(item, "pubDate"))
        description = get_text(item, "description")
        source_node = item.find("source")
        source = clean_text(source_node.text or "") if source_node is not None else "Google News RSS"
        if not title or not link or not pub:
            continue
        if pub < NOW - dt.timedelta(days=30) or pub > NOW + dt.timedelta(hours=2):
            continue
        combined = title + " " + description
        source_link = link
        record = {
            "publication_date": pub.isoformat(),
            "funder": infer_funder(combined),
            "recipient": "Not identified in RSS feed — verify primary source",
            "programme": title,
            "purpose": description or "Summary not supplied in RSS feed; open the source for details.",
            "country": "India" if source_region == "India" else "Not disclosed — global feed",
            "geography": "Not disclosed in RSS feed",
            "theme": "Not classified — verify source",
            "amount": "Not disclosed in RSS feed",
            "stage": stage_for(combined),
            "source_publication": source,
            "source_url": source_link,
            "confidence": "Low — RSS discovery only; primary-source verification pending",
            "record_type": "Automated RSS lead — unverified",
            "feed_query": query,
            "discovered_at": NOW.isoformat()
        }
        out.append(record)
    return out

def main():
    if DATA_FILE.exists():
        data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    else:
        data = {"records": []}
    records = data.get("records", []) if isinstance(data, dict) else data
    known = {stable_key(r) for r in records}
    discovered = []
    failures = []
    for region, query, hl, gl, ceid in FEEDS:
        global source_region
        source_region = region
        try:
            for rec in fetch_feed(query, hl, gl, ceid):
                key = stable_key(rec)
                if key not in known:
                    known.add(key)
                    discovered.append(rec)
        except Exception as exc:
            failures.append(f"{region} feed '{query}': {type(exc).__name__}: {exc}")
    if discovered:
        records.extend(discovered)
        records.sort(key=lambda r: r.get("publication_date", ""), reverse=True)
        records = records[:500]
        data = {
            "updated_at": NOW.isoformat(),
            "data_note": "Includes manually curated records and automated public RSS discovery leads. Automated leads are unverified until checked against primary sources. No paid APIs or AI tokens are used.",
            "last_rss_discovery": NOW.isoformat(),
            "rss_new_leads_this_run": len(discovered),
            "records": records
        }
        DATA_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"Discovered {len(discovered)} new RSS leads; data.json updated.")
    else:
        print("No new RSS leads discovered; data.json left unchanged.")
    india = sum(1 for r in discovered if r.get("country") == "India")
    world = len(discovered) - india
    print(f"New leads this run: India={india}; rest_of_world={world}.")
    if failures:
        print("Feed coverage warnings:")
        for failure in failures:
            print(" - " + failure)
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with open(summary_path, "a", encoding="utf-8") as f:
            f.write("## CSR RSS discovery\\n\\n")
            f.write(f"- New leads: **{len(discovered)}** (India **{india}**, rest of world **{world}**)\\n")
            f.write("- RSS leads are unverified; confirm against primary funder/recipient/government sources.\\n")
            if failures:
                f.write("- Feed failures:\\n" + "\\n".join(f"  - {x}" for x in failures) + "\\n")
    return 0

if __name__ == "__main__":
    sys.exit(main())
