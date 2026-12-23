(function(){
"use strict";
const $=id=>document.getElementById(id),API_KEY="ashrujit_ai_api_base",TOKEN_KEY="csr_user_session";
let sources=[],profiles=[],opportunities=[];
const clean=v=>String(v==null?"":v).trim();
const split=v=>clean(v).split(/[;,|\n]/).map(x=>x.trim()).filter(Boolean);
function el(t,c,s){const n=document.createElement(t);if(c)n.className=c;if(s!==undefined)n.textContent=String(s);return n;}
function base(){return clean(localStorage.getItem(API_KEY)).replace(/\/+$/,"");}
function token(){return clean(window.CSRAuth?.token?.()||sessionStorage.getItem(TOKEN_KEY));}
async function api(path,body,method){
 if(!base()||!token())throw new Error("Connect the AI backend first. The private token must be in this browser session.");
 const init={method:method||(body===undefined?"GET":"POST"),headers:{Authorization:"Bearer "+token(),"Content-Type":"application/json"},cache:"no-store"};
 if(body!==undefined)init.body=JSON.stringify(body);
 const r=await fetch(base()+path,init),d=await r.json().catch(()=>({error:"Invalid backend response."}));
 if(!r.ok)throw new Error(d.error||("HTTP "+r.status));return d;
}
function status(s,k){const n=$("pfiStatus");if(n){n.textContent=s;n.className="ai-state"+(k?" "+k:"");}}
function message(s,error){const n=$("pfiMessage");if(n){n.textContent=s;n.className=error?"ai-error":"pfi-message";}}
function link(u,label){if(!u)return null;try{const x=new URL(u);if(x.protocol!=="https:")return null;const a=el("a","ai-source",label||"Open source ↗");a.href=x.href;a.target="_blank";a.rel="noopener noreferrer";return a;}catch{return null;}}
function arr(v){try{return Array.isArray(v)?v:JSON.parse(v||"[]");}catch{return [];}}
function decisionLabel(v){
 const d=String(v||"").replace(/^ai_/,"");
 return d==="eligible"?"ELIGIBLE":d==="ineligible"?"INELIGIBLE":d==="insufficient_information"?"INSUFFICIENT INFORMATION":d.replaceAll("_"," ").toUpperCase();
}
function renderSources(){
 const host=$("pfiSourceList");host.replaceChildren();
 if(!sources.length){host.append(el("div","pm-empty","No sources stored yet."));return;}
 sources.forEach(s=>{
  const card=el("article","pfi-source-card"),head=el("div","pfi-card-head"),title=el("div","");
  title.append(el("strong","",s.source_name),el("div","pfi-muted",s.region+" · "+s.access_mode.replace("_"," ")));
  head.append(title,el("span","pfi-source-state",s.active?"Active":"Manual only"));card.append(head);
  card.append(el("div","pfi-muted",s.last_status+" · Last checked: "+(s.last_checked||"Not yet scanned")));
  const actions=el("div","pfi-actions"),a=link(s.source_url,"Open official source ↗");if(a)actions.append(a);
  const toggle=el("button","pm-secondary",s.active?"Pause":"Activate");toggle.type="button";
  toggle.addEventListener("click",async()=>{try{await api("/api/funding/sources/"+encodeURIComponent(s.id),{active:!s.active},"PATCH");await loadSources();}catch(e){message(e.message,true);}});
  const remove=el("button","pm-secondary","Remove");remove.type="button";
  remove.addEventListener("click",async()=>{if(!confirm("Remove this source from the private watchlist? Stored opportunity records remain."))return;try{await api("/api/funding/sources/"+encodeURIComponent(s.id),undefined,"DELETE");await loadSources();}catch(e){message(e.message,true);}});
  actions.append(toggle,remove);card.append(actions);host.append(card);
 });
}
function renderProfiles(){
 const sel=$("pfiProfileSelect"),filter=$("pfiProfileFilter"),previous=sel.value;sel.replaceChildren();
 sel.append(new Option(profiles.length?"Select NGO / client profile":"Create a profile first",""));
 profiles.forEach(p=>sel.append(new Option(p.profile_name+" · "+p.org_name,p.id)));
 if(profiles.some(p=>p.id===previous))sel.value=previous;
 if(filter){const old=filter.value;filter.replaceChildren(new Option("All profiles",""));profiles.forEach(p=>filter.append(new Option(p.profile_name,p.id)));filter.value=old;}
}
function renderOpportunities(){
 const host=$("pfiOpportunityList");host.replaceChildren();
 const q=clean($("pfiSearch").value).toLowerCase(),v=clean($("pfiVerificationFilter").value);
 const rows=opportunities.filter(x=>(!q||(x.title+" "+x.funder+" "+x.geography+" "+x.project_summary).toLowerCase().includes(q))&&(!v||x.verification_state===v));
 $("pfiOpportunityCount").textContent=rows.length+" records · private D1";
 if(!rows.length){host.append(el("div","pm-empty","No stored opportunities match. Add a source, run a scan, or capture a private RFP notice."));return;}
 rows.forEach(item=>{
  let ai={};try{ai=JSON.parse(item.ai_extraction_json||"{}");}catch{}
  const state=item.verification_state||"ai_unverifiable";
  const reference=window.AshrujitIntelligence.platformReferenceId(item);
  const labels={ai_verified_open:"AI DECISION · OPEN",ai_verified_closed:"AI DECISION · CLOSED",ai_verified_rolling:"AI DECISION · ROLLING",ai_unverifiable:"AI DECISION · UNVERIFIABLE"};
  const card=el("article","pfi-opportunity-card"),head=el("div","pfi-card-head"),left=el("div","");
  left.append(el("div","pfi-muted","Discovered by Ashrujit CSR Intelligence · "+reference),el("h4","",item.title),el("div","pfi-muted",(item.funder||"Funder not stated")+" · "+item.funding_type+" · "+(item.geography||"Geography not stated")));
  head.append(left,el("span","pfi-source-state",labels[state]||labels.ai_unverifiable));card.append(head);
  const meta=el("div","pfi-meta");
  meta.append(el("span","","Window: "+(item.notice_status||"unknown")),el("span","","AI confidence: "+(ai.decision_confidence||"low")),el("span","","Deadline: "+(item.deadline||"Not stated")),el("span","","Amount: "+(item.amount_text||"Not disclosed")));
  card.append(meta);
  if(ai.decision_reason)card.append(el("p","pfi-description","AI status reasoning: "+ai.decision_reason));
  if(item.eligibility_summary)card.append(el("p","pfi-description","Published applicant criteria: "+item.eligibility_summary));
  if(Array.isArray(ai.evidence_quotes)&&ai.evidence_quotes.length)card.append(el("blockquote","pfi-evidence","Source evidence: “"+ai.evidence_quotes[0]+"”"));
  card.append(el("div","pfi-muted","Source quality: "+(ai.source_authenticity||"unknown")+" · AI check: "+(ai.checked_at||"not recorded")));
  const actions=el("div","pfi-actions"),src=link(item.source_url,"Open source page ↗"),app=link(item.application_url,"Open application / RFP ↗");
  if(src)actions.append(src);if(app&&item.application_url!==item.source_url)actions.append(app);
  const record=el("a","ai-source","Open CSR Opportunity Intelligence →");record.href="intelligence-record.html?dataset=private&id="+encodeURIComponent(reference);actions.append(record);
  card.append(actions);host.append(card);
 });
}
function renderMatches(data){
 const host=$("pfiMatchResults");host.replaceChildren();
 const rows=data.matches||[];
 if(!rows.length){host.append(el("div","pm-empty","No AI decisions are stored for this profile yet. The next source scan or new notice capture will trigger automatic reassessment."));return;}
 const summary=data.summary||{};
 const totals=el("div","pfi-meta");
 totals.append(el("span","","Eligible: "+(summary.eligible??rows.filter(x=>x.eligibility_gate==="ai_eligible").length)),
  el("span","","Ineligible: "+(summary.ineligible??rows.filter(x=>x.eligibility_gate==="ai_ineligible").length)),
  el("span","","Insufficient information: "+(summary.insufficient_information??rows.filter(x=>x.eligibility_gate==="ai_insufficient_information").length)));
 host.append(totals);
 rows.forEach(m=>{
  const gate=String(m.eligibility_gate||"ai_insufficient_information").replace(/^ai_/,"");
  const label=decisionLabel(gate),kind=gate==="eligible"?"pfi-decision-good":gate==="ineligible"?"pfi-decision-bad":"pfi-decision-unknown";
  const card=el("article","pfi-opportunity-card"),head=el("div","pfi-card-head"),left=el("div","");
  left.append(el("h4","",m.title),el("div","pfi-muted",(m.funder||"Funder not stated")+" · "+(m.geography||"Geography unknown")+" · Deadline "+(m.deadline||"not stated")));
  head.append(left,el("span",kind,label));card.append(head);
  card.append(el("p","pfi-description","AI eligibility decision: "+(m.eligibility_reason||m.explanation||"No decision reason supplied.")));
  card.append(el("div","pfi-meta", "AI confidence: "+(m.eligibility_confidence||"low")+" · Fit: "+(m.match_score||0)+"/100 · Source status: "+String(m.source_decision||"unverifiable").replaceAll("_"," ")));
  const met=arr(m.criteria_met_json);if(met.length){card.append(el("div","pfi-muted","Criteria met: "+met.join(" · ")));}
  const failed=arr(m.criteria_failed_json);if(failed.length){card.append(el("div","pfi-danger-note","Mandatory criteria failed: "+failed.join(" · ")));}
  const missing=arr(m.missing_information_json);if(missing.length){card.append(el("div","pfi-muted","Unknown / missing facts: "+missing.join(" · ")));}
  const docs=arr(m.documents_to_prepare_json);if(docs.length){card.append(el("div","pfi-muted","Documents: "+docs.join(" · ")));}
  const a=link(m.source_url,"Review the AI source record ↗");if(a)card.append(a);
  host.append(card);
 });
}
async function loadSources(){const d=await api("/api/funding/sources");sources=d.sources||[];$("pfiSourceCount").textContent=sources.length+" tracked sources";renderSources();}
async function loadProfiles(){const d=await api("/api/funding/profiles");profiles=d.profiles||[];$("pfiProfileCount").textContent=profiles.length+" saved profiles";renderProfiles();}
async function loadOpportunities(){const d=await api("/api/funding/opportunities?limit=160");opportunities=d.opportunities||[];$("pfiVaultCount").textContent=opportunities.length+" stored opportunities";renderOpportunities();}
async function loadMatches(){
 const id=$("pfiProfileSelect").value;if(!id){$("pfiMatchResults").replaceChildren(el("div","pm-empty","Create a client profile to store its AI eligibility decisions."));return;}
 const d=await api("/api/funding/matches?profile_id="+encodeURIComponent(id));renderMatches(d);
}
async function refreshAll(){
 try{status("Loading private funding intelligence…");await Promise.all([loadSources(),loadProfiles(),loadOpportunities()]);
  await loadMatches();status("Private funding vault connected","connected");
 }catch(e){status("Private vault not connected","error");message(e.message,true);}
}
async function addSource(e){
 e.preventDefault();
 const body={source_name:clean($("pfiSourceName").value),source_url:clean($("pfiSourceUrl").value),access_mode:$("pfiSourceAccess").value,region:$("pfiSourceRegion").value,source_type:"official_funder_portal",description:clean($("pfiSourceDescription").value)};
 try{const d=await api("/api/funding/sources",body,"POST");$("pfiSourceForm").reset();await loadSources();message(d.source.active?"Public source saved for automatic AI scans.":"Login/private source saved as manual-capture-only.");}
 catch(x){message(x.message,true);}
}
async function scanSources(){
 const b=$("pfiScanBtn");b.disabled=true;b.textContent="Scanning…";status("Scanning public source pages…");
 try{
  const d=await api("/api/funding/scan",{limit:8},"POST");
  const found=(d.results||[]).reduce((n,x)=>n+(x.saved_count||0),0),errors=(d.results||[]).filter(x=>x.status==="error").length;
  message("AI scan completed: "+d.scanned+" sources; "+found+" opportunity records discovered/updated; "+errors+" fetch errors. NGO profiles were automatically reassessed.");
  await Promise.all([loadSources(),loadOpportunities()]);await loadMatches();status("AI source scan completed","connected");
 }catch(e){status("Source scan failed","error");message(e.message,true);}
 finally{b.disabled=false;b.textContent="Scan public sources now";}
}
async function captureNotice(e){
 e.preventDefault();const data={source_name:clean($("pfiCaptureName").value),source_url:clean($("pfiCaptureUrl").value),source_text:clean($("pfiCaptureText").value)};
 const b=$("pfiCaptureBtn");b.disabled=true;b.textContent="AI deciding and extracting…";
 try{
  const d=await api("/api/funding/capture",data,"POST");$("pfiCaptureForm").reset();
  message("AI processed the submitted notice and reassessed saved NGO profiles automatically. "+d.saved_count+" opportunity record(s) stored.");
  await Promise.all([loadOpportunities(),loadProfiles()]);await loadMatches();
 }catch(x){message(x.message,true);}
 finally{b.disabled=false;b.textContent="Extract and classify with AI";}
}
async function saveProfile(e){
 e.preventDefault();
 const p={
  profile_name:clean($("pfiProfileName").value),org_name:clean($("pfiOrgName").value),
  project_title:clean($("pfiProjectTitle").value),project_summary:clean($("pfiProjectSummary").value),
  themes:split($("pfiThemes").value),beneficiaries:split($("pfiBeneficiaries").value),
  countries:split($("pfiCountries")?.value),states:split($("pfiStates").value),districts:split($("pfiDistricts").value),
  funding_scope:$("pfiFundingScope").value,budget_min:$("pfiBudgetMin").value,budget_max:$("pfiBudgetMax").value,currency:"INR",
  applicant_type:$("pfiApplicantType").value,fcra_status:$("pfiFcraStatus").value,fcra_expiry:$("pfiFcraExpiry").value,prior_permission_active:$("pfiPriorPermission").value,
  registration_type:clean($("pfiRegistrationType")?.value),registration_date:clean($("pfiRegistrationDate")?.value),
  csr1_status:$("pfiCsr1Status")?.value||"unknown",twelve_a_status:$("pfiTwelveAStatus")?.value||"unknown",
  eighty_g_status:$("pfiEightyGStatus")?.value||"unknown",darpan_status:$("pfiDarpanStatus")?.value||"unknown",
  audited_years:$("pfiAuditedYears")?.value||"",past_project_experience:clean($("pfiPastExperience")?.value),
  organisation_documents_summary:clean($("pfiOrgDocumentsSummary")?.value)
 };
 const b=$("pfiSaveProfileBtn");b.disabled=true;
 try{
  const d=await api("/api/funding/profiles",p,"POST");$("pfiProfileForm").reset();
  await loadProfiles();$("pfiProfileSelect").value=d.profile.id;
  await loadMatches();
  const x=d.automatic_decisions;
  message(x&&x.summary?"Profile saved. AI automatically decided "+x.summary.eligible+" eligible, "+x.summary.ineligible+" ineligible and "+x.summary.insufficient_information+" insufficient-information record(s).":"Private NGO profile saved. AI will assess when relevant RFPs are stored.");
 }catch(x){message(x.message,true);}
 finally{b.disabled=false;}
}
async function runMatch(){
 const id=$("pfiProfileSelect").value,b=$("pfiMatchBtn");if(!id){message("Create or select an NGO/client profile first.",true);return;}
 if(b){b.disabled=true;b.textContent="AI deciding eligibility…";}
 try{
  const d=await api("/api/funding/match",{profile_id:id},"POST");
  renderMatches({matches:d.matches||[],summary:d.summary||{}});
  const s=d.summary||{};
  message("AI-only assessment complete: "+(s.eligible||0)+" Eligible · "+(s.ineligible||0)+" Ineligible · "+(s.insufficient_information||0)+" Insufficient information. Decisions are saved automatically.");
 }catch(x){message(x.message,true);}
 finally{if(b){b.disabled=false;b.textContent="Run AI eligibility assessment now";}}
}
function init(){
 if(!$("privateFundingIntelligence"))return;
 $("pfiSourceForm").addEventListener("submit",addSource);
 $("pfiScanBtn").addEventListener("click",scanSources);
 $("pfiCaptureForm").addEventListener("submit",captureNotice);
 $("pfiProfileForm").addEventListener("submit",saveProfile);
 $("pfiRefreshBtn").addEventListener("click",refreshAll);
 $("pfiSearch").addEventListener("input",renderOpportunities);
 $("pfiVerificationFilter").addEventListener("change",renderOpportunities);
 $("pfiProfileSelect").addEventListener("change",()=>loadMatches().catch(e=>message(e.message,true)));
 $("pfiMatchBtn")?.addEventListener("click",runMatch);
 window.addEventListener("csr-auth-ready",refreshAll);window.addEventListener("ai-backend-connected",refreshAll);
 if(base()&&token())refreshAll();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();