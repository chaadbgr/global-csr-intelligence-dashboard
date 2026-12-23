const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const presentation = require("../record-presentation.js");

const sample = {
  id: "stable-source-record-42",
  funder: "Example Foundation",
  programme: "Community Climate RFP",
  verification_level: "SOURCE-BACKED PROSPECTS",
  source_grade: "secondary",
  source_publication: "India Partner Network",
  source_url: "https://indiapartnernetwork.org/event-details/example",
  source_excerpt: "India Partner Network reports a call.",
  first_seen_at_utc: "2026-12-20T00:00:00Z"
};

assert.equal(presentation.classification(sample), "Research Lead", "aggregator evidence remains a research lead until a credible publisher is found");
assert.equal(presentation.classification({ verification_level: "SOURCE-BACKED PROSPECTS", source_grade: "secondary",
  source_url: "https://www.thehindu.com/news/example.html" }), "Corporate Funding Prospect");
assert.equal(presentation.isDiscoveryAggregator(sample.source_url), true);
assert.equal(presentation.publicText(sample.source_excerpt), "reports a call.");
assert.equal(presentation.publicTitle("Call for Applications · The CSR Universe", "The CSR Universe"), "Call for Applications", "publisher attribution stays in evidence, not the public record title");
assert.equal(presentation.publicTitle("Call for Applications · FundsforNGOs", "FundsforNGOs"), "Call for Applications", "aggregator suffixes are removed from the public title");
assert.equal(presentation.publicTitle("Call for Applications: Bezos Scholars Program (United States) - fundsforNGOs - Grants and Resources for Sustainability", "fundsforNGOs - Grants and Resources for Sustainability"), "Call for Applications: Bezos Scholars Program (United States)", "chained publisher suffixes are removed from public summaries and titles");
assert.equal(presentation.publicTitle("Andersen Corporate Foundation commits $743,000 to 69 nonprofits Woodworking Network", "Woodworking Network"), "Andersen Corporate Foundation commits $743,000 to 69 nonprofits", "publisher names appended without punctuation are removed from public summaries");
assert.doesNotMatch(presentation.publicText("FundsforNGOs · CSRBOX · NGOBOX · India Partner Network · Google News · MSME Africa"), /FundsforNGOs|CSRBOX|NGOBOX|India Partner Network|Google News|MSME Africa|discovery publisher/i, "public lead copy hides discovery platform branding");
assert.equal(presentation.applicationDestination(sample), null, "a discovery URL cannot become an application destination");
const refBefore = presentation.platformReferenceId(sample);
const refreshed = { ...sample, first_seen_at_utc: "2026-12-21T00:00:00Z", source_excerpt: "Updated evidence" };
assert.equal(presentation.platformReferenceId(refreshed), refBefore, "record IDs remain stable across refresh metadata changes");
assert.match(refBefore, /^ACSI-[0-9A-F]{16}$/);
const publicDrawer = presentation.evidenceDrawerHtml(sample);
assert.match(publicDrawer, /Evidence &amp; Verification/);
assert.match(publicDrawer, /Original funder announcement located/);
assert.match(publicDrawer, /Not available in the public record/);
assert.doesNotMatch(publicDrawer, /indiapartnernetwork\.org|India Partner Network/i);
const publisherDrawer = presentation.evidenceDrawerHtml({ source_excerpt: "Andersen Corporate Foundation commits $743,000 to 69 nonprofits Woodworking Network", source_publication: "Woodworking Network", source_publication_url: "https://www.woodworkingnetwork.com/" });
assert.doesNotMatch(publisherDrawer, /Woodworking Network/);
assert.match(publisherDrawer, /https:\/\/www\.woodworkingnetwork\.com/);

const verified = {
  id: "primary-1", primary_source_verified: true,
  primary_source_url: "https://funder.example/notice",
  application_url: "https://funder.example/apply",
  source_grade: "official_primary"
};
assert.deepEqual(presentation.applicationDestination(verified), {
  url: "https://funder.example/apply", kind: "application"
});
const verifiedWithoutApplication = { ...verified, application_url: "", source_url: "https://funder.example/notice" };
assert.equal(presentation.applicationDestination(verifiedWithoutApplication), null, "an announcement URL is evidence, not an application route");
assert.doesNotMatch(presentation.publicText("Read https://fundsforngos.org/call for details"), /fundsforngos\.org/i);
assert.equal(presentation.verificationLevel({ verification_state: "ai_verified_open", source_url: "https://fundsforngos.org/call" }), "RESEARCH LEADS",
  "an AI status or aggregator URL cannot establish primary-source verification");
assert.equal(presentation.verificationLevel({ verification_state: "ai_verified_open", source_url: "https://funder.example/call",
  ai_extraction_json: JSON.stringify({ source_authenticity: "official_primary" }) }), "VERIFIED");
assert.equal(presentation.verificationLevel({ verification_state: "ai_verified_open", source_url: "https://fundsforngos.org/call",
  application_url: "https://funder.example/apply", ai_extraction_json: JSON.stringify({ source_authenticity: "official_primary" }) }), "VERIFIED",
  "a located official application page can support primary-source verification");

const root = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");
const index = read("index.html");
const radar = read("opportunities.js");
const recordPage = read("intelligence-record.js");
const proposal = read("proposal-mapping.js");
const ai = read("ai-intelligence.js");
const company = read("company-intelligence-client.js");
const admin = read("private-funding-intelligence.js");
const worker = read("cloudflare/ai-platform/src/funding-intelligence.js");
const data = JSON.parse(read("data.json"));

assert.ok(data.records.length > 0, "existing Funding Intelligence records remain present");
assert.match(index, /Open intelligence record/);
assert.match(index, /Platform-curated Funding Intelligence/);
assert.match(index, /return AshrujitIntelligence\.verificationLevel\(r\)/, "main feed uses the shared evidence-tier rule");
assert.match(index, /Search and filter Ashrujit CSR Intelligence records/);
assert.doesNotMatch(index, /href=\"'\+esc\(src\)/, "main lead rows do not open discovery links directly");
assert.match(radar, /Evidence & Verification/);
assert.match(radar, /window\.AshrujitIntelligence\.verificationLevel\(item\)/, "Radar grouping and labels use the same evidence rule");
assert.doesNotMatch(radar, /source_publication\|\|item\.source_kind/, "publisher badges are hidden from opportunity cards");
assert.match(radar, /publicTitle\(item\.title/, "opportunity card titles hide publisher suffixes");
assert.match(radar, /publicTitle\(item\.summary/, "opportunity card summaries hide publisher suffixes");
assert.match(index, /publicTitle\(field\(r,"programme"/, "funding dashboard titles hide publisher suffixes");
assert.match(recordPage, /api\.publicTitle\(title/, "record detail titles hide publisher suffixes");
assert.match(recordPage, /api\.publicTitle\(summary/, "record detail summaries hide publisher suffixes");
assert.match(proposal, /NGO-Matched Opportunity/);
assert.match(proposal, /detailHref\(r,\"funding\"\)/);
assert.match(ai, /dataset=funding&source=/);
assert.match(company, /dataset=private&id=/);
assert.match(admin, /Open source page/);
assert.match(admin, /item\.source_url/);
assert.match(worker, /source_url,source_name,source_excerpt/);
assert.match(proposal, /function matchChannels/);
assert.match(proposal, /function matchedRfps/);
assert.match(proposal, /feedData=Array\.isArray\(pb\.records\)/);


const detailHtml = read("intelligence-record.html");
const deploymentWorkflow = read(".github/workflows/deploy.yml");
const helperVersion = html => {
  const match = html.match(/<script src="record-presentation\.js\?v=([^"]+)"/);
  assert.ok(match, "record presentation helper has an explicit cache-busting version");
  return match[1];
};
assert.equal(helperVersion(detailHtml), helperVersion(index), "detail page and dashboard load the same cache-busted presentation helper");
assert.ok(detailHtml.indexOf('src="record-presentation.js') < detailHtml.indexOf('src="intelligence-record.js'), "presentation helper loads before the record renderer");
assert.ok(read("_headers").includes("/intelligence-record*\n  Cache-Control: no-store, no-cache, must-revalidate"), "detail page responses are not cached");
for (const file of ["intelligence-record.html", "intelligence-record.js", "record-presentation.js", "scripts/test_record_presentation.js"]) {
  assert.ok(deploymentWorkflow.includes('- "' + file + '"'), "Pages deployment watches " + file);
}

console.log("PASS public presentation, official destinations, stable references, provenance, and matching checks");
