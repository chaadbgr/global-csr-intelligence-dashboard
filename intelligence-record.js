(function () {
  "use strict";
  const api = window.AshrujitIntelligence;
  const root = document.getElementById("recordRoot");
  const params = new URLSearchParams(location.search);
  const dataset = params.get("dataset") || "funding";
  const reference = params.get("id") || "";
  const source = params.get("source") || "";
  const clean = value => api.publicText(value == null ? "" : value);
  const esc = value => api.escapeHtml ? api.escapeHtml(value) : clean(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  function itemText(item, keys, fallback) {
    for (const key of keys) if (item[key] !== undefined && item[key] !== null && String(item[key]).trim()) return clean(item[key]);
    return fallback;
  }
  function sectorText(item) {
    const value = item.sectors || item.themes_json || item.theme;
    if (Array.isArray(value)) return value.map(clean).filter(Boolean).join(", ") || "Not disclosed";
    const raw = clean(value);
    if (!raw) return "Not disclosed";
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(clean).filter(Boolean).join(", ") || "Not disclosed";
    } catch {}
    return raw;
  }
  function recordHtml(item) {
    const level = api.verificationLevel(item), classification = api.classification(item);
    const destination = api.applicationDestination(item);
    const sectors = sectorText(item);
    const title = itemText(item, ["title", "programme", "program", "project_name"], "Funding intelligence record");
    const displayTitle = api.publicTitle ? api.publicTitle(title, [item.source_publication, item.source_publisher, item.publisher, item.source_name]) : title;
    const deadline = item.deadline && !/not disclosed|unknown/i.test(String(item.deadline)) ?
      (level === "VERIFIED" ? clean(item.deadline) + " · primary source" : clean(item.deadline) + " · reported, not confirmed") : "Not confirmed";
    const app = destination ? '<a class="action" href="' + esc(destination.url) + '" target="_blank" rel="noopener">' +
      (destination.kind === "application" ? "Open application destination ↗" : "Open original funder source ↗") + '</a>' :
      '<div class="notice"><b>Application route:</b> Not independently confirmed</div>';
    const matched = Number.isFinite(Number(item.match_score)) ? '<div class="field"><b>NGO compatibility score</b>' + esc(item.match_score) + ' / 100</div>' : "";
    const eligibility = item.eligibility_note || item.eligibility_summary || item.india_relevance || "Not disclosed";
    const updated = item.last_checked_at_ist || item.last_checked_at_utc || item.updated_at || item.first_seen_at_ist || item.first_seen_at_utc || "Not recorded";
    const summary = item.summary || item.purpose || item.project_summary || "No additional summary recorded.";
    const displaySummary = api.publicTitle ? api.publicTitle(summary, [item.source_publication, item.source_publisher, item.publisher, item.source_name]) : clean(summary);
    return '<div class="record-head"><div><div class="brandline">Discovered by Ashrujit CSR Intelligence</div>' +
      '<div class="funder">' + esc(itemText(item, ["funder", "company", "foundation"], "Funder not disclosed")) + '</div>' +
      '<h2>' + esc(displayTitle) + '</h2></div>' +
      '<span class="pill">' + esc(classification) + '</span></div>' +
      '<div class="ref">Platform reference ID · ' + esc(api.platformReferenceId(item)) + (dataset === "matched" ? ' · <b>NGO-Matched Opportunity</b>' : "") + '</div>' +
      '<p class="intro">' + esc(displaySummary) + '</p><div class="grid">' +
      '<div class="field"><b>Geography</b>' + esc(item.geography || item.country || "Not disclosed") + '</div>' +
      '<div class="field"><b>Sector</b>' + esc(sectors) + '</div>' +
      '<div class="field"><b>Funding amount</b>' + esc(item.amount || item.amount_text || "Not disclosed") + '</div>' +
      '<div class="field"><b>Deadline</b>' + esc(deadline) + '</div>' +
      '<div class="field"><b>Eligibility</b>' + esc(eligibility) + '</div>' +
      '<div class="field"><b>Application route</b>' + (destination ? esc(item.applicant_route || "Destination published in the platform record") : "Not independently confirmed") + '</div>' +
      '<div class="field"><b>Intelligence classification</b>' + esc(classification) + '</div>' +
      '<div class="field"><b>Last updated</b>' + esc(updated) + '</div>' + matched + '</div>' + app +
      api.evidenceDrawerHtml(item);
  }
  async function publicRecord() {
    const name = dataset === "radar" ? "opportunities.json" : "data.json";
    const response = await fetch(name + "?ts=" + Date.now(), { cache: "no-store" });
    if (!response.ok) throw new Error("Platform snapshot unavailable (HTTP " + response.status + ").");
    const payload = await response.json();
    const rows = dataset === "radar" ? payload.opportunities || [] : payload.records || [];
    return rows.find(row => (reference && api.platformReferenceId(row) === reference) ||
      (source && [row.source_url, row.primary_source_url].includes(source)));
  }
  async function privateRecord() {
    const base = window.CSRAuth && window.CSRAuth.base ? window.CSRAuth.base() : "";
    const token = window.CSRAuth && window.CSRAuth.token ? window.CSRAuth.token() : sessionStorage.getItem("csr_user_session") || "";
    if (!base || !token) throw new Error("Sign in to view this private intelligence record.");
    const response = await fetch(base.replace(/\/+$/, "") + "/api/funding/opportunities?limit=200", {
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, cache: "no-store"
    });
    if (!response.ok) throw new Error("Private record could not be loaded (HTTP " + response.status + ").");
    const payload = await response.json();
    return (payload.opportunities || []).find(row => api.platformReferenceId(row) === reference);
  }
  async function load() {
    if (!api) { root.innerHTML = '<p class="error">Platform record tools did not load. Refresh this page.</p>'; return; }
    try {
      const item = dataset === "private" ? await privateRecord() : await publicRecord();
      if (!item) throw new Error("This platform record was not found in the current snapshot.");
      root.innerHTML = recordHtml(item);
    } catch (error) {
      root.innerHTML = '<h2>Intelligence record unavailable</h2><p class="error">' + esc(error.message || "Could not load this record.") + '</p><a class="action" href="index.html">Return to Funding Intelligence</a>';
    }
  }
  load();
})();
