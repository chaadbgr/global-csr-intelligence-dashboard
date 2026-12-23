import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../cloudflare/ai-platform/src/funding-intelligence.js", import.meta.url), "utf8");
const moduleUrl = "data:text/javascript;base64," + Buffer.from(source, "utf8").toString("base64");
const worker = await import(moduleUrl);

const aggregator = {
  title: "A funding lead", funder: "Example Foundation", source_authenticity: "reputable_aggregator",
  application_url: "https://news.google.com/rss/articles/example"
};
assert.equal(worker.verifiedApplicationDestination(aggregator, { source_url: aggregator.application_url }, [{ url: aggregator.application_url }]), "");

const noRoute = worker.normaliseOpportunity({
  title: "Research lead", ai_decision: "unverifiable", source_authenticity: "reputable_aggregator",
  application_url: "https://indiapartnernetwork.org/event-details/example", evidence_excerpt: "Evidence remains stored."
}, { source_name: "India Partner Network", source_url: "https://indiapartnernetwork.org/event-details/example" }, "Fallback evidence", []);
assert.equal(noRoute.application_url, "");
assert.equal(noRoute.application_route, "Not independently confirmed");
assert.equal(noRoute.source_url, "https://indiapartnernetwork.org/event-details/example");
assert.equal(noRoute.source_name, "India Partner Network");
assert.equal(noRoute.source_excerpt, "Evidence remains stored.");

const official = worker.normaliseOpportunity({
  title: "Official grant call", ai_decision: "open", decision_confidence: "high", source_authenticity: "official_primary",
  application_url: "https://funder.example/apply", application_route: "Official application page", evidence_excerpt: "Apply online."
}, { source_name: "Example Foundation", source_url: "https://funder.example/notice" }, "Source text", [{ url: "https://funder.example/apply" }]);
assert.equal(official.application_url, "https://funder.example/apply");
assert.equal(official.source_url, "https://funder.example/notice");
assert.equal(official.application_route, "Official application page");
const officialFromAggregator = worker.normaliseOpportunity({
  title: "Official grant call", source_authenticity: "official_primary", application_url: "https://funder.example/apply",
  evidence_excerpt: "The funder accepts applications through its own portal."
}, { source_name: "FundsforNGOs", source_url: "https://fundsforngos.org/example" }, "Published listing.", [{ url: "https://funder.example/apply" }]);
assert.equal(officialFromAggregator.application_url, "https://funder.example/apply");
assert.equal(officialFromAggregator.source_url, "https://fundsforngos.org/example", "discovery provenance stays intact in the private record");

const unlinked = worker.normaliseOpportunity({
  title: "Potential call", source_authenticity: "official_primary", application_url: "https://invented.example/apply", evidence_excerpt: "Notice text."
}, { source_name: "Example Foundation", source_url: "https://funder.example/notice" }, "Source text", []);
assert.equal(unlinked.application_url, "");
assert.equal(unlinked.application_route, "Not independently confirmed");
const verifiedAnnouncementOnly = worker.normaliseOpportunity({
  title: "Verified announcement", source_authenticity: "official_primary", ai_decision: "open", evidence_excerpt: "Official notice."
}, { source_name: "Example Foundation", source_url: "https://funder.example/notice" }, "Source text", []);
assert.equal(verifiedAnnouncementOnly.application_url, "", "a primary announcement is not automatically the application destination");
assert.equal(verifiedAnnouncementOnly.application_route, "Not independently confirmed");
assert.equal(verifiedAnnouncementOnly.source_url, "https://funder.example/notice");

console.log("PASS application destination separation, no fabricated URLs, and stored provenance");
