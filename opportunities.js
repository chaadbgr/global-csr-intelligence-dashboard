(() => {
"use strict";
const $ = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const safeUrl = value => { try { const u = new URL(String(value || "")); return u.protocol === "https:" ? u.href : ""; } catch { return ""; } };
const labels = {india_csr:"India CSR & institutional funding",india_global_grant:"Global grants for Indian NGOs",global_grant:"International grants",global_bid:"International bids & consortium",major_philanthropy:"Major philanthropy",charity_event:"Charity dinner / fundraising event"};
let snapshot = {opportunities:[],funders:[]};
function fmtDate(value) { if(!value||value==="Not disclosed") return "Not disclosed"; const d=new Date(value); if(Number.isNaN(d.getTime())) return value; return new Intl.DateTimeFormat("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"}).format(d); }
function fmtDateTime(value) { if(!value) return "Not recorded"; const d=new Date(value); if(Number.isNaN(d.getTime())) return value; return new Intl.DateTimeFormat("en-IN",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:true,timeZone:"Asia/Kolkata"}).format(d)+" IST"; }
function badgeClass(key) { return key==="charity_event"||key==="event_lead"?"event":key==="potentially_open"?"open":key==="deadline_passed"?"closed":key==="official_notice"?"official":""; }
function renderOpportunity(item) {
 const src=safeUrl(item.primary_source_url||item.source_url), cat=labels[item.category]||"Funding opportunity";
 return '<article class="op-card"><div class="op-top"><div><div class="op-funder">'+esc(item.funder||"Funder not identified")+'</div><div class="op-title">'+esc(item.title)+'</div></div><span class="tag '+badgeClass(item.status_key)+'">'+esc(item.status_label||"Needs review")+'</span></div>'+
 '<div class="op-meta"><span class="tag">'+esc(cat)+'</span><span class="tag">'+esc(item.geography||"Geography not disclosed")+'</span><span class="tag '+(item.source_kind==="Official Grants.gov registry"?"official":"")+'">'+esc(item.source_kind||"Official primary source")+'</span></div>'+
 '<div class="op-summary">'+esc(item.summary||"See original source for details.")+'</div>'+
 '<div class="op-fields"><div class="op-field"><b>Amount</b>'+esc(item.amount||"Not disclosed")+'</div><div class="op-field"><b>Deadline</b>'+esc(item.deadline||"Not disclosed")+'<br>'+esc(item.deadline_note||"Verify official call")+'</div><div class="op-field"><b>India relevance</b>'+esc(item.india_relevance||"Not assessed")+'</div><div class="op-field"><b>Participation route</b>'+esc(item.applicant_route||"Not confirmed")+'</div></div>'+
 (item.category==="charity_event"?'<div class="op-caveat">This is an event lead, not a grant. Beneficiary / speaker / partnership access is not confirmed.</div>':"")+
 '<div class="op-caveat"><b>Eligibility / verification:</b> '+esc(item.eligibility_note||"Check the official call. No eligibility is assumed.")+'</div>'+
 '<div class="op-links">'+(src?'<a href="'+esc(src)+'" target="_blank" rel="noopener">Open original source ↗</a>':"")+'<span class="tiny">Last scan '+esc(fmtDate(item.last_checked_at_ist||item.last_checked_at_utc))+'</span></div></article>';
}
function renderFunders(rows) {
 $("directoryCount").textContent=rows.length+" monitored institutions · directory status is not an open call";
 $("funderDirectory").innerHTML=rows.length?rows.map(f=>{
  const url=safeUrl(f.application_url), secondary=safeUrl(f.secondary_url);
  const type=({major_philanthropy:"Major philanthropy",india_philanthropy:"India philanthropy",multilateral_bids:"International portal",charity_events:"Event source"})[f.funder_type]||"Institution";
  return '<article class="funder-card"><h3>'+esc(f.name)+'</h3><span class="tag">'+type+'</span><div class="focus">'+esc(f.focus)+'</div><div class="route"><b>Route:</b> '+esc(f.route)+'</div><div class="note">'+esc(f.eligibility_note)+'</div><div class="status-line">'+esc(f.status)+'</div>'+(url?'<a href="'+esc(url)+'" target="_blank" rel="noopener">Official funding / opportunity page ↗</a>':"")+(secondary?'<div><a href="'+esc(secondary)+'" target="_blank" rel="noopener">Related calls portal ↗</a></div>':"")+'</article>';
 }).join(""):'<div class="empty">No funders match this filter.</div>';
}
function renderAll() {
 const q=$("search").value.trim().toLowerCase(), category=$("category").value, status=$("status").value, scope=$("scope").value, only=$("onlyIndiaEligible").checked;
 const rows=snapshot.opportunities.filter(x=>(x.primary_source_verified===true||x.source_kind==="Official Grants.gov registry")).filter(x=>{
  const hay=[x.title,x.funder,x.summary,x.geography,x.theme,x.applicant_route,x.discovery_query].join(" ").toLowerCase();
  const india=x.category==="india_csr"||x.category==="india_global_grant"||String(x.country||"").toLowerCase()==="india";
  return (!q||hay.includes(q))&&(!category||x.category===category)&&(!status||x.status_key===status)&&(!scope||(scope==="india"&&india)||(scope==="global"&&!india))&&(!only||x.verified_eligible_in_india===true);
 });
 $("opportunityCards").innerHTML=rows.length?rows.map(renderOpportunity).join(""):'<div class="empty">No verified original-source opportunities match these filters yet. Discovery-only and aggregator records are never displayed. Use the funder directory below to monitor official funding routes.</div>';
 $("feedSummary").textContent= "Showing "+rows.length+" of "+snapshot.opportunities.length+" verified original-source opportunities · "+(snapshot.automation?.feeds_succeeded??0)+"/"+(snapshot.automation?.feeds_configured??0)+" searches succeeded on the latest scan.";
 const counts=snapshot.counts||{};
 $("totalCount").textContent=snapshot.opportunities.length.toLocaleString("en-IN");
 $("indiaCount").textContent=((counts.india_csr||0)+(counts.india_global_grant||0)).toLocaleString("en-IN");
 $("bidCount").textContent=(counts.global_bid||0).toLocaleString("en-IN");
 $("philanthropyCount").textContent=(counts.major_philanthropy||0).toLocaleString("en-IN");
 $("verifiedCount").textContent=String(snapshot.verified_open_india_eligible||0);
 const fq=$("funderSearch").value.trim().toLowerCase(), ft=$("funderType").value;
 renderFunders((snapshot.funders||[]).filter(f=>(!ft||f.funder_type===ft)&&(!fq||JSON.stringify(f).toLowerCase().includes(fq))));
 const scanStamp=snapshot.generated_at_utc||snapshot.generated_at_ist||"";
 const scanMs=scanStamp?Date.parse(scanStamp):NaN;
 const scanStale=!Number.isFinite(scanMs)||Date.now()-scanMs>90*60*1000;
 $("updatedAt").textContent=scanStale
  ?"⚠ STALE · Automatic update delayed · last scan "+(snapshot.generated_at_ist?fmtDateTime(snapshot.generated_at_ist):"not recorded")
  :"Last scan "+fmtDateTime(snapshot.generated_at_ist||snapshot.generated_at_utc)+" · automatic refresh active";
 $("policyText").textContent=snapshot.automation?.run_url?"Automation run · "+snapshot.automation.run_url:"Original publisher pages only · aggregator references are excluded";
}
let lastRefreshAttemptAt=0, loadInFlight=false;
async function load(quiet=false) {
 if(loadInFlight)return;
 loadInFlight=true;
 lastRefreshAttemptAt=Date.now();
 if(!quiet)$("opportunityCards").innerHTML='<div class="empty">Refreshing opportunity snapshot…</div>';
 try {
  const response=await fetch("opportunities.json?ts="+Date.now(),{cache:"no-store"});
  if(!response.ok) throw new Error("opportunities.json HTTP "+response.status);
  snapshot=await response.json();
  if(!Array.isArray(snapshot.opportunities)) snapshot.opportunities=[];
  if(!Array.isArray(snapshot.funders)) snapshot.funders=[];
  snapshot.opportunities=snapshot.opportunities.filter(x=>x&&((x.primary_source_verified===true)||x.source_kind==="Official Grants.gov registry"));
  renderAll();
 } catch(error) {
  console.warn("Opportunity background refresh failed:",error);
  if(!snapshot.opportunities.length){
   $("opportunityCards").innerHTML='<div class="empty">Opportunity snapshot unavailable: '+esc(error.message)+'</div>';
   $("feedSummary").textContent="Automated dataset could not be loaded.";
  }
 } finally {
  loadInFlight=false;
 }
}
["search","category","status","scope","onlyIndiaEligible","funderSearch","funderType"].forEach(id=>$(id).addEventListener(id==="search"||id==="funderSearch"?"input":"change",renderAll));
$("refreshView").addEventListener("click",()=>load(false));
load(false);
// Poll the latest published snapshot without resetting filters or reloading the page.
const AUTO_REFRESH_MS=5*60*1000;
setInterval(()=>{if(!document.hidden)load(true);},AUTO_REFRESH_MS);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&Date.now()-lastRefreshAttemptAt>=AUTO_REFRESH_MS)load(true);});
})();