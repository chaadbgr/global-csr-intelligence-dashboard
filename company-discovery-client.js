(function(){
"use strict";
const API_KEY="ashrujit_ai_api_base",TOKEN_KEY="ashrujit_ai_admin_token";
const $=id=>document.getElementById(id),clean=v=>String(v==null?"":v).trim();
function base(){return clean(localStorage.getItem(API_KEY)).replace(/\/+$/,"");}
function token(){return clean(sessionStorage.getItem(TOKEN_KEY));}
function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=String(txt);return n;}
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
 return {state:clean($("fdState").value),districts:clean($("fdDistrict").value).split(/[,;|]/).map(x=>x.trim()).filter(Boolean),
  themes:selectedThemes(),budget:clean($("fdBudget").value),project_summary:clean($("fdProject").value),
  applicant_type:clean($("fdApplicant").value),readiness:clean($("fdReadiness").value)};
}
function className(c){
 if(c==="csr_activity_publicly_reported")return "Publicly reported CSR / donation activity";
 if(c==="csr_exchange_directory_listed")return "Listed in National CSR eXchange";
 return "Corporate philanthropy prospect";
}
function renderCoverage(data){
 const c=data.coverage||{},host=$("fdCoverage");if(!host)return;host.replaceChildren();
 const facts=[
  ["Company directory records",c.company_directory_records||0],
  ["CSR project records",c.project_records||0],
  ["Distinct company names",c.unique_company_names||0],
  ["News evidence records",c.news_results||0],
  ["States / regions represented",c.states_and_regions_represented||0],
  ["AI-ranked candidates saved",data.auto_saved_count||0]
 ];
 facts.forEach(x=>{const card=node("div","fd-coverage-card");card.append(node("strong","",Number(x[1]).toLocaleString("en-IN")),node("span","",x[0]));host.append(card);});
}
function renderCandidate(c){
 const card=node("article","fd-result-card"),top=node("div","fd-result-top"),titleWrap=node("div","fd-result-title");
 titleWrap.append(node("h3","",c.company_name));
 const geography=(c.states||[]).join(", ")||c.headquarters_state||"Geography not disclosed";
 titleWrap.append(node("p","fd-muted",[c.industry_sector,geography].filter(Boolean).join(" · ")));
 titleWrap.append(node("div","fd-score",String(c.fit_score||0)+"/100"));
 top.append(titleWrap);card.append(top);
 const badges=node("div","fd-badges");
 badges.append(node("span","fd-badge "+(c.candidate_class==="csr_activity_publicly_reported"?"strong":"neutral"),className(c.candidate_class)));
 badges.append(node("span","fd-badge neutral",(c.confidence||"low")+" confidence"));
 badges.append(node("span","fd-badge neutral",c.estimated_company_size||"Size not verified"));
 card.append(badges);
 if(c.fit_reasons&&c.fit_reasons.length){const wrap=node("div","fd-evidence-block");wrap.append(node("strong","","Why AI matched this company"));const ul=node("ul","");c.fit_reasons.forEach(x=>ul.append(node("li","",x)));wrap.append(ul);card.append(wrap);}
 if(c.csr_spend||c.financial_year){card.append(node("p","fd-muted","Reported CSR spend: "+(c.csr_spend||"not disclosed")+(c.financial_year?" · "+c.financial_year:"")));}
 if(c.risks&&c.risks.length){const wrap=node("div","fd-caution");wrap.append(node("strong","","Evidence gaps / caution"));const ul=node("ul","");c.risks.forEach(x=>ul.append(node("li","",x)));wrap.append(ul);card.append(wrap);}
 const src=node("div","fd-sources");src.append(node("strong","","Evidence and source records"));
 (c.sources||[]).forEach(x=>{const u=safeLink(x.url);if(!u)return;const a=node("a","",x.title||x.source_name||"Open source");a.href=u;a.target="_blank";a.rel="noopener noreferrer";src.append(a);if(x.quote)src.append(node("p","fd-source-snippet",x.quote));});
 (c.news||[]).forEach(x=>{if(!x.url)return;const a=node("a","",""+(x.title||"Public CSR news coverage")+(x.publisher?" · "+x.publisher:"")+(x.published_at?" · "+new Date(x.published_at).toLocaleDateString("en-IN"):""));a.href=safeLink(x.url)||"#";a.target="_blank";a.rel="noopener noreferrer";src.append(a);});
 card.append(src);
 card.append(node("div","fd-auto-saved","Automatically saved to the private Company Intelligence database"));
 return card;
}
async function runSearch(event){
 event.preventDefault();
 if(!base()||!token()){message("Backend not connected. Open the AI Intelligence Layer and connect the Cloudflare Worker first.",true);return;}
 const p=profile();if(!p.themes.length){message("Please select at least one NGO programme theme.",true);return;}
 if(!p.project_summary){message("Add a short description of your NGO project and intended outcomes.",true);return;}
 const button=$("fdSearchBtn"),results=$("fdResults");button.disabled=true;button.textContent="Searching all India sources…";
 results.replaceChildren(node("div","fd-loading","Searching the nationwide National CSR eXchange directory and project records, checking public CSR / donation news, then AI-ranking your NGO fit. All states are searched in one request."));
 $("fdSummary").textContent="Pan-India search in progress…";$("fdCoverage").replaceChildren();message("Nationwide discovery started. You do not need to enter company names or URLs.");
 try{
  const data=await api("/api/funding/discover-companies",p),companies=data.companies||[];results.replaceChildren();
  renderCoverage(data);
  if(data.overall_summary)results.append(node("div","fd-note",data.overall_summary));
  if(!companies.length)results.append(node("div","fd-empty","No company passed the evidence and relevance checks in this run. The directory/search coverage metrics above show what was available."));
  companies.forEach(c=>results.append(renderCandidate(c)));
  $("fdSummary").textContent=companies.length+" AI-ranked national prospects · "+(data.auto_saved_count||0)+" automatically saved";
  if(data.source_errors&&data.source_errors.length){const box=node("div","fd-caution",data.source_errors.map(x=>x.source+": "+x.error).join(" · "));results.append(box);}
  if(data.limitations&&data.limitations.length){const box=node("div","fd-method");box.append(node("strong","","Data coverage and limitations"));const ul=node("ul","");data.limitations.forEach(x=>ul.append(node("li","",x)));box.append(ul);results.append(box);}
  message("Completed: "+companies.length+" companies ranked; "+(data.auto_saved_count||0)+" automatically saved. No manual company entry or save action is required.");
 }catch(e){results.replaceChildren(node("div","fd-error",e.message));$("fdSummary").textContent="Search failed";message(e.message,true);}
 finally{button.disabled=false;button.textContent="Find Companies Across India";}
}
function init(){
 if(!$("findCompaniesForNgo"))return;
 $("fdForm").addEventListener("submit",runSearch);
 $("fdClearBtn").addEventListener("click",()=>{$("fdForm").reset();$("fdResults").replaceChildren();$("fdCoverage").replaceChildren();$("fdSummary").textContent="No search yet";message("NGO profile fields cleared.");});
 if(!base()||!token())message("Connect the AI backend in the AI Intelligence Layer to start automated nationwide discovery.",true);
 else message("Backend session detected. Complete the NGO project profile and run one nationwide search.");
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
