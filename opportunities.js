(() => {
"use strict";
const $ = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const safeUrl = value => { try { const u = new URL(String(value || "")); return u.protocol === "https:" ? u.href : ""; } catch { return ""; } };
const labels = {india_csr:"India CSR & institutional funding",india_global_grant:"Global grants for Indian NGOs",global_grant:"International grants",global_bid:"International bids & consortium",major_philanthropy:"Major philanthropy",charity_event:"Charity dinner / fundraising event"};
const levelIds = {"VERIFIED":"verifiedCards","SOURCE-BACKED PROSPECTS":"sourceBackedCards","RESEARCH LEADS":"researchLeadCards"};
const levelCounts = {"VERIFIED":"verifiedSectionCount","SOURCE-BACKED PROSPECTS":"sourceBackedSectionCount","RESEARCH LEADS":"researchLeadSectionCount"};
let snapshot = {opportunities:[],funders:[]};
function fmtDate(value) { if(!value||value==="Not disclosed") return "Not disclosed"; const d=new Date(value); if(Number.isNaN(d.getTime())) return value; return new Intl.DateTimeFormat("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"}).format(d); }
function fmtDateTime(value) { if(!value) return "Not recorded"; const d=new Date(value); if(Number.isNaN(d.getTime())) return value; return new Intl.DateTimeFormat("en-IN",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:true,timeZone:"Asia/Kolkata"}).format(d)+" IST"; }
function badgeClass(key) { return key==="charity_event"||key==="event_lead"?"event":key==="potentially_open"?"open":key==="deadline_passed"?"closed":key==="VERIFIED"?"official":""; }
function level(item) {
 if(item.primary_source_verified===true)return "VERIFIED";
 if(item.verification_level==="SOURCE-BACKED PROSPECTS"&&item.source_grade==="secondary")return "SOURCE-BACKED PROSPECTS";
 return "RESEARCH LEADS";
}
function renderOpportunity(item) {
 const evidenceLevel=level(item),src=safeUrl(item.primary_source_url||item.source_url),cat=labels[item.category]||"Funding signal";
 const themeTags=String(item.theme||"").split(/[;,]/).map(x=>x.trim()).filter(Boolean).slice(0,4).map(x=>'<span class="tag">'+esc(x)+'</span>').join("");
 const evidence=String(item.source_excerpt||"").trim();
 const evidenceHtml=evidence?'<div class="op-field"><b>Published evidence</b>'+esc(evidence.slice(0,750))+'</div>':"";
 const sourceLabel=evidenceLevel==="VERIFIED"?"Open primary source ↗":evidenceLevel==="SOURCE-BACKED PROSPECTS"?"Open published source ↗":"Open research lead source ↗";
 const caveat=evidenceLevel==="VERIFIED"?"Primary-source record. Confirm that the call is still current and check every applicant rule.":evidenceLevel==="SOURCE-BACKED PROSPECTS"?"This credible secondary report supports further research. The original funder notice and open status are not verified.":"This is an unverified research lead, not a confirmed grant or funding opportunity.";
 return '<article class="op-card"><div class="op-top"><div><div class="op-funder">'+esc(item.funder||"Funder not identified")+'</div><div class="op-title">'+esc(item.title)+'</div></div><span class="tag '+badgeClass(evidenceLevel)+'">'+esc(evidenceLevel)+'</span></div>'+
 '<div class="op-meta"><span class="tag">'+esc(cat)+'</span><span class="tag">'+esc(item.geography||"Geography not disclosed")+'</span>'+themeTags+'<span class="tag">'+esc(item.source_publication||item.source_kind||"Publisher not stated")+'</span></div>'+ 
 '<div class="op-summary">'+esc(item.summary||"See the linked source and verify the original funder notice.")+'</div>'+evidenceHtml+
 '<div class="op-fields"><div class="op-field"><b>Amount</b>'+esc(item.amount||"Not disclosed")+'</div><div class="op-field"><b>Deadline</b>'+esc(item.deadline||"Not disclosed")+'<br>'+esc(item.deadline_note||"Not confirmed")+'</div><div class="op-field"><b>Published</b>'+esc(fmtDate(item.publication_date))+'</div><div class="op-field"><b>Geography / eligibility</b>'+esc(item.india_relevance||"Not assessed")+'</div><div class="op-field"><b>Participation route</b>'+esc(item.applicant_route||"Not confirmed")+'</div></div>'+
 '<div class="op-caveat">'+esc(caveat)+' '+esc(item.eligibility_note||"")+'</div>'+
 '<div class="op-links">'+(src?'<a href="'+esc(src)+'" target="_blank" rel="noopener">'+sourceLabel+'</a>':"")+'<span class="tiny">Last checked '+esc(fmtDateTime(item.last_checked_at_ist||item.last_checked_at_utc))+'</span></div></article>';
}
function renderFunders(rows) {
 $("directoryCount").textContent=rows.length+" monitored institutions · directory status is not an open call";
 $("funderDirectory").innerHTML=rows.length?rows.map(f=>{
  const url=safeUrl(f.application_url),secondary=safeUrl(f.secondary_url);
  const type=({major_philanthropy:"Major philanthropy",india_philanthropy:"India philanthropy",multilateral_bids:"International portal",charity_events:"Event source"})[f.funder_type]||"Institution";
  return '<article class="funder-card"><h3>'+esc(f.name)+'</h3><span class="tag">'+type+'</span><div class="focus">'+esc(f.focus)+'</div><div class="route"><b>Route:</b> '+esc(f.route)+'</div><div class="note">'+esc(f.eligibility_note)+'</div><div class="status-line">'+esc(f.status)+'</div>'+(url?'<a href="'+esc(url)+'" target="_blank" rel="noopener">Official funding / opportunity page ↗</a>':"")+(secondary?'<div><a href="'+esc(secondary)+'" target="_blank" rel="noopener">Related calls portal ↗</a></div>':"")+'</article>';
 }).join(""):'<div class="empty">No funders match this filter.</div>';
}
function renderAll() {
 const q=$("search").value.trim().toLowerCase(),verification=$("verification").value,category=$("category").value,status=$("status").value,scope=$("scope").value,only=$("onlyIndiaEligible").checked;
 const matches=(snapshot.opportunities||[]).filter(item=>{
  const itemLevel=level(item),hay=[item.title,item.funder,item.summary,item.source_excerpt,item.source_publication,item.geography,item.theme,item.applicant_route,item.discovery_query,item.verification_status].join(" ").toLowerCase();
  const india=item.category==="india_csr"||item.category==="india_global_grant"||String(item.country||"").toLowerCase()==="india"||String(item.geography||"").toLowerCase().includes("india");
  return (!q||hay.includes(q))&&(!verification||itemLevel===verification)&&(!category||item.category===category)&&(!status||item.status_key===status)&&(!scope||(scope==="india"&&india)||(scope==="global"&&!india))&&(!only||(itemLevel==="VERIFIED"&&item.verified_eligible_in_india===true));
 });
 for(const itemLevel of Object.keys(levelIds)){
  const rows=matches.filter(item=>level(item)===itemLevel),host=$(levelIds[itemLevel]);
  $(levelCounts[itemLevel]).textContent=rows.length+" shown";
  host.innerHTML=rows.length?rows.map(renderOpportunity).join(""):'<div class="empty">'+(itemLevel==="VERIFIED"?"No primary-source findings match these filters yet.":itemLevel==="SOURCE-BACKED PROSPECTS"?"No source-backed prospects match these filters yet.":"No research leads match these filters yet.")+'</div>';
 }
 const counts=snapshot.verification_counts||{};
 const totals={"VERIFIED":Number(counts["VERIFIED"])||0,"SOURCE-BACKED PROSPECTS":Number(counts["SOURCE-BACKED PROSPECTS"])||0,"RESEARCH LEADS":Number(counts["RESEARCH LEADS"])||0};
 const snapshotRecords=Array.isArray(snapshot.opportunities)?snapshot.opportunities.length:0;
 $("totalCount").textContent=totals.VERIFIED.toLocaleString("en-IN");
 $("indiaCount").textContent=totals["SOURCE-BACKED PROSPECTS"].toLocaleString("en-IN");
 $("bidCount").textContent=totals["RESEARCH LEADS"].toLocaleString("en-IN");
 $("philanthropyCount").textContent=snapshotRecords.toLocaleString("en-IN");
 $("verifiedCount").textContent=String(snapshot.verified_open_india_eligible||0);
 const fq=$("funderSearch").value.trim().toLowerCase(),ft=$("funderType").value;
 renderFunders((snapshot.funders||[]).filter(f=>(!ft||f.funder_type===ft)&&(!fq||JSON.stringify(f).toLowerCase().includes(fq))));
 const automation=snapshot.automation||{},manualSnapshot=automation.snapshot_method==="manual_public_source_curation";
 const stamp=automation.last_refresh_at_ist||snapshot.generated_at_ist||snapshot.generated_at_utc||"";
 const scanMs=stamp?Date.parse(stamp):NaN,scanStale=!Number.isFinite(scanMs)||Date.now()-scanMs>90*60*1000;
 if(manualSnapshot){
  const lastScan=automation.last_automated_scan_at_ist||"date not recorded";
  const scanFeeds=(automation.last_automated_scan_feeds_succeeded??0)+"/"+(automation.last_automated_scan_feeds_configured??0);
  $("updatedAt").textContent=(scanStale?"⚠ STALE · ":"")+"Manual snapshot updated "+fmtDateTime(stamp)+" · latest automated scan "+fmtDateTime(lastScan)+" ("+scanFeeds+" feeds)";
 }else $("updatedAt").textContent=scanStale?"⚠ STALE · Last refresh "+fmtDateTime(stamp):"Last refresh "+fmtDateTime(stamp)+" · automatic refresh active";
 const scanLabel=manualSnapshot?"Manual public-source snapshot · latest automated scan "+fmtDateTime(automation.last_automated_scan_at_ist)+" ("+(automation.last_automated_scan_feeds_succeeded??0)+"/"+(automation.last_automated_scan_feeds_configured??0)+" feeds successful).":""+(automation.feeds_succeeded??0)+"/"+(automation.feeds_configured??0)+" searches succeeded.";
 $("feedSummary").textContent=totals.VERIFIED+" verified · "+totals["SOURCE-BACKED PROSPECTS"]+" source-backed prospects · "+totals["RESEARCH LEADS"]+" research leads · "+snapshotRecords+" records in this snapshot · "+scanLabel;
 $("policyText").textContent=snapshot.automation?.snapshot_method==="manual_public_source_curation"?"Public-source records are manually curated alongside the latest automated scan":snapshot.automation?.run_url?"Automation run · "+snapshot.automation.run_url:"Public-source discovery · verification classes kept separate";
}
let lastRefreshAttemptAt=0,loadInFlight=false;
async function load(quiet=false) {
 if(loadInFlight)return;
 loadInFlight=true;lastRefreshAttemptAt=Date.now();
 if(!quiet)$("feedSummary").textContent="Refreshing the latest funding snapshot…";
 try {
  const response=await fetch("opportunities.json?ts="+Date.now(),{cache:"no-store"});
  if(!response.ok)throw new Error("opportunities.json HTTP "+response.status);
  const next=await response.json();
  snapshot=next&&typeof next==="object"?next:{opportunities:[],funders:[]};
  if(!Array.isArray(snapshot.opportunities))snapshot.opportunities=[];
  if(!Array.isArray(snapshot.funders))snapshot.funders=[];
  snapshot.opportunities=snapshot.opportunities.filter(item=>item&&typeof item==="object"&&safeUrl(item.primary_source_url||item.source_url));
  renderAll();
 } catch(error) {
  console.warn("Opportunity background refresh failed:",error);
  $("feedSummary").textContent="Opportunity snapshot unavailable: "+error.message;
 } finally {loadInFlight=false;}
}
["search","verification","category","status","scope","onlyIndiaEligible","funderSearch","funderType"].forEach(id=>$(id).addEventListener(id==="search"||id==="funderSearch"?"input":"change",renderAll));
$("refreshView").addEventListener("click",()=>load(false));
load(false);
const AUTO_REFRESH_MS=5*60*1000;
setInterval(()=>{if(!document.hidden)load(true);},AUTO_REFRESH_MS);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&Date.now()-lastRefreshAttemptAt>=AUTO_REFRESH_MS)load(true);});
})();
