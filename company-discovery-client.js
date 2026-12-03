(function(){
"use strict";
const DEFAULT_API_BASE="https://ashrujit-csr-intelligence-api.chaadbonik.workers.dev",API_KEY="ashrujit_ai_api_base",TOKEN_KEY="ashrujit_ai_admin_token";
const $=id=>document.getElementById(id),clean=v=>String(v==null?"":v).trim();
function base(){return clean(localStorage.getItem(API_KEY)||DEFAULT_API_BASE).replace(/\/+$/,"");}
function token(){return clean(sessionStorage.getItem(TOKEN_KEY));}
function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=String(txt);return n;}
function connectionStatus(text,kind){const n=$("fdConnectStatus");if(n){n.textContent=text;n.className="fd-connect-status"+(kind?" "+kind:"");}}
function connectFromDiscovery(){
 const input=$("fdAdminToken"),target=$("aiAdminToken"),button=$("aiConnectBtn");
 if(!input||!target||!button){connectionStatus("The secure connection controls could not be found on this page.","error");return;}
 if(!clean(input.value)){connectionStatus("Enter your private Worker admin credential above.","error");return;}
 target.value=input.value;input.value="";
 connectionStatus("Passing the credential to the secure AI connection checker…");
 const statusNode=$("aiConnectionStatus");if(statusNode){const observer=new MutationObserver(()=>{if(statusNode.classList.contains("connected")){connectionStatus("Connected successfully · private admin session verified.","connected");message("Backend connection verified. Company Discovery search is ready.",false);observer.disconnect();}else if(statusNode.classList.contains("error")){connectionStatus("Connection failed: "+statusNode.textContent,"error");observer.disconnect();}});observer.observe(statusNode,{attributes:true,childList:true,characterData:true,subtree:true});}button.click();
}
function message(text,error){const n=$("fdMessage");if(n){n.textContent=text;n.className="fd-message"+(error?" error":"");}}
function safeLink(value){try{const u=new URL(value);return u.protocol==="https:"?u.href:"";}catch{return "";}}
async function api(path,body){
 if(!base()||!token())throw new Error("Connect the AI backend first in the AI Intelligence Layer.");
 const response=await fetch(base()+path,{method:"POST",headers:{"Authorization":"Bearer "+token(),"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
 const data=await response.json().catch(()=>({error:"The Worker returned an invalid response."}));
 if(!response.ok)throw new Error(data.error||("HTTP "+response.status));return data;
}
function selectedThemes(){return Array.from($("fdThemes").selectedOptions).map(x=>x.value).filter(Boolean);}
function profile(){
 return {ngo_name:clean($("fdNgoName")?.value),state:clean($("fdState").value),districts:clean($("fdDistrict").value).split(/[,;|]/).map(x=>x.trim()).filter(Boolean),
  themes:selectedThemes(),budget:clean($("fdBudget").value),project_summary:clean($("fdProject").value),
  applicant_type:clean($("fdApplicant").value),readiness:clean($("fdReadiness").value)};
}
function className(c){
 if(c==="csr_activity_publicly_reported")return "Publicly reported CSR / donation activity";
 if(c==="historical_ngo_partnership_verified")return "Past NGO funding / partnership verified";
 if(c==="national_similar_theme_csr_evidence")return "National company · similar CSR activity evidenced";
 if(c==="csr_exchange_directory_listed")return "Listed in National CSR eXchange";
 return "Corporate philanthropy prospect";
}
function renderCoverage(data){
 const c=data.coverage||{},p=data.selection_policy||{},host=$("fdCoverage");if(!host)return;host.replaceChildren();
 const facts=[
  ["Priority matches",data.priority_count||0],
  ["Other national prospects",data.other_national_count||0],
  ["Local companies checked",p.local_company_candidates_screened||0],
  ["Local partnerships verified",p.same_state_verified_partnerships||0],
  ["National profiles checked",c.national_company_profiles_checked||0],
  ["National CSR sources checked",c.national_similar_theme_sources_checked||0]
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
 card.append(node("div","fd-auto-saved","Saved to the private Company Intelligence database"));
 return card;
}
async function runSearch(event){
 event.preventDefault();
 if(!base()){message("Cloudflare Worker URL is not configured. Check the AI Intelligence Layer connection settings.",true);return;}
 if(!token()){message("Connect the private backend in the panel directly above this form, then click Search again.",true);connectionStatus("Private session missing. Enter your private Worker credential above and click Connect backend.","error");return;}
 const p=profile();if(!p.state){message("Select your NGO's primary operating state.",true);return;}
 if(!p.themes.length){message("Please select at least one NGO programme theme.",true);return;}
 if(!p.project_summary){message("Add a short description of your NGO project and intended outcomes.",true);return;}
 const button=$("fdSearchBtn"),results=$("fdResults"),priorityHost=$("fdPriorityResults"),nationalHost=$("fdNationalResults");
 button.disabled=true;button.textContent="Checking both company lists…";
 results.replaceChildren(node("div","fd-loading","Building two separate lists: (1) up to 20 companies with verified past NGO funding / implementation in your state, including nearby-state companies only when local matches are too few; (2) up to 20 national / multi-state companies with evidence of similar CSR themes."));
 $("fdSummary").textContent="Local history and national thematic checks in progress…";$("fdCoverage").replaceChildren();
 priorityHost.replaceChildren();nationalHost.replaceChildren();
 message("Search started. Local historical NGO relationships and national similar-project evidence are checked separately.");
 try{
  const data=await api("/api/funding/discover-companies",p);
  const priority=data.priority_companies||[],national=data.other_national_companies||[];
  results.replaceChildren();renderCoverage(data);
  $("fdPriorityCount").textContent=priority.length+"/20";
  $("fdNationalCount").textContent=national.length+"/20";
  if(data.overall_summary)results.append(node("div","fd-note",data.overall_summary));
  if(!priority.length)priorityHost.append(node("div","fd-empty","No local / nearby company passed the strict historical NGO funding or implementation evidence threshold. This does not mean no such partnership exists; public evidence may be unavailable."));
  else priority.forEach(c=>priorityHost.append(renderCandidate(c,"priority")));
  if(!national.length)nationalHost.append(node("div","fd-empty","No national / multi-state company passed the similar-theme public CSR evidence check in this run."));
  else national.forEach(c=>nationalHost.append(renderCandidate(c,"national")));
  $("fdSummary").textContent=priority.length+" priority + "+national.length+" other national prospects · "+(data.auto_saved_count||0)+" saved";
  if(data.selection_policy&&data.selection_policy.neighbour_fallback_used){
   results.append(node("div","fd-note","Nearby-state fallback was used because fewer than three verified local companies qualified."));
  }
  if(data.source_errors&&data.source_errors.length){results.append(node("div","fd-caution",data.source_errors.map(x=>x.source+": "+x.error).join(" · ")));}
  if(data.history_verification_errors&&data.history_verification_errors.length){results.append(node("div","fd-caution","Priority relationship verification warning: "+data.history_verification_errors.join(" · ")));}
  if(data.note)results.append(node("p","fd-disclaimer",data.note));
  if(data.limitations&&data.limitations.length){const box=node("div","fd-method");box.append(node("strong","","How to interpret the two lists"));const ul=node("ul","");data.limitations.forEach(x=>ul.append(node("li","",x)));box.append(ul);results.append(box);}
  message("Completed: "+priority.length+" priority companies and "+national.length+" other national prospects. Both lists are evidence-labelled and saved automatically.");
 }catch(e){results.replaceChildren(node("div","fd-error",e.message));$("fdSummary").textContent="Search failed";message(e.message,true);}
 finally{button.disabled=false;button.textContent="Find CSR Companies for My NGO";}
}
function init(){
 if(!$("findCompaniesForNgo"))return;
 $("fdForm").addEventListener("submit",runSearch);
 $("fdConnectBtn").addEventListener("click",connectFromDiscovery);
 $("fdAdminToken").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();connectFromDiscovery();}});
 $("fdClearTokenBtn").addEventListener("click",()=>{$("aiClearTokenBtn").click();$("fdAdminToken").value="";connectionStatus("Private session cleared.");message("Backend session cleared.",false);});
 window.addEventListener("ai-backend-connected",()=>{connectionStatus("Connected successfully · private admin session verified.","connected");message("Backend connection verified. Company Discovery search is ready.",false);});
 $("fdClearBtn").addEventListener("click",()=>{$("fdForm").reset();$("fdResults").replaceChildren();$("fdCoverage").replaceChildren();$("fdSummary").textContent="No search yet";message("NGO profile fields cleared.");});
 if(!token()){message("Connect the private backend in the panel above to enable company discovery.",true);connectionStatus("Private session not connected in this tab.","error");}
 else {connectionStatus("Private session found in this tab. Confirm the connection status in AI Intelligence Layer.");message("Private session found. Backend connection is available to this search.");}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
