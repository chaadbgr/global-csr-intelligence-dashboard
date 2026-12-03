(function(){
"use strict";
const DEFAULT_API_BASE="https://ashrujit-csr-intelligence-api.chaadbonik.workers.dev",API_KEY="ashrujit_ai_api_base",TOKEN_KEY="csr_user_session";
const $=id=>document.getElementById(id),clean=v=>String(v==null?"":v).trim();
function base(){return clean(localStorage.getItem(API_KEY)||DEFAULT_API_BASE).replace(/\/+$/,"");}
function token(){return clean(window.CSRAuth?.token?.()||sessionStorage.getItem(TOKEN_KEY));}
function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=String(txt);return n;}
function connectionStatus(text,kind){const n=$("fdConnectStatus");if(n){n.textContent=text;n.className="fd-connect-status"+(kind?" "+kind:"");}}
function connectFromDiscovery(){if(window.CSRAuth)window.CSRAuth.open();else connectionStatus("Registration service is loading. Refresh the page.","error");}
function message(text,error){const n=$("fdMessage");if(n){n.textContent=text;n.className="fd-message"+(error?" error":"");}}
function safeLink(value){try{const u=new URL(value);return u.protocol==="https:"?u.href:"";}catch{return "";}}
async function api(path,body){
 if(!base()||!token()){window.CSRAuth?.open();throw new Error("Register or log in with verified email and mobile OTP to use this feature.");}
 const response=await fetch(base()+path,{method:"POST",headers:{"Authorization":"Bearer "+token(),"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
 const data=await response.json().catch(()=>({error:"The Worker returned an invalid response."}));
 if(!response.ok)throw new Error(data.error||("HTTP "+response.status));return data;
}
async function getApi(path){
 if(!base()||!token()){window.CSRAuth?.open();throw new Error("Register or log in with verified email and mobile OTP to use this feature.");}
 const response=await fetch(base()+path,{method:"GET",headers:{"Authorization":"Bearer "+token()},cache:"no-store"});
 const data=await response.json().catch(()=>({error:"The Worker returned an invalid response."}));
 if(!response.ok)throw new Error(data.error||("HTTP "+response.status));return data;
}
async function refreshMcaCsrStatus(){
 const host=$("fdMcaSnapshot");if(!host)return;
 if(!token()){host.textContent="Connect the secure backend to view the latest observed MCA CSR data snapshot.";return;}
 try{
  await api("/api/funding/csr-filings/check",{});
  const data=await getApi("/api/funding/csr-filings/status"),latest=data.latest_snapshot;
  if(!latest){host.textContent="MCA portal monitoring is enabled; waiting for the first hourly snapshot check.";return;}
  const checked=latest.last_checked?new Date(latest.last_checked).toLocaleString("en-IN"):"not yet recorded";
  host.textContent="Latest published MCA CSR data snapshot: "+(latest.as_of_label||latest.snapshot_as_of)+" · "+latest.financial_year+". Portal checked: "+checked+". "+data.monitor_cadence+". Individual filing-level updates are not a real-time feed.";
 }catch(e){host.textContent="MCA CSR data monitor status unavailable: "+e.message;}
}
function selectedThemes(){return Array.from($("fdThemes").selectedOptions).map(x=>x.value).filter(Boolean);}
function profile(){
 return {ngo_name:clean($("fdNgoName")?.value),state:clean($("fdState").value),districts:clean($("fdDistrict").value).split(/[,;|]/).map(x=>x.trim()).filter(Boolean),
  themes:selectedThemes(),budget:clean($("fdBudget").value),project_summary:clean($("fdProject").value),
  applicant_type:clean($("fdApplicant").value),readiness:clean($("fdReadiness").value)};
}
function className(c){
 if(c==="csr_activity_publicly_reported")return "Publicly reported CSR / donation activity";
 if(c==="local_company_public_activity")return "Local company · donation / CSR evidence";
 if(c==="local_business_lead_no_csr_evidence")return "Local business prospect · CSR history not verified";
  if(c==="state_activity_company_unverified_local_base")return "Target-state CSR activity · local company base unverified";
 if(c==="historical_ngo_partnership_verified")return "Past NGO funding / partnership verified";
 if(c==="verified_csr_profile")return "Official CSR directory profile · target state listed";
 if(c==="secondary_csr_exchange_profile")return "Secondary CSR directory profile · outside target state";
 if(c==="unverified_research_lead")return "Unverified research lead";
 if(c==="national_similar_theme_csr_evidence")return "National company · similar CSR activity evidenced";
 if(c==="csr_exchange_directory_listed")return "Listed in National CSR eXchange";
 return "Corporate philanthropy prospect";
}
function renderCoverage(data){
 const c=data.coverage||{},p=data.selection_policy||{},host=$("fdCoverage");if(!host)return;host.replaceChildren();
 const facts=[
  ["Local companies with public activity",c.local_company_activity_records||data.local_company_count||0],
  ["Local business leads · CSR history unverified",c.local_business_lead_records||data.local_business_lead_count||0],
   ["Target-state CSR activity · base unverified",c.state_activity_company_records||data.state_activity_lead_count||0],
  ["Local news articles found",c.local_company_activity_articles_found||0],
  ["Articles inspected",c.local_company_activity_sources_checked||0],
  ["CSR directory profiles · target state",c.verified_official_csr_profiles||data.verified_csr_profile_count||0],
  ["Verified past NGO partnerships",c.strict_historical_partner_records||data.strict_historical_partner_count||0],
  ["Nearby-state directory profiles",c.neighbour_directory_profiles||0],
  ["National directory profiles",c.national_directory_profiles||0],
  ["National profiles researched for activity",c.national_company_profiles_checked||0],
  ["National project / activity sources found",c.national_similar_theme_sources_checked||0],
  ["Unverified research leads",c.unverified_research_leads||data.unverified_lead_count||0]
 ];
 facts.forEach(x=>{const card=node("div","fd-coverage-card");card.append(node("strong","",Number(x[1]).toLocaleString("en-IN")),node("span","",x[0]));host.append(card);});
}
function renderCandidate(c,group){
 const card=node("article","fd-result-card"),top=node("div","fd-result-top"),titleWrap=node("div","fd-result-title");
 titleWrap.append(node("h3","",c.company_name));
 titleWrap.append(node("p","fd-muted",(c.states||[]).join(", ")||"Operating footprint not fully disclosed"));
 titleWrap.append(node("div","fd-score",String(c.fit_score||0)+"/100"));
 top.append(titleWrap);card.append(top);
 const badges=node("div","fd-badges");
 badges.append(node("span","fd-badge strong",className(c.candidate_class)));
 badges.append(node("span","fd-badge neutral",(c.confidence||"medium")+" confidence"));
 badges.append(node("span","fd-badge neutral",c.geo_label||""));
 card.append(badges);
 if(c.verification_scope)card.append(node("p","fd-muted",c.verification_scope));
 if(group==="local"){
  const wrap=node("div","fd-history-proof fd-national-proof");
  wrap.append(node("strong","","Public local activity evidence"));
  if(c.activity_type)wrap.append(node("p","fd-history-partner",c.activity_type));
  if(c.project_or_beneficiary)wrap.append(node("p","fd-muted",c.project_or_beneficiary));
  if(c.amount_text)wrap.append(node("p","fd-history-partner","Reported contribution: "+c.amount_text));
  if(c.activity_quote)wrap.append(node("blockquote","fd-history-quote","“"+c.activity_quote+"”"));
  wrap.append(node("strong","","Local business-footprint evidence"));
  if(c.local_presence_quote)wrap.append(node("blockquote","fd-history-quote","“"+c.local_presence_quote+"”"));
  card.append(wrap);
 }else if(group==="stateActivity"){
  const wrap=node("div","fd-history-proof fd-national-proof");
  wrap.append(node("strong","","Target-state CSR / donation programme evidence · local business base unverified"));
  if(c.activity_type)wrap.append(node("p","fd-history-partner",c.activity_type));
  if(c.project_or_beneficiary)wrap.append(node("p","fd-muted",c.project_or_beneficiary));
  if(c.activity_quote)wrap.append(node("blockquote","fd-history-quote","“"+c.activity_quote+"”"));
  if(c.state_activity_quote)wrap.append(node("blockquote","fd-history-quote","“"+c.state_activity_quote+"”"));
  card.append(wrap);
 }else if(group==="localBusiness"){
  const wrap=node("div","fd-history-proof fd-national-proof");
  wrap.append(node("strong","","Local business-presence evidence · no CSR history verified"));
  if(c.local_presence_quote)wrap.append(node("blockquote","fd-history-quote","“"+c.local_presence_quote+"”"));
  card.append(wrap);
 }
 const history=(c.history_evidence||[])[0];
 if(group==="priority"&&history){
  const wrap=node("div","fd-history-proof");
  wrap.append(node("strong","","Past NGO funding / implementation relationship"));
  wrap.append(node("p","fd-history-partner",history.recipient_ngo_name));
  wrap.append(node("p","fd-muted",[history.relationship_type,history.target_state,history.theme,history.year,history.amount].filter(Boolean).join(" · ")));
  if(history.evidence_quote)wrap.append(node("blockquote","fd-history-quote","“"+history.evidence_quote+"”"));
  if(history.same_ngo)wrap.append(node("span","fd-badge strong","Previously partnered with this NGO"));
  card.append(wrap);
 }
 const similar=(c.similar_project_evidence||[]);
 if(group==="national"&&similar.length){
  const wrap=node("div","fd-history-proof fd-national-proof");
  wrap.append(node("strong","","Similar CSR project evidence"));
  similar.forEach(e=>{
   wrap.append(node("p","fd-history-partner",e.theme||"Related CSR theme"));
   wrap.append(node("p","fd-muted",[e.publisher,e.published_at?new Date(e.published_at).toLocaleDateString("en-IN"):"",e.evidence_level==="article_text"?"Article text checked":"Headline / snippet evidence"].filter(Boolean).join(" · ")));
   if(e.quote)wrap.append(node("blockquote","fd-history-quote","“"+e.quote+"”"));
  });
  card.append(wrap);
 }
 if(c.fit_reasons&&c.fit_reasons.length){const wrap=node("div","fd-evidence-block");wrap.append(node("strong","","Why this company is included"));const ul=node("ul","");c.fit_reasons.forEach(x=>ul.append(node("li","",x)));wrap.append(ul);card.append(wrap);}
 if(c.risks&&c.risks.length){const wrap=node("div","fd-caution");wrap.append(node("strong","","Evidence boundary"));const ul=node("ul","");c.risks.forEach(x=>ul.append(node("li","",x)));wrap.append(ul);card.append(wrap);}
 const src=node("div","fd-sources");src.append(node("strong","","Sources"));
 (c.sources||[]).forEach(x=>{const u=safeLink(x.url);if(!u)return;const link=node("a","",x.title||x.source_name||"Open source");link.href=u;link.target="_blank";link.rel="noopener noreferrer";src.append(link);});
 card.append(src);
 card.append(node("div",group==="leads"?"fd-muted":"fd-auto-saved",group==="leads"?"Research lead · not auto-saved":"Saved to the private Company Intelligence database"));
 return card;
}
async function runSearch(event){
 event.preventDefault();
 if(!base()){message("Cloudflare Worker URL is not configured. Check the AI Intelligence Layer connection settings.",true);return;}
 if(!token()){message("Register / log in with verified email and mobile OTP to run company discovery.",true);window.CSRAuth?.open();return;}
 const p=profile();if(!p.state){message("Select your NGO's primary operating state.",true);return;}
 if(!p.themes.length){message("Please select at least one NGO programme theme.",true);return;}
 if(!p.project_summary){message("Add a short description of your NGO project and intended outcomes.",true);return;}
 const button=$("fdSearchBtn"),results=$("fdResults"),localHost=$("fdLocalResults"),localBusinessHost=$("fdLocalBusinessResults"),stateActivityHost=$("fdStateActivityResults"),priorityHost=$("fdPriorityResults"),secondaryHost=$("fdSecondaryResults"),nationalHost=$("fdNationalResults"),leadHost=$("fdLeadResults");
 button.disabled=true;button.textContent="Checking company profiles…";
 results.replaceChildren(node("div","fd-loading","Searching local / regional businesses in the selected state first, then official CSR profiles and national companies."));
 $("fdSummary").textContent="Company and public CSR research in progress…";$("fdCoverage").replaceChildren();
 if(localHost)localHost.replaceChildren();if(localBusinessHost)localBusinessHost.replaceChildren();if(stateActivityHost)stateActivityHost.replaceChildren();priorityHost.replaceChildren();if(secondaryHost)secondaryHost.replaceChildren();nationalHost.replaceChildren();if(leadHost)leadHost.replaceChildren();
 message("Search started. Verified profile matching is separate from proof of past NGO partnership.");
 try{
  const data=await api("/api/funding/discover-companies",p);
  const local=data.local_company_results||[];
   const localBusinesses=data.local_business_leads||[];
  const stateActivity=data.state_activity_leads||[];
  const priority=data.verified_csr_profiles||[];
  const secondary=data.secondary_csr_profiles||[];
  const national=data.relevant_csr_companies||data.other_national_companies||[];
  const leads=data.unverified_research_leads||[];
  results.replaceChildren();renderCoverage(data);
  if($("fdLocalCount"))$("fdLocalCount").textContent=local.length+"/25";
   if($("fdStateActivityCount"))$("fdStateActivityCount").textContent=stateActivity.length+"/35";
   if($("fdLocalBusinessCount"))$("fdLocalBusinessCount").textContent=localBusinesses.length+"/35";
  if(localHost){if(!local.length)localHost.append(node("div","fd-empty","No local business passed both public donation / CSR activity and local-footprint evidence checks in this run. Local leads are not fabricated when evidence is missing."));else local.forEach(x=>localHost.append(renderCandidate(x,"local")));}
   if(localBusinessHost){if(!localBusinesses.length)localBusinessHost.append(node("div","fd-empty","No additional company passed the local business-presence evidence check without CSR history in this run."));else localBusinesses.forEach(x=>localBusinessHost.append(renderCandidate(x,"localBusiness")));}
   if(stateActivityHost){if(!stateActivity.length)stateActivityHost.append(node("div","fd-empty","No separately evidenced company CSR / donation activity in the selected state was identified in this run."));else stateActivity.forEach(x=>stateActivityHost.append(renderCandidate(x,"stateActivity")));}
  $("fdPriorityCount").textContent=priority.length+"/40";
  if($("fdSecondaryCount"))$("fdSecondaryCount").textContent=secondary.length+"/40";
  $("fdNationalCount").textContent=national.length+"/20";
  if($("fdLeadCount"))$("fdLeadCount").textContent=leads.length+"/20";
  if(data.overall_summary)results.append(node("div","fd-note",data.overall_summary));
  if(!priority.length)priorityHost.append(node("div","fd-empty","No company profile matched the official directory, selected CSR themes and relevant operating-footprint filters in this run."));
  else priority.forEach(x=>priorityHost.append(renderCandidate(x,"priority")));
  if(secondaryHost){if(!secondary.length)secondaryHost.append(node("div","fd-empty","No nearby-state or national directory-only profiles were selected for this search."));else secondary.forEach(x=>secondaryHost.append(renderCandidate(x,"secondary")));}
  if(!national.length)nationalHost.append(node("div","fd-empty","No additional national company passed the public similar-theme CSR activity check in this run."));
  else national.forEach(x=>nationalHost.append(renderCandidate(x,"national")));
  if(leadHost){if(!leads.length)leadHost.append(node("div","fd-empty","No additional directory-based research leads matched this profile."));else leads.forEach(x=>leadHost.append(renderCandidate(x,"leads")));}
  $("fdSummary").textContent=local.length+" local donation / CSR companies · "+localBusinesses.length+" local business prospects (CSR history unverified) · "+stateActivity.length+" target-state activity leads (local base unverified) · "+priority.length+" same-state CSR directory profiles · "+secondary.length+" secondary nearby / national profiles · "+national.length+" national activity-evidenced companies · "+leads.length+" other research leads · "+(data.auto_saved_count||0)+" records saved";
  refreshMcaCsrStatus();
  if(data.verified_past_ngo_partners&&data.verified_past_ngo_partners.length)results.append(node("div","fd-note",data.verified_past_ngo_partners.length+" profile(s) also have separately verified historical NGO-partnership evidence."));
  if(data.selection_policy&&data.selection_policy.neighbour_fallback_used)results.append(node("div","fd-note","Fewer than three past NGO partnerships were publicly verified in "+p.state+". Nearby-state profiles are shown in the separate secondary list and are not labelled local."));
  if(data.source_errors&&data.source_errors.length)results.append(node("div","fd-caution",data.source_errors.map(x=>x.source+": "+x.error).join(" · ")));
  if(data.local_company_search&&data.local_company_search.errors&&data.local_company_search.errors.length)results.append(node("div","fd-caution","Local company news-search issues: "+data.local_company_search.errors.join(" · ")));
  if(data.local_company_search)results.append(node("div","fd-note","Local research: "+(data.local_company_search.queries_attempted||0)+" state/district queries attempted · "+(data.local_company_search.articles_found||0)+" news results found · "+(data.local_company_search.sources_checked||0)+" article pages inspected."));
  if(data.history_verification_errors&&data.history_verification_errors.length)results.append(node("div","fd-caution","Historical NGO-partnership check could not be completed: "+data.history_verification_errors.join(" · ")));
  else if(!(data.verified_past_ngo_partners||[]).length)results.append(node("div","fd-note","Past NGO partnership matches: 0. The official directory profiles above are not proof of a previous grant or partnership."));
  if(data.note)results.append(node("p","fd-disclaimer",data.note));
  if(data.limitations&&data.limitations.length){const box=node("div","fd-method");box.append(node("strong","","How to interpret the evidence classes"));const ul=node("ul","");data.limitations.forEach(x=>ul.append(node("li","",x)));box.append(ul);results.append(box);}
  message("Completed: "+local.length+" locally based CSR / donation companies, "+localBusinesses.length+" local business prospects with CSR history unverified, "+stateActivity.length+" target-state CSR / donation activity leads (local base unverified), "+priority.length+" same-state directory profiles, "+secondary.length+" nearby / national directory profiles, "+national.length+" national activity-evidenced companies and "+leads.length+" research leads. Local and same-state results are kept separate from national profiles.");
 }catch(e){results.replaceChildren(node("div","fd-error",e.message));$("fdSummary").textContent="Search failed";message(e.message,true);}
 finally{button.disabled=false;button.textContent="Find CSR Companies for My NGO";}
}
function init(){
  if(!$("findCompaniesForNgo"))return;
  $("fdForm").addEventListener("submit",runSearch);
  $("fdConnectBtn").addEventListener("click",connectFromDiscovery);
  $("fdClearTokenBtn").addEventListener("click",()=>window.CSRAuth?.logout());
  window.addEventListener("ai-backend-connected",()=>{connectionStatus("Member session verified · secure backend connected","connected");message("Account verified. Company Discovery is ready.",false);refreshMcaCsrStatus();});
  window.addEventListener("csr-auth-state",e=>{
   const active=!!e.detail?.authenticated;
   connectionStatus(active?"Member session verified · secure backend connected":"Preview mode · verified member access required",active?"connected":"");
   if(active)refreshMcaCsrStatus();
  });
  $("fdClearBtn").addEventListener("click",()=>{$("fdForm").reset();$("fdResults").replaceChildren();$("fdCoverage").replaceChildren();$("fdSummary").textContent="No search yet";message("NGO profile fields cleared.");});
  if(!token()){message("Preview mode. Register / log in to run local and national company discovery.",false);connectionStatus("Preview mode · verified member access required");}
  else {connectionStatus("Member session found. Checking secure backend...");message("Member session found.");}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
