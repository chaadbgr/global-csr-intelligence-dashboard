#!/usr/bin/env python3
"""Strict resolver: discovery links are transient; only verified official pages return."""
from __future__ import annotations
import html
import re
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from datetime import datetime, timezone

USER_AGENT = "GlobalCSRIntelligenceDashboard/2.0 (primary-source verifier)"
TIMEOUT = 14
MAX_PAGE_BYTES = 2500000
AGGREGATOR_HOSTS = {
    "news.google.com", "news.googleusercontent.com", "fundsforngos.org",
    "csrbox.org", "indiacsr.in", "ngobox.org",
}
STOP_WORDS = {
    "the","and","for","with","from","call","calls","proposal","proposals",
    "funding","grant","grants","ngo","ngos","india","2026","2027","2025",
    "open","programme","program","application","applications","opportunity",
    "opportunities","announcement","foundation",
}

class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links, self.text, self.title_parts, self.meta = [], [], [], {}
        self.canonical, self.in_title, self.skip = "", False, 0
        self.active_link = None
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("script","style","noscript","svg"): self.skip += 1
        if tag == "title": self.in_title = True
        if tag == "a" and a.get("href"):
            self.links.append((a["href"], a.get("title","")))
            self.active_link = len(self.links) - 1
        if tag == "meta":
            k = (a.get("property") or a.get("name") or a.get("itemprop") or "").lower()
            if k and a.get("content"): self.meta[k] = a["content"].strip()
        if tag == "link" and "canonical" in (a.get("rel") or "").lower() and a.get("href"):
            self.canonical = a["href"]
    def handle_endtag(self, tag):
        if tag in ("script","style","noscript","svg") and self.skip: self.skip -= 1
        if tag == "title": self.in_title = False
        if tag == "a": self.active_link = None
    def handle_data(self, data):
        if self.skip: return
        value = " ".join(data.split())
        if value:
            self.text.append(value)
            if self.in_title: self.title_parts.append(value)
            if self.active_link is not None:
                href, label = self.links[self.active_link]
                self.links[self.active_link] = (href, (label + " " + value).strip())

def _host(url):
    try: return (urllib.parse.urlsplit(url).hostname or "").lower().rstrip(".")
    except Exception: return ""

def _is_aggregator(url):
    h = _host(url)
    return any(h == x or h.endswith("." + x) for x in AGGREGATOR_HOSTS)

def _fetch(url, allow_aggregator=False):
    p = urllib.parse.urlsplit(url)
    if p.scheme not in ("http","https") or not p.hostname or p.username or p.password: return None
    req = urllib.request.Request(url, headers={"User-Agent":USER_AGENT,"Accept":"text/html,application/xhtml+xml,*/*;q=0.5"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as res:
            final = res.geturl()
            ctype = (res.headers.get("Content-Type") or "").lower()
            body = res.read(MAX_PAGE_BYTES)
        if _is_aggregator(final) and not allow_aggregator: return None
        if "html" not in ctype and not body.lstrip().startswith((b"<!DOCTYPE",b"<html",b"<HTML")): return None
        parser = PageParser()
        parser.feed(body.decode("utf-8",errors="replace"))
        canonical = urllib.parse.urljoin(final,parser.canonical) if parser.canonical else final
        if _is_aggregator(canonical): canonical = final
        return {"url":canonical,"final_url":final,"title":" ".join(parser.title_parts),
                "text":" ".join(parser.text)[:100000],"links":parser.links,"meta":parser.meta}
    except Exception: return None

def _tokens(value):
    return {w for w in re.findall(r"[a-z0-9]+",str(value or "").lower()) if len(w)>2 and w not in STOP_WORDS}

def _similarity(a,b):
    x,y = _tokens(a),_tokens(b)
    if not x or not y: return 0.0,0
    n = len(x & y)
    return n/max(1,min(len(x),len(y))),n

def _domain_matches(host,domain):
    host,domain = host.lower().rstrip("."),domain.lower().rstrip(".")
    return bool(host and domain and (host == domain or host.endswith("."+domain)))

def _directory_domains(record,directory):
    funder = str(record.get("funder") or "").strip().lower()
    if not funder or funder in ("not disclosed","unknown"): return set(),""
    domains,official_name = set(),""
    for item in directory.get("funders",[]):
        name = str(item.get("name") or "").strip().lower()
        if not name or not (name == funder or name in funder or funder in name): continue
        official_name = item.get("name") or official_name
        for key in ("application_url","secondary_url","official_url","website","source_url"):
            value = item.get(key)
            host = _host(value) if value else ""
            if host and not _is_aggregator(value): domains.add(host[4:] if host.startswith("www.") else host)
    return domains,official_name or str(record.get("funder") or "")

def _ai_verify(record,candidates):
    endpoint = __import__("os").environ.get("CSR_AI_WORKER_URL","").rstrip("/")
    token = __import__("os").environ.get("APP_ADMIN_TOKEN","")
    if not endpoint or len(token) < 32 or not candidates:
        return None
    payload = {
        "title": record.get("programme",""),
        "funder": record.get("funder",""),
        "description": record.get("purpose",""),
        "discovery_published_at": record.get("publication_date",""),
        "candidates": [
            {"url":x["url"],"title":x["title"],"excerpt":x["text"][:3500]}
            for x in candidates[:4]
        ],
    }
    req = urllib.request.Request(
        endpoint + "/api/internal/primary-source-verify",
        data=__import__("json").dumps(payload).encode("utf-8"),
        headers={"User-Agent":USER_AGENT,"Content-Type":"application/json","Authorization":"Bearer "+token},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req,timeout=35) as response:
            result = __import__("json").loads(response.read(200000).decode("utf-8"))
        if result.get("verified") is True and result.get("confidence") == "High":
            chosen = result.get("source_url")
            def comparable(value):
                p = urllib.parse.urlsplit(str(value or ""))
                return urllib.parse.urlunsplit((p.scheme.lower(), p.netloc.lower(), p.path or "/", p.query, ""))
            if any(comparable(x["url"]) == comparable(chosen) for x in candidates):
                result["source_url"] = next(x["url"] for x in candidates if comparable(x["url"]) == comparable(chosen))
                return result
    except Exception:
        return None
    return None

def resolve_primary_source(record,directory):
    """Return a record only after official-domain and page-content checks pass."""
    discovery_url = str(record.get("source_url") or "").strip()
    domains,official_name = _directory_domains(record,directory)
    if not discovery_url: return None
    article_url = discovery_url
    if "news.google.com/rss/articles/" in discovery_url:
        req = urllib.request.Request(discovery_url,headers={"User-Agent":USER_AGENT})
        try:
            with urllib.request.urlopen(req,timeout=TIMEOUT) as res: article_url = res.geturl()
        except Exception: return None
    article = _fetch(article_url, allow_aggregator=True)
    if not article: return None
    if not domains:
        compact_funder = re.sub(r"[^a-z0-9]", "", str(record.get("funder") or "").lower())
        article_host = _host(article["url"])
        compact_article_host = re.sub(r"[^a-z0-9]", "", article_host)
        if len(compact_funder) >= 5 and compact_funder in compact_article_host:
            domains.add(article_host[4:] if article_host.startswith("www.") else article_host)
    if not domains:
        compact_funder = re.sub(r"[^a-z0-9]", "", str(record.get("funder") or "").lower())
        if len(compact_funder) >= 5:
            for href, anchor in article["links"]:
                linked = urllib.parse.urljoin(article["final_url"], html.unescape(href))
                host = _host(linked)
                compact_host = re.sub(r"[^a-z0-9]", "", host)
                if host and not _is_aggregator(linked) and compact_funder in compact_host:
                    domains.add(host[4:] if host.startswith("www.") else host)
    candidates = []
    if any(_domain_matches(_host(article["url"]),d) for d in domains):
        candidates.append(article["url"])
    action_words = re.compile(r"official|original|apply|application|notice|call|rfp|eoi|download|programme|program",re.I)
    blocked_hosts = {"facebook.com","linkedin.com","instagram.com","youtube.com","x.com","twitter.com","bit.ly","tinyurl.com","forms.gle","drive.google.com","docs.google.com"}
    for href,anchor in article["links"]:
        url = urllib.parse.urljoin(article["final_url"],html.unescape(href))
        host = _host(url)
        if not host or _is_aggregator(url) or any(host == h or host.endswith("."+h) for h in blocked_hosts):
            continue
        known_official = any(_domain_matches(host,d) for d in domains)
        funder_compact = re.sub(r"[^a-z0-9]", "", str(record.get("funder") or "").lower())
        host_compact = re.sub(r"[^a-z0-9]", "", host)
        funder_domain_match = bool(funder_compact and len(funder_compact) >= 5 and funder_compact in host_compact)
        # When the directory cannot identify the funder's domain, only follow
        # explicit official/application/notice links for AI review.
        if known_official or funder_domain_match or (not domains and (action_words.search(anchor or "") or len((anchor or "").strip()) > 4)):
            candidates.append(url)
            candidate_anchors[url] = anchor
    verified_candidates = []
    seen = set()
    for url in candidates[:8]:
        url = urllib.parse.urldefrag(url)[0]
        if url in seen: continue
        seen.add(url)
        page = _fetch(url)
        if not page: continue
        page_host = _host(page["url"])
        known_domain = any(_domain_matches(page_host,d) for d in domains)
        if domains and not known_domain: continue
        score,common = _similarity(record.get("programme",""),page["title"]+" "+page["text"][:12000])
        if common < 2 or score < 0.30: continue
        fs,fc = _similarity(official_name,page["title"]+" "+page["text"][:12000])
        if official_name and fc < 1: continue
        rank = score + min(fs,1.0)*0.25
        page["match_score"] = rank
        verified_candidates.append(page)
    if not verified_candidates: return None
    verified_candidates.sort(key=lambda x:x.get("match_score",0),reverse=True)
    ai_result = _ai_verify(record,verified_candidates)
    if not ai_result: return None
    page = next((x for x in verified_candidates if x["url"] == ai_result.get("source_url")),None)
    if not page: return None
    if not any(_domain_matches(_host(page["url"]),d) for d in domains):
        source_name = str(ai_result.get("source_name") or "")
        compact_name = re.sub(r"[^a-z0-9]", "", source_name.lower())
        compact_host = re.sub(r"[^a-z0-9]", "", _host(page["url"]))
        if not compact_name or len(compact_name) < 5 or compact_name not in compact_host:
            return None
    result = dict(record)
    result["programme"] = page["title"] or record.get("programme","")
    result["purpose"] = (page["meta"].get("description") or page["meta"].get("og:description") or page["text"][:900])[:900]
    result["primary_source_excerpt"] = page["text"][:12000]
    result["publication_date"] = next((page["meta"].get(k) for k in ("article:published_time","datepublished","date","pubdate","publish-date","dc.date") if page["meta"].get(k)), "Not disclosed")
    result["source_url"] = page["url"]
    result["primary_source_url"] = page["url"]
    result["primary_source_name"] = ai_result.get("source_name") or official_name
    result["funder"] = ai_result.get("source_name") or official_name or record.get("funder","Not disclosed")
    result["primary_source_verified"] = True
    result["primary_source_verified_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    result["primary_source_verification_method"] = "Cloudflare Workers AI + official-domain-and-announcement-content checks"
    result["source_publication"] = result["primary_source_name"]
    result["record_type"] = "Primary source verified"
    result["confidence"] = "High — Cloudflare Workers AI verified original publisher page"
    for key in ("feed_query","feed_region","discovery_method","discovery_source_url","discovery_source_name"):
        result.pop(key,None)
    return result
