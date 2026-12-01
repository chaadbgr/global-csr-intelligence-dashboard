#!/usr/bin/env python3
"""Check public source endpoints for the static CSR country/theme datasets.

This job checks reachability and publisher-side change signals (ETag,
Last-Modified, Content-Length and a bounded content fingerprint). It never
guesses or rewrites financial figures from arbitrary HTML/PDF documents.
When a source changes, it flags the dataset for review while preserving the
last verified numeric snapshot.
"""
from __future__ import annotations

import concurrent.futures
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = ROOT / "disbursements.json"
CHANNELS_FILE = ROOT / "proposal_channels.json"
IST = ZoneInfo("Asia/Kolkata")
USER_AGENT = "GlobalCSRIntelligenceDashboard/2.0 (+https://github.com/chaadbgr/global-csr-intelligence-dashboard)"
SAMPLE_BYTES = 262144
TIMEOUT_SECONDS = 22
MAX_WORKERS = 8


def now_pair() -> tuple[datetime, datetime]:
    utc = datetime.now(timezone.utc)
    return utc, utc.astimezone(IST)


def fingerprint(etag: str, last_modified: str, content_length: str, sample_hash: str, content_type: str, now_utc: datetime) -> tuple[str, str]:
    if etag:
        return "etag:" + etag, "etag"
    is_html = "html" in (content_type or "").lower()
    if last_modified:
        try:
            modified = parsedate_to_datetime(last_modified)
            if modified.tzinfo is None:
                modified = modified.replace(tzinfo=timezone.utc)
            # Some CMS/CDN hosts stamp the current response time into Last-Modified.
            if not (is_html and (now_utc - modified.astimezone(timezone.utc)).total_seconds() < 3600):
                return "last-modified:" + last_modified + "|length:" + (content_length or "unknown"), "last_modified"
        except (TypeError, ValueError, OverflowError):
            pass
    if is_html:
        # Many live CMS pages contain rotating tokens, counters or cache fragments.
        # Without a stable validator, check uptime but do not treat cosmetic HTML changes as data changes.
        return "html-no-stable-validator", "availability_only"
    return "sample-sha256:" + sample_hash, "sample_hash"


def source_registry(payload: dict, proposal_payload: dict | None = None) -> list[dict]:
    sources: dict[str, dict] = {}

    def add(url: str | None, label: str, kind: str, period: str = "") -> None:
        if not isinstance(url, str) or not url.startswith(("http://", "https://")):
            return
        item = sources.setdefault(url, {"url": url, "labels": [], "kinds": [], "periods": []})
        if label and label not in item["labels"]:
            item["labels"].append(label)
        if kind and kind not in item["kinds"]:
            item["kinds"].append(kind)
        if period and period not in item["periods"]:
            item["periods"].append(period)

    for country in payload.get("countries", []):
        add(country.get("source_url"), country.get("country", "Country source"), "country", country.get("period", ""))
    for benchmark in payload.get("global_benchmarks", []):
        add(benchmark.get("source_url"), benchmark.get("label", "Global benchmark"), "global benchmark", benchmark.get("period", ""))
    for name, thematic in payload.get("thematic_data", {}).items():
        add(thematic.get("source_url"), thematic.get("title", name), "thematic dataset", thematic.get("period", ""))
        add(thematic.get("portal_url"), "MCA CSR data portal", "official data portal", "")

    # Monitor official proposal-channel pages for availability and publisher change signals.
    # This does not determine whether a grant window is open or whether a proposal will be funded.
    for channel in (proposal_payload or {}).get("channels", []):
        label = channel.get("name", "Proposal channel")
        add(channel.get("primary_url"), label, "proposal channel", "")
        add(channel.get("secondary_url"), label + " — supporting page", "proposal channel", "")
    return [sources[url] for url in sorted(sources)]


def previous_by_url(monitor: dict) -> dict[str, dict]:
    return {
        item["url"]: item
        for item in monitor.get("sources", [])
        if isinstance(item, dict) and item.get("url")
    }


def write_json_atomic(path: Path, payload: dict) -> None:
    """Write a complete JSON snapshot before replacing the published file."""
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def check_one(source: dict, previous: dict | None, now_utc: datetime, now_local: datetime) -> dict:
    previous = previous or {}
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/pdf,application/json,application/xml,text/plain,*/*",
        "Range": f"bytes=0-{SAMPLE_BYTES - 1}",
        "Cache-Control": "no-cache",
    }
    if previous.get("etag"):
        headers["If-None-Match"] = previous["etag"]
    if previous.get("last_modified"):
        headers["If-Modified-Since"] = previous["last_modified"]

    status_code = None
    response_headers = {}
    sample = b""
    error = None
    attempts = 0
    # Retry transient publisher/network failures, but do not retry access-denied responses.
    for attempt in range(3):
        attempts = attempt + 1
        try:
            request = urllib.request.Request(source["url"], headers=headers, method="GET")
            with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
                status_code = response.getcode()
                response_headers = response.headers
                sample = response.read(SAMPLE_BYTES)
            error = None
            break
        except urllib.error.HTTPError as exc:
            status_code = exc.code
            response_headers = exc.headers or {}
            if exc.code == 304:
                error = None
                break
            if (exc.code == 429 or 500 <= exc.code <= 599) and attempt < 2:
                time.sleep(2 ** attempt)
                continue
            error = f"HTTP {exc.code}: {str(exc.reason)[:180]}"
            break
        except Exception as exc:  # network and TLS exceptions are retried, then recorded
            if attempt < 2:
                time.sleep(2 ** attempt)
                continue
            error = f"{type(exc).__name__}: {str(exc)[:180]}"
            break

    old_item = dict(previous)
    result = {
        **source,
        "attempts": attempts,
        "redirect_url": response_headers.get("Location", "") if response_headers else "",
        "checked_at_utc": now_utc.isoformat(timespec="seconds"),
        "checked_at_local": now_local.isoformat(timespec="seconds"),
        "check_count": int(previous.get("check_count", 0)) + 1,
        "status_code": status_code,
        "error": error,
        "last_success_at": previous.get("last_success_at"),
        "review_required": bool(previous.get("review_required", False)),
        "change_first_seen_at": previous.get("change_first_seen_at"),
        "acknowledged_at": previous.get("acknowledged_at"),
        "acknowledged_fingerprint": previous.get("acknowledged_fingerprint"),
        "etag": previous.get("etag", ""),
        "last_modified": previous.get("last_modified", ""),
        "content_type": previous.get("content_type", ""),
        "content_length": previous.get("content_length", ""),
        "sample_sha256": previous.get("sample_sha256", ""),
        "fingerprint": previous.get("fingerprint", ""),
    }

    if status_code == 304:
        result["state"] = "reachable_unchanged"
        result["last_success_at"] = now_utc.isoformat(timespec="seconds")
        result["error"] = None
        return result

    if status_code is not None and 300 <= status_code < 400:
        result["state"] = "redirected"
        result["last_success_at"] = now_utc.isoformat(timespec="seconds")
        result["error"] = None
        return result

    if status_code in (401, 403, 429):
        result["state"] = "access_restricted"
        return result
    if status_code is not None and 500 <= status_code <= 599:
        result["state"] = "temporarily_unavailable"
        return result
    if status_code not in (200, 206):
        result["state"] = "unavailable"
        return result

    etag = response_headers.get("ETag", "")
    last_modified = response_headers.get("Last-Modified", "")
    content_type = response_headers.get("Content-Type", "")
    content_length = response_headers.get("Content-Length", "")
    sample_hash = hashlib.sha256(sample).hexdigest()
    current_fingerprint, change_detection = fingerprint(etag, last_modified, content_length, sample_hash, content_type, now_utc)
    acknowledged = previous.get("acknowledged_fingerprint")

    result.update({
        "state": "reachable",
        "last_success_at": now_utc.isoformat(timespec="seconds"),
        "error": None,
        "etag": etag,
        "last_modified": last_modified,
        "content_type": content_type,
        "content_length": content_length,
        "sample_sha256": sample_hash,
        "fingerprint": current_fingerprint,
        "change_detection": change_detection,
    })

    if change_detection == "availability_only":
        result["state"] = "reachable_change_detection_limited"
        result["review_required"] = False
        result["change_first_seen_at"] = None
        result["acknowledged_fingerprint"] = current_fingerprint
        result["acknowledged_at"] = now_utc.isoformat(timespec="seconds")
        return result

    if not acknowledged:
        # Establish a baseline on the first successful check; do not call it a data update.
        result["acknowledged_fingerprint"] = current_fingerprint
        result["acknowledged_at"] = now_utc.isoformat(timespec="seconds")
        result["review_required"] = False
    elif current_fingerprint != acknowledged:
        result["review_required"] = True
        if not result.get("change_first_seen_at"):
            result["change_first_seen_at"] = now_utc.isoformat(timespec="seconds")
        result["state"] = "source_changed_review_required"
    elif previous.get("review_required"):
        # A detected publisher-side change remains visible until a human refreshes and acknowledges the figures.
        result["review_required"] = True
        result["state"] = "source_changed_review_required"

    return result


def main() -> int:
    payload = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    proposal_payload = {}
    if CHANNELS_FILE.exists():
        proposal_payload = json.loads(CHANNELS_FILE.read_text(encoding="utf-8"))
    sources = source_registry(payload, proposal_payload)
    old_monitor = payload.get("refresh_monitor", {})
    old_sources = previous_by_url(old_monitor)
    now_utc, now_local = now_pair()

    work = [(source, old_sources.get(source["url"])) for source in sources]
    results: list[dict] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        futures = [
            pool.submit(check_one, source, previous, now_utc, now_local)
            for source, previous in work
        ]
        for future in concurrent.futures.as_completed(futures):
            results.append(future.result())

    # Stable output order makes diffs and review easier.
    results.sort(key=lambda x: x["url"])
    reachable = sum(1 for item in results if item["state"] in ("reachable", "reachable_unchanged", "source_changed_review_required", "reachable_change_detection_limited", "redirected"))
    changed = sum(1 for item in results if item["review_required"])
    restricted = sum(1 for item in results if item["state"] == "access_restricted")
    temporary = sum(1 for item in results if item["state"] == "temporarily_unavailable")
    unavailable = sum(1 for item in results if item["state"] == "unavailable")
    run_id = os.getenv("GITHUB_RUN_ID", "")
    repo = os.getenv("GITHUB_REPOSITORY", "chaadbgr/global-csr-intelligence-dashboard")
    run_url = f"https://github.com/{repo}/actions/runs/{run_id}" if run_id else ""

    payload["refresh_monitor"] = {
        "frequency": "Hourly source checks (best-effort schedule; may be delayed by the scheduler)",
        "last_checked_at_utc": now_utc.isoformat(timespec="seconds"),
        "last_checked_at_local": now_local.isoformat(timespec="seconds"),
        "sources_total": len(results),
        "sources_reachable": reachable,
        "sources_changed_review_required": changed,
        "sources_access_restricted": restricted,
        "sources_temporarily_unavailable": temporary,
        "sources_unavailable": unavailable,
        "run_url": run_url,
        "run_id": run_id,
        "policy": (
            "Each public country/thematic source is checked hourly for HTTP availability and publisher change signals. "
            "Source checks do not guarantee that a publisher releases new figures hourly. Arbitrary PDFs/HTML are not "
            "auto-interpreted into financial values. If a source changes, the last verified figure is preserved and "
            "the source is flagged for human review."
        ),
        "sources": results,
    }
    write_json_atomic(DATA_FILE, payload)
    summary = {
        "checked_at_local": now_local.isoformat(timespec="seconds"),
        "sources_total": len(results),
        "sources_reachable": reachable,
        "sources_changed_review_required": changed,
        "sources_access_restricted": restricted,
        "sources_temporarily_unavailable": temporary,
        "sources_unavailable": unavailable,
        "run_url": run_url,
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    # Individual source failures are visible in the dashboard; don't skip publication of the successful checks.
    return 0


if __name__ == "__main__":
    sys.exit(main())
