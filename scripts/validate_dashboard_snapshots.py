#!/usr/bin/env python3
"""Validate all dashboard snapshots and publish a section-by-section health manifest.

This checks freshness and data integrity. It deliberately does not turn a source
availability signal into a new financial figure or an eligibility decision.
"""
from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

ROOT = Path(__file__).resolve().parents[1]
try:
    IST = ZoneInfo("Asia/Kolkata")
except ZoneInfoNotFoundError:
    IST = timezone(timedelta(hours=5, minutes=30), name="IST")
MAX_SNAPSHOT_AGE = timedelta(hours=4)


def load_json(name: str) -> dict:
    path = ROOT / name
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError(f"{name} must contain a JSON object")
    return value


def parse_time(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=IST)
        return parsed.astimezone(timezone.utc)
    except (TypeError, ValueError):
        return None


def age_status(value: str | None, now: datetime) -> tuple[str, float | None]:
    parsed = parse_time(value)
    if parsed is None:
        return "missing", None
    age = now - parsed
    hours = round(age.total_seconds() / 3600, 2)
    if age < timedelta(minutes=-10):
        return "future_timestamp", hours
    if age > MAX_SNAPSHOT_AGE:
        return "stale", hours
    return "fresh", hours


def write_json_atomic(path: Path, payload: dict) -> None:
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def main() -> int:
    now = datetime.now(timezone.utc)
    now_ist = now.astimezone(IST)
    errors: list[str] = []
    warnings: list[str] = []

    try:
        funding = load_json("data.json")
        disbursements = load_json("disbursements.json")
        channels = load_json("proposal_channels.json")
        opportunities = load_json("opportunities.json")
    except Exception as exc:
        print(f"Snapshot validation failed while reading JSON: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1

    records = funding.get("records")
    channels_list = channels.get("channels")
    countries = disbursements.get("countries")
    thematic = disbursements.get("thematic_data")
    opportunity_list = opportunities.get("opportunities")
    automation = funding.get("automation") if isinstance(funding.get("automation"), dict) else {}
    opportunity_automation = opportunities.get("automation") if isinstance(opportunities.get("automation"), dict) else {}
    monitor = disbursements.get("refresh_monitor") if isinstance(disbursements.get("refresh_monitor"), dict) else {}

    if not isinstance(records, list):
        errors.append("Funding Intelligence records must be an array.")
        records = []
    if not isinstance(channels_list, list) or not channels_list:
        errors.append("Proposal Channels has no channel records.")
        channels_list = []
    if not isinstance(countries, list) or not countries:
        errors.append("Global Disbursements has no country data.")
        countries = []
    if not isinstance(thematic, dict) or not thematic:
        errors.append("Thematic Funding has no thematic datasets.")
        thematic = {}
    if not isinstance(opportunity_list, list):
        errors.append("Opportunity Radar has no opportunities array.")
        opportunity_list = []

    levels = ("VERIFIED", "SOURCE-BACKED PROSPECTS", "RESEARCH LEADS")
    verification_counts = {level: 0 for level in levels}
    for record in records:
        if not isinstance(record, dict):
            errors.append("Funding Intelligence contains a non-object record.")
            continue
        level = record.get("verification_level") or ("VERIFIED" if record.get("primary_source_verified") is True else "RESEARCH LEADS")
        if level not in verification_counts:
            errors.append("Funding Intelligence contains an unknown verification level.")
            continue
        verification_counts[level] += 1
        if (level == "VERIFIED") != (record.get("primary_source_verified") is True):
            errors.append("Funding Intelligence verification label conflicts with primary-source evidence.")
        source_url = str(record.get("primary_source_url") or record.get("source_url") or "")
        if not source_url.startswith("https://"):
            errors.append("Funding Intelligence record has no HTTPS source URL.")
        if level == "SOURCE-BACKED PROSPECTS":
            if record.get("source_grade") != "secondary" or "news.google" in source_url.lower():
                errors.append("Source-backed prospect does not retain a direct secondary publisher source.")
    if not records:
        warnings.append("Funding Intelligence has no public records in this snapshot.")

    opportunity_counts = {level: 0 for level in levels}
    for item in opportunity_list:
        if not isinstance(item, dict):
            errors.append("Opportunity Radar contains a non-object record.")
            continue
        level = item.get("verification_level")
        if level not in opportunity_counts:
            errors.append("Opportunity Radar contains an unknown verification level.")
            continue
        opportunity_counts[level] += 1
        if (level == "VERIFIED") != (item.get("primary_source_verified") is True):
            errors.append("Opportunity Radar verification label conflicts with primary-source evidence.")
        if level != "VERIFIED" and item.get("status_key") == "potentially_open":
            errors.append("Unverified prospect is presented as potentially open.")

    configured = int(automation.get("feeds_configured", 0) or 0)
    succeeded = int(automation.get("feeds_succeeded", 0) or 0)
    minimum_required = max(1, (configured + 1) // 2) if configured else 1
    if configured <= 0 or succeeded < minimum_required:
        errors.append(f"Funding discovery returned {succeeded}/{configured} successful searches; at least {minimum_required} are required.")

    funding_time = funding.get("last_run_at") or funding.get("updated_at")
    opportunity_time = opportunities.get("generated_at_utc")
    monitor_time = monitor.get("last_checked_at_utc")
    funding_state, funding_age = age_status(funding_time, now)
    opportunity_state, opportunity_age = age_status(opportunity_time, now)
    monitor_state, monitor_age = age_status(monitor_time, now)

    if funding_state != "fresh":
        errors.append(f"Funding Intelligence snapshot is {funding_state} ({funding_age} hours old).")
    if opportunity_state != "fresh":
        errors.append(f"Opportunity Radar snapshot is {opportunity_state} ({opportunity_age} hours old).")
    if monitor_state != "fresh":
        errors.append(f"Statistical and proposal-channel source monitor is {monitor_state} ({monitor_age} hours old).")

    sources = monitor.get("sources", []) if isinstance(monitor.get("sources"), list) else []
    changed = sum(1 for item in sources if item.get("review_required"))
    restricted = sum(1 for item in sources if item.get("state") == "access_restricted")
    unavailable = sum(1 for item in sources if item.get("state") in ("unavailable", "temporarily_unavailable"))
    reachable = sum(1 for item in sources if item.get("state") in (
        "reachable", "reachable_unchanged", "source_changed_review_required",
        "reachable_change_detection_limited", "redirected"
    ))
    if changed:
        warnings.append(f"{changed} publisher pages changed and require review; published figures are preserved until revalidated.")
    if restricted or unavailable:
        warnings.append(f"{restricted} source URLs restricted and {unavailable} unavailable; other sources were still checked.")

    kinds = set()
    for item in sources:
        for kind in item.get("kinds", []):
            kinds.add(kind)
    country_source_count = sum(1 for item in sources if "country" in item.get("kinds", []) or "global benchmark" in item.get("kinds", []))
    thematic_source_count = sum(1 for item in sources if "thematic dataset" in item.get("kinds", []))
    channel_source_count = sum(1 for item in sources if "proposal channel" in item.get("kinds", []))

    data_as_of = disbursements.get("as_of", "Not stated")
    india_theme = thematic.get("india_csr", {}) if isinstance(thematic, dict) else {}
    global_theme = thematic.get("global_development_philanthropy", {}) if isinstance(thematic, dict) else {}

    sections = [
        {
            "id": "funding_intelligence",
            "name": "Funding Intelligence",
            "status": funding_state,
            "updated_at": funding_time,
            "records": len(records),
            "verification_counts": verification_counts,
            "last_scan_new_leads_added": int(automation.get("last_scan_new_leads_added", 0) or 0),
            "searches": {"succeeded": succeeded, "configured": configured},
            "note": "VERIFIED primary sources, SOURCE-BACKED PROSPECTS and RESEARCH LEADS are counted and displayed separately. Prospects are not confirmed grants."
        },
        {
            "id": "global_disbursements",
            "name": "Global Disbursements",
            "status": "source_checked" if monitor_state == "fresh" else monitor_state,
            "data_as_of": data_as_of,
            "sources_checked": country_source_count,
            "last_source_check": monitor.get("last_checked_at_local"),
            "note": "Latest curated numeric snapshot; official source URLs are checked hourly. New values are not guessed from arbitrary pages."
        },
        {
            "id": "thematic_funding",
            "name": "Thematic Funding",
            "status": "source_checked" if monitor_state == "fresh" else monitor_state,
            "india_period": india_theme.get("period", "Not stated") if isinstance(india_theme, dict) else "Not stated",
            "global_period": global_theme.get("period", "Not stated") if isinstance(global_theme, dict) else "Not stated",
            "sources_checked": thematic_source_count,
            "last_source_check": monitor.get("last_checked_at_local"),
            "note": "Latest reported periods are preserved; publisher changes are flagged for verification."
        },
        {
            "id": "proposal_channels",
            "name": "Proposal Channels",
            "status": "source_checked" if monitor_state == "fresh" else monitor_state,
            "last_reviewed": channels.get("as_of", "Not stated"),
            "channel_count": len(channels_list),
            "source_urls_checked": channel_source_count,
            "last_source_check": monitor.get("last_checked_at_local"),
            "note": "Official routes are monitored hourly; intake, eligibility and call status remain subject to the funder's current instructions."
        },
        {
            "id": "proposal_mapping",
            "name": "Proposal Mapping",
            "status": "derived_live",
            "based_on": ["data.json", "proposal_channels.json"],
            "updated_at": funding_time,
            "note": "Matching is calculated in the browser from the latest funding records, channel directory and the NGO profile entered in that session."
        },
        {
            "id": "opportunity_radar",
            "name": "Opportunity Radar",
            "status": opportunity_state,
            "updated_at": opportunities.get("generated_at_ist"),
            "records": len(opportunity_list),
            "verification_counts": opportunity_counts,
            "newly_discovered": opportunities.get("newly_discovered", {}),
            "note": "Generated from hourly public-source discovery; prospects are not confirmed open grants and eligibility is not assumed."
        }
    ]

    # The monitor may return a healthy but restricted source (e.g. publisher blocks
    # automated access). This degrades the dashboard status, but does not discard
    # successful snapshots or fail the entire refresh.
    overall = "failed" if errors else ("degraded" if warnings else "healthy")
    manifest = {
        "schema_version": 1,
        "generated_at_utc": now.isoformat(timespec="seconds"),
        "generated_at_ist": now_ist.isoformat(timespec="seconds"),
        "overall_status": overall,
        "run_id": os.getenv("GITHUB_RUN_ID", ""),
        "run_url": f"https://github.com/{os.getenv('GITHUB_REPOSITORY', 'chaadbgr/global-csr-intelligence-dashboard')}/actions/runs/{os.getenv('GITHUB_RUN_ID', '')}" if os.getenv("GITHUB_RUN_ID") else "",
        "sections": sections,
        "source_monitor": {
            "checked_at_ist": monitor.get("last_checked_at_local"),
            "total": len(sources),
            "reachable": reachable,
            "changed_review_required": changed,
            "access_restricted": restricted,
            "unavailable": unavailable
        },
        "warnings": warnings,
        "errors": errors,
        "automation_policy": "Hourly best-effort GitHub Actions refresh. Research leads older than 120 days are pruned; expired verified grant notices older than 30 days past deadline are pruned. VERIFIED, SOURCE-BACKED PROSPECTS and RESEARCH LEADS remain separate. Curated historical financial time series remain with their reported periods. Statistical and proposal-channel source URLs are checked hourly, but new financial values and eligibility decisions are not inferred from page changes."
    }

    output = ROOT / "dashboard_health.json"
    write_json_atomic(output, manifest)
    print(json.dumps({
        "overall_status": overall,
        "sections": [{"id": item["id"], "status": item["status"]} for item in sections],
        "records": {"funding_intelligence": len(records), "verification_counts": verification_counts, "opportunity_radar": len(opportunity_list), "proposal_channels": len(channels_list)},
        "source_monitor": manifest["source_monitor"],
        "warnings": warnings,
        "errors": errors
    }, ensure_ascii=False, indent=2))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
