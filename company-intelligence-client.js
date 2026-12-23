(function(){
"use strict";
const $=id=>document.getElementById(id),API_KEY="ashrujit_ai_api_base",TOKEN_KEY="csr_user_session";
let companies=[],selected=null,debounce=null;
const clean=v=>String(v==null?"":v).trim();
function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=String(txt);return n;}
function base(){return clean(localStorage.getItem(API_KEY)).replace(/\/+$/,"");}
function token(){return clean(window.CSRAuth?.token?.()||sessionStorage.getItem(TOKEN_KEY));}
async function api(path,body,method){
 if(!base()||!token())throw new Error("Connect the AI backend first. The private Admin Token must be available in this browser session.");
 const init={method:method||(body===undefined?"GET":"POST"),headers:{Authorization:"Bearer "+token(),"Content-Type":"application/json"},cache:"no-store"};
 if(body!==undefined)init.body=JSON.stringify(body);
 const res=await fetch(base()+path,init),data=await res.json().catch(()=>({error:"Invalid API response"}));
 if(!res.ok)throw new Error(data.error||("HTTP "+res.status));return data;
}
function status(s,error){const n=$("ciiStatus");if(n){n.textContent=s;n.className="ai-state"+(error?" error":" connected");}}
function message(s,error){const n=$("ciiMessage");if(n){n.textContent=s;n.className=error?"ai-error":"pfi-message";}}
function safeHref(href,label){
 if(!href)return null;
 try{const u=new URL(href);if(u.protocol!=="https:")return null;const a=el("a","ai-source",label||"Open source ↗");a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";return a;}catch{return null;}
}
function parsed(v){try{return typeof v==="string"?JSON.parse(v||"[]"):(v||[]);}catch{return [];}}
function fmtMoney(value){const n=Number(value);if(!Number.isFinite(n)||!n)return "Not disclosed";return "₹"+n.toLocaleString("en-IN",{maximumFractionDigits:0});}
function addList(host,title,items){
 if(!items||!items.length)return;
 const wrap=el("div","cii-insight-block");wrap.append(el("div","cii-list-title",title));
 const ul=el("ul","cii-list");items.forEach(x=>ul.append(el("li","",typeof x==="string"?x:(x.summary||x.name||JSON.stringify(x)))));
 wrap.append(ul);host.append(wrap);
}
function companyCard(c){
 const card=el("article","cii-company-card"),head=el("div","cii-company-head"),title=el("div","");
 title.append(el("h4","",c.company_name));
 title.append(el("div","cii-meta",(c.industry_sector||"Industry not classified")+" · "+(c.headquarters_city||"Location unknown")+", "+(c.headquarters_state||"India")));
 const tags=el("div","cii-tags");
 tags.append(el("span","cii-tag",String(c.company_size_bucket||"unknown").toUpperCase()+" SIZE"));
 tags.append(el("span","cii-tag",String(c.section135_status||"unknown").replaceAll("_"," ").toUpperCase()));
 head.append(title,tags);card.append(head);
 const metrics=el("div","cii-metrics");
 metrics.append(el("div","cii-metric",fmtMoney(c.csr_spend_inr)+" historic CSR spend"));
 metrics.append(el("div","cii-metric",fmtMoney(c.csr_budget_inr)+" CSR budget / plan"));
 metrics.append(el("div","cii-metric",String(c.signal_count||0)+" evidence signals"));
 metrics.append(el("div","cii-metric",c.financial_year||c.csr_spend_year||"Financial year unknown"));
 card.append(metrics);
 addList(card,"Published CSR priorities",parsed(c.public_priorities_json));
 addList(card,"Historical NGO / implementing partners",parsed(c.existing_partners_json));
 const decision=parsed(c.public_decision_makers_json);
 if(decision.length){
  const d=el("div","cii-insight-block");d.append(el("div","cii-list-title","Publicly disclosed decision-makers"));
  decision.forEach(x=>d.append(el("div","cii-person",typeof x==="string"?x:(x.name||x.person||"Publicly named role")+(x.designation?" — "+x.designation:""))));
  card.append(d);
 }
 const actions=el("div","cii-actions");
 const scan=el("button","pm-primary","Run company intelligence scan");scan.type="button";scan.addEventListener("click",()=>scanCompany(c.id,scan));
 const detail=el("button","pm-secondary","View evidence & decision patterns");detail.type="button";detail.addEventListener("click",()=>showDetails(c.id));
 actions.append(scan,detail);const website=safeHref(c.website,"Company website ↗");if(website)actions.append(website);
 card.append(actions);return card;
}
async function loadCompanies(){
 const q=clean($("ciiSearch").value),state=clean($("ciiState").value),size=clean($("ciiSize").value);
 const params=new URLSearchParams();if(q)params.set("q",q);if(state)params.set("state",state);if(size)params.set("size",size);
 const data=await api("/api/funding/companies?"+params.toString());companies=data.companies||[];
 $("ciiCount").textContent=companies.length+" company records · private D1";
 const host=$("ciiCompanyList");host.replaceChildren();
 if(!companies.length){host.append(el("div","pm-empty","No company records found. Add a company and its official website or CSR source."));return;}
 companies.forEach(c=>host.append(companyCard(c)));
}
function renderSignals(host,signals){
 if(!signals||!signals.length){host.append(el("div","pm-empty","No attributable public evidence signals stored yet. Run a company source scan."));return;}
 signals.forEach(s=>{
  const card=el("div","cii-signal"),head=el("div","cii-signal-head");
  head.append(el("b","",window.AshrujitIntelligence.publicText(String(s.signal_type||"public signal").replaceAll("_"," "))));
  head.append(el("span","cii-tag",String(s.confidence||"low").toUpperCase()+" CONFIDENCE"));card.append(head);
  if(s.signal_title)card.append(el("div","cii-signal-title",window.AshrujitIntelligence.publicText(s.signal_title)));
  if(s.signal_text)card.append(el("p","cii-description",window.AshrujitIntelligence.publicText(s.signal_text)));
  if(s.verbatim_quote)card.append(el("blockquote","cii-evidence","“"+window.AshrujitIntelligence.publicText(s.verbatim_quote)+"”"));
  const meta=window.AshrujitIntelligence.publicText([s.public_person,s.public_designation,s.signal_date,s.geography,s.theme,s.partner_name].filter(Boolean).join(" · "));
  if(meta)card.append(el("div","cii-meta",meta));
  const a=!window.AshrujitIntelligence.isDiscoveryAggregator(s.source_url||s.source_name)?safeHref(s.source_url,"View corporate evidence reference ↗"):null;if(a)card.append(a);host.append(card);
 });
}
async function showDetails(id){
 const host=$("ciiDetailPanel");host.replaceChildren(el("div","pfi-muted","Loading public evidence and company decision patterns…"));
 try{
  const data=await api("/api/funding/companies/"+encodeURIComponent(id));selected=data.company;host.replaceChildren();
  const top=el("div","cii-detail-head");top.append(el("h4","",data.company.company_name));
  host.append(top,el("p","cii-description","Source scan: "+(data.company.last_scan_status||"not scanned")+" · Last scanned: "+(data.company.last_scan_at||"not yet scanned")));
  const intel=data.insights||{};
  addList(host,"Explicitly stated CSR priorities",parsed(intel.stated_priorities_json));
  addList(host,"Demonstrated priorities from historic projects / spend",parsed(intel.demonstrated_priorities_json));
  addList(host,"Public decision factors observed in disclosures",parsed(intel.decision_factors_json));
  addList(host,"Local geography patterns",parsed(intel.geography_pattern_json));
  addList(host,"Partner selection / implementation model",parsed(intel.partnership_model_json));
  addList(host,"Typical project scope",parsed(intel.typical_project_scopes_json));
  addList(host,"Potential next focus — AI hypothesis only",parsed(intel.likely_next_focus_json));
  if(intel.inference_explanation)host.append(el("p","cii-description","Inference basis: "+intel.inference_explanation));
  if(data.company.company_size_evidence)host.append(el("p","cii-description","Company-size evidence: "+data.company.company_size_evidence));
  if(intel.confidence)host.append(el("div","cii-meta","Decision-pattern confidence: "+intel.confidence+" · Model: "+intel.model_id));
  host.append(el("h5","cii-section-title","Attributable public evidence signals"));renderSignals(host,data.signals||[]);
  if(data.sources&&data.sources.length){
   host.append(el("h5","cii-section-title","Tracked company sources"));const wrap=el("div","cii-source-list");
   data.sources.forEach(s=>{const row=el("div","cii-source-line"),publisher=window.AshrujitIntelligence.publicText(s.source_name||"Corporate disclosure");const a=!window.AshrujitIntelligence.isDiscoveryAggregator(s.source_url||s.source_name)?safeHref(s.source_url,publisher):null;if(a)row.append(a);else row.append(el("span","cii-meta","External discovery reference retained for administrator review"));row.append(el("span","cii-meta",s.last_status||"not checked"));wrap.append(row);});host.append(wrap);
  }
  if(data.opportunities&&data.opportunities.length){
   host.append(el("h5","cii-section-title","Linked funding opportunities"));data.opportunities.forEach(o=>{const row=el("div","cii-source-line");row.append(el("span","cii-meta",window.AshrujitIntelligence.publicText(o.title)+" · "+o.notice_status));const ref=window.AshrujitIntelligence.platformReferenceId(o),a=el("a","cii-source-line","Open CSR Opportunity Intelligence →");a.href="intelligence-record.html?dataset=private&id="+encodeURIComponent(ref);row.append(el("span","cii-meta","Discovered by Ashrujit CSR Intelligence · "+ref),a);host.append(row);});
  }
  message("Company evidence loaded. Historical projects and inferred priorities are not open RFPs or proof of future decisions.");
 }catch(e){host.replaceChildren();message(e.message,true);}
}
async function scanCompany(id,button){
 const old=button?button.textContent:"Run company intelligence scan";if(button){button.disabled=true;button.textContent="Scanning company sources…";}
 status("Scanning official company and annual-report sources…");
 try{
  const data=await api("/api/funding/companies/"+encodeURIComponent(id)+"/scan",{},"POST");
  const errors=(data.results||[]).filter(x=>x.error),signals=(data.results||[]).reduce((n,x)=>n+(x.signals_saved||0),0);
  message("Company scan complete: "+data.scanned+" source(s), "+signals+" new attributable public evidence signals, "+errors.length+" source errors. Public decision patterns saved privately.");
  await loadCompanies();await showDetails(id);status("Company intelligence scan completed");
 }catch(e){status("Company scan failed",true);message(e.message,true);}
 finally{if(button){button.disabled=false;button.textContent=old;}}
}
async function addCompany(event){
 event.preventDefault();const b=$("ciiAddBtn");b.disabled=true;
 const body={company_name:clean($("ciiNewName").value),website:clean($("ciiNewWebsite").value),
  source_url:clean($("ciiNewSource").value),headquarters_city:clean($("ciiNewCity").value),
  headquarters_state:clean($("ciiNewState").value),industry_sector:clean($("ciiNewSector").value)};
 try{
  const data=await api("/api/funding/companies",body,"POST");$("ciiAddForm").reset();await loadCompanies();
  message("Company and official source saved in the private database. Run the company intelligence scan to extract public evidence.");
  if(data.company_id)await showDetails(data.company_id);
 }catch(e){message(e.message,true);}finally{b.disabled=false;}
}
function init(){
 if(!$("indiaCompanyIntelligence"))return;
 $("ciiAddForm").addEventListener("submit",addCompany);
 $("ciiRefresh").addEventListener("click",async()=>{try{await loadCompanies();status("Company database refreshed");}catch(e){status("Unable to refresh company database",true);message(e.message,true);}});
 $("ciiSearch").addEventListener("input",()=>{clearTimeout(debounce);debounce=setTimeout(()=>loadCompanies().catch(e=>message(e.message,true)),250);});
 $("ciiState").addEventListener("change",()=>loadCompanies().catch(e=>message(e.message,true)));
 $("ciiSize").addEventListener("change",()=>loadCompanies().catch(e=>message(e.message,true)));
 window.addEventListener("csr-auth-ready",()=>loadCompanies().catch(e=>message(e.message,true)));window.addEventListener("ai-backend-connected",()=>loadCompanies().then(()=>status("Company intelligence connected")).catch(e=>message(e.message,true)));
 if(base()&&token())loadCompanies().then(()=>status("Private company intelligence connected")).catch(e=>{status("Backend connection required",true);message(e.message,true);});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();