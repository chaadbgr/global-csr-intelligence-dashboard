(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.AshrujitIntelligence = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";
  const aggregatorHosts = [
    "news.google.com", "google.com", "fundsforngos.org", "csrbox.org", "csrbox.com",
    "ngobox.org", "ngobox.com", "indiapartnernetwork.org", "msmeafrica.org"
  ];
  const aggregatorNames = /fundsforngos|csr\s*box|ngo\s*box|india partner network|google news|msme africa/i;
  const text = value => String(value == null ? "" : value).trim();
  const escapeHtml = value => text(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
  function safeHttps(value) {
    try {
      const url = new URL(text(value));
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch { return ""; }
  }
  function isDiscoveryAggregator(value) {
    const raw = text(value);
    if (!raw) return false;
    if (aggregatorNames.test(raw)) return true;
    try {
      const host = new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
      return aggregatorHosts.some(domain => host === domain || host.endsWith("." + domain));
    } catch { return false; }
  }
  function publicText(value) {
    return text(value)
      .replace(/https?:\/\/(?:[^\s/]*\.)?(?:news\.google\.com|google\.com|fundsforngos\.org|csrbox\.(?:org|com)|ngobox\.(?:org|com)|indiapartnernetwork\.org|msmeafrica\.org)(?:\/[^\s]*)?/gi, "")
      .replace(/FundsforNGOs/gi, "")
      .replace(/CSR\s*BOX/gi, "")
      .replace(/NGO\s*BOX/gi, "")
      .replace(/India Partner Network/gi, "")
      .replace(/Google News(?:\s+public RSS)?/gi, "")
      .replace(/MSME Africa/gi, "")
      .replace(/a discovery publisher/gi, "")
      .replace(/\s+([,.;:])/g, "$1")
      .replace(/\s+[-–|]\s*[-–|]+\s*/g, " · ")
      .replace(/\s{2,}/g, " ")
      .replace(/^[\s·•|–-]+|[\s·•|–-]+$/g, "")
      .trim();
  }
  function hash64(value) {
    let hash = 0xcbf29ce484222325n;
    for (const byte of new TextEncoder().encode(String(value))) {
      hash ^= BigInt(byte);
      hash = BigInt.asUintN(64, hash * 0x100000001b3n);
    }
    return hash.toString(16).toUpperCase().padStart(16, "0");
  }
  function platformReferenceId(record) {
    const item = record || {};
    const existing = text(item.platform_reference_id || item.reference_id).toUpperCase();
    if (/^ACSI-[0-9A-F]{16}$/.test(existing)) return existing;
    const key = text(item.id || item.source_record_id || item.stable_key || item.fingerprint) || [
      item.funder || item.company || "",
      item.programme || item.title || "",
      item.primary_source_url || item.source_url || "",
      item.publication_date || ""
    ].join("|");
    return "ACSI-" + hash64(key);
  }
  function extractionMetadata(item) {
    if (!item) return {};
    try {
      return typeof item.ai_extraction_json === "string" ? JSON.parse(item.ai_extraction_json) : item.ai_extraction_json || {};
    } catch { return {}; }
  }
  function primarySourceLocated(item) {
    if (item && item.primary_source_verified === true) return true;
    const metadata = extractionMetadata(item);
    const official = !!(item && item.source_authenticity === "official_primary") || metadata.source_authenticity === "official_primary";
    const row = item || {};
    const reference = [row.primary_source_url, row.source_url, row.official_application_url, row.application_url]
      .map(safeHttps).find(url => url && !isDiscoveryAggregator(url));
    return official && !!reference;
  }
  function verificationLevel(item) {
    if (primarySourceLocated(item)) return "VERIFIED";
    const row = item || {}, metadata = extractionMetadata(row);
    const evidenceUrl = row.primary_source_url || row.source_url || row.source_publication_url;
    const crediblePublisher = !!safeHttps(evidenceUrl) && !isDiscoveryAggregator(evidenceUrl);
    if (crediblePublisher && (row.verification_level === "SOURCE-BACKED PROSPECTS" && row.source_grade === "secondary" ||
        row.source_authenticity === "reputable_secondary" || metadata.source_authenticity === "reputable_secondary")) return "SOURCE-BACKED PROSPECTS";
    return "RESEARCH LEADS";
  }
  function classification(item) {
    const level = verificationLevel(item);
    return level === "VERIFIED" ? "Verified Funding Opportunity" :
      level === "SOURCE-BACKED PROSPECTS" ? "Corporate Funding Prospect" : "Research Lead";
  }
  function publicTitle(value, publishers) {
    let title = publicText(value);
    const rawNames = (Array.isArray(publishers) ? publishers : [publishers]).flatMap(value => {
      const raw = text(value);
      return [raw, ...raw.split(/\s+[-–—|·•]\s+/)];
    });
    const names = rawNames.map(publicText).filter(name => name.length >= 3);
    for (const name of names) {
      const escaped = name.split("").map(ch => "\\.^$*+?()[]{}|".includes(ch) ? "\\" + ch : ch).join("");
      const suffix = new RegExp("(?:\\s*(?:[-–—|·•]\\s*)|\\s+)" + escaped + "\\s*$", "i");
      title = title.replace(suffix, "").trim();
    }
    return publicText(title);
  }
  function applicationDestination(item) {
    const row = item || {};
    const explicit = [row.official_application_url, row.application_url, row.primary_application_url, row.application_destination_url, row.funder_application_url]
      .map(safeHttps).find(Boolean);
    if (explicit && !isDiscoveryAggregator(explicit)) return { url: explicit, kind: "application" };
    return null;
  }
  function evidenceReference(item) {
    const row = item || {};
    const verified = primarySourceLocated(row);
    const candidates = verified
      ? [row.primary_source_url, row.official_application_url, row.application_url, row.source_url, row.source_publication_url]
      : [row.primary_source_url, row.source_url, row.source_publication_url];
    for (const candidate of candidates) {
      const url = safeHttps(candidate);
      if (url && !isDiscoveryAggregator(url)) return url;
    }
    return "";
  }
  function detailHref(item, dataset) {
    return "intelligence-record.html?dataset=" + encodeURIComponent(dataset || "funding") + "&id=" + encodeURIComponent(platformReferenceId(item));
  }
  function evidenceDrawerHtml(item) {
    const row = item || {};
    const level = verificationLevel(row);
    const ref = evidenceReference(row);
    const metadata = extractionMetadata(row);
    const checked = row.primary_source_verified_at || row.verified_at || row.last_checked_at_ist || row.last_checked_at_utc || row.last_checked_at || metadata.checked_at || "Not recorded";
    const rawSummary = row.source_excerpt || row.evidence || row.source_summary || row.summary || row.purpose || "No evidence summary recorded.";
    const summary = publicTitle(rawSummary, [row.source_publication, row.source_publisher, row.publisher, row.source_name]);
    const verifiedPrimary = primarySourceLocated(row);
    const originalLocated = verifiedPrimary ? "Yes" : "No";
    const independent = verifiedPrimary ? "Yes" : "No";
    const referenceLabel = verifiedPrimary ? "Original funder source reference" : "Published evidence reference";
    return '<details class="evidence-drawer"><summary>Evidence &amp; Verification</summary>' +
      '<div class="evidence-drawer-body"><div><b>Evidence status</b>' + escapeHtml(level) + '</div>' +
      '<div><b>Verification date</b>' + escapeHtml(checked) + '</div>' +
      '<div><b>Evidence summary</b>' + escapeHtml(summary) + '</div>' +
      '<div><b>Original funder announcement located</b>' + originalLocated + '</div>' +
      '<div><b>Independently verified</b>' + independent + '</div>' +
      (ref ? '<div><b>' + referenceLabel + '</b><a href="' + escapeHtml(ref) + '" target="_blank" rel="noopener">View source reference ↗</a></div>' :
        '<div><b>Original source reference</b>Not available in the public record. Administrators retain the discovery reference for review.</div>') +
      '</div></details>';
  }
  return { safeHttps, isDiscoveryAggregator, publicText, publicTitle, escapeHtml, platformReferenceId, verificationLevel, classification, applicationDestination, evidenceReference, detailHref, evidenceDrawerHtml };
});
