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
 return window.AshrujitIntelligence.verificationLevel(item);
}
function renderOpportunity(item) {
 const evidenceLevel=level(item),cat=labels[item.category]||"Funding signal";
 const ref=window.AshrujitIntelligence.platformReferenceId(item),detail=window.AshrujitIntelligence.detailHref(item,"radar");
 const classification=window.AshrujitIntelligence.classification(item);
 const themeTags=String(item.theme||"").split(/[;,]/).map(x=>x.trim()).filter(Boolean).slice(0,4).map(x=>'<span class="tag">'+esc(window.AshrujitIntelligence.publicText(x))+'</span>').join("");
 const caveat=evidenceLevel==="VERIFIED"?"Primary-source evidence is recorded. Confirm that the call is current and check every applicant rule.":evidenceLevel==="SOURCE-BACKED PROSPECTS"?"Published secondary evidence supports further research. The original funder notice and open status are not confirmed.":"Research lead only; this is not a confirmed grant or funding opportunity.";
 const destination=window.AshrujitIntelligence.applicationDestination(item);
 const route=destination?(item.applicant_route||"Application destination is present in the platform record."):"Not independently confirmed";
 return '<article class="op-card"><div class="op-top"><div><div class="op-funder">'+esc(window.AshrujitIntelligence.publicText(item.funder||"Funder not identified"))+'</div><div class="op-title">'+esc(window.AshrujitIntelligence.publicTitle(item.title,[item.source_publication,item.source_publisher,item.publisher,item.source_name]))+'</div><div class="tiny">Discovered by Ashrujit CSR Intelligence · '+esc(classification)+'</div></div><span class="tag '+badgeClass(evidenceLevel)+'">'+esc(evidenceLevel)+'</span></div>'+
 '<div class="tiny">Platform reference ID · '+esc(ref)+'</div><div class="op-meta"><span class="tag">'+esc(window.AshrujitIntelligence.publicText(cat))+'</span><span class="tag">'+esc(window.AshrujitIntelligence.publicText(item.geography||"Geography not disclosed"))+'</span>'+themeTags+'</div>'+ 
 '<div class="op-summary">'+esc(window.AshrujitIntelligence.publicTitle(item.summary||"See Evidence & Verification for the recorded evidence.",[item.source_publication,item.source_publisher,item.publisher,item.source_name]))+'</div>'+
 '<div class="op-fields"><div class="op-field"><b>Amount</b>'+esc(item.amount||"Not disclosed")+'</div><div class="op-field"><b>Deadline</b>'+esc(item.deadline||"Not disclosed")+'<br>'+esc(window.AshrujitIntelligence.publicText(item.deadline_note||"Not confirmed"))+'</div><div class="op-field"><b>Published</b>'+esc(fmtDate(item.publication_date))+'</div><div class="op-field"><b>Geography / eligibility</b>'+esc(window.AshrujitIntelligence.publicText(item.india_relevance||"Not assessed"))+'</div><div class="op-field"><b>Application route</b>'+esc(window.AshrujitIntelligence.publicText(route))+'</div></div>'+
 '<div class="op-caveat">'+esc(caveat)+' '+esc(window.AshrujitIntelligence.publicText(item.eligibility_note||""))+'</div>'+window.AshrujitIntelligence.evidenceDrawerHtml(item)+
 '<div class="op-links"><a href="'+esc(detail)+'">Open CSR Opportunity Intelligence →</a><span class="tiny">Last updated '+esc(fmtDateTime(item.last_checked_at_ist||item.last_checked_at_utc))+'</span></div></article>';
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
 const allOpportunities=Array.isArray(snapshot.opportunities)?snapshot.opportunities:[];
 const totals=allOpportunities.reduce((acc,item)=>{acc[level(item)]++;return acc;},{"VERIFIED":0,"SOURCE-BACKED PROSPECTS":0,"RESEARCH LEADS":0});
 const snapshotRecords=allOpportunities.length;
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
