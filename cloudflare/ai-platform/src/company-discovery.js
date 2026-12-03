import { useGpt, safeUrl, consumeFundingQuota } from "./funding-intelligence.js";

const clean=(v,n=1000)=>String(v==null?"":v).trim().slice(0,n);
const arr=(v,n=12)=>Array.isArray(v)?v.map(x=>clean(x,200)).filter(Boolean).slice(0,n):[];
const now=()=>new Date().toISOString();
const PORTAL="https://csrxchange.gov.in/";
const PORTAL_SEARCH=PORTAL+"Login/search_data_home";
const NEWS="https://news.google.com/rss/search?q=";
const CSR_TERMS=/\bcsr\b|corporate social responsibility|section\s*135|donat(?:e|ion|ions)|philanthrop|foundation|ngo|non.?profit|community development|social impact|implementing partner|annual report|sustainability report/i;
const STOP=new Set(["limited","private","company","companies","corporation","corporate","industries","industry","india","group","the","and","for","with","ltd","pvt","inc","plc","foundation","trust","of","in"]);

function tokens(v){
 return String(v||"").toLowerCase().replace(/[^a-z0-9]+/g," ").split(/\s+/).filter(x=>x.length>2&&!STOP.has(x));
}
function norm(v){return tokens(v).join(" ");}
function overlap(name,text){
 const a=tokens(name),b=new Set(tokens(text));
 if(!a.length)return 0;
 return a.filter(x=>b.has(x)).length/a.length;
}
function listTokens(v){return String(v||"").split(/[,;|]/).map(x=>x.trim()).filter(Boolean);}
function decodeXml(v){
 return String(v||"").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1")
  .replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'")
  .replace(/&lt;/gi,"<").replace(/&gt;/gi,">")
  .replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16)))
  .replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(parseInt(d,10))).trim();
}
function xmlField(item,name){
 const re=new RegExp("<"+name+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+name+">","i");
 const m=String(item||"").match(re);return m?decodeXml(m[1]):"";
}
function discoverPubDate(v){
 const t=Date.parse(decodeXml(v));return Number.isFinite(t)?new Date(t).toISOString():"";
}
function host(v){try{return new URL(v).hostname.toLowerCase().replace(/^www\./,"");}catch{return "";}}
function sourceGrade(url){
 const h=host(url);
 if(h==="csrxchange.gov.in"||h.endsWith(".gov.in")||h.endsWith(".nic.in")||h==="mca.gov.in"||h==="nseindia.com"||h.endsWith(".nseindia.com")||h==="bseindia.com"||h.endsWith(".bseindia.com"))return "official_primary";
 return "secondary";
}
function themeKeywords(theme){
 const t=String(theme||"").toLowerCase();
 if(/educat|school|literacy|learning/.test(t))return ["education","school","literacy","scholarship","digital education","vocational skills"];
 if(/health|medical|nutrition|hospital/.test(t))return ["health","health care","healthcare","medical","hospital","nutrition","malnutrition","sanitation"];
 if(/women|gender/.test(t))return ["women empowerment","gender equality","self help","women"];
 if(/livelihood|skill|employment/.test(t))return ["livelihood","livelihood enhancement","vocational skills","skill development","employment","entrepreneurship"];
 if(/environment|climate|forest|water/.test(t))return ["environment","environmental sustainability","climate","forest","water","sanitation","conservation"];
 if(/rural|agriculture|farmer/.test(t))return ["rural development","agriculture","farmers","livelihood","agro forestry"];
 if(/tribal|indigenous/.test(t))return ["tribal","rural development","livelihood","education","health"];
 if(/disabil/.test(t))return ["differently abled","disability","inclusive education","health"];
 if(/child/.test(t))return ["child","education","nutrition","health"];
 return tokens(theme);
}
function normaliseProfile(b){
 const state=clean(b.state,100),districts=arr(b.districts||listTokens(b.district),12);
 const themes=arr(b.themes,10);
 if(!themes.length)throw new Error("Select at least one NGO programme theme.");
 return {
  ngo_name:clean(b.ngo_name,180),state,districts,themes,
  budget:clean(b.budget,80),project_type:clean(b.project_type,200),
  project_summary:clean(b.project_summary,1600),legal_form:clean(b.legal_form||b.applicant_type,80),
  csr1:clean(b.csr1,30),twelve_a:clean(b.twelve_a,30),eighty_g:clean(b.eighty_g,30),
  fcra:clean(b.fcra,40),years_active:clean(b.years_active,30),applicant_type:clean(b.applicant_type,80)
 };
}
async function fetchPortalDirectory(type){
 const form=new URLSearchParams({
  state_selected:"",district_selected:"",dev_selected:"",sub_dev_selected:"",
  data_type:type,ci_csrf_token:""
 });
 const response=await fetch(PORTAL_SEARCH,{
  method:"POST",headers:{
   "Accept":"application/json, text/javascript, */*; q=0.01",
   "Content-Type":"application/x-www-form-urlencoded; charset=UTF-8",
   "Origin":"https://csrxchange.gov.in","Referer":PORTAL,
   "X-Requested-With":"XMLHttpRequest",
   "User-Agent":"Mozilla/5.0 (compatible; AshrujitCSRIntelligence/1.0; +https://ashrujitadvisory.services)"
  },body:form.toString(),signal:AbortSignal.timeout(30000)
 });
 if(!response.ok)throw new Error("National CSR eXchange "+type+" search returned HTTP "+response.status+".");
 const raw=await response.text();
 if(raw.length>12000000)throw new Error("National CSR eXchange response exceeded the 12 MB safety limit.");
 let data;try{data=JSON.parse(raw);}catch{throw new Error("National CSR eXchange returned a non-JSON / access-restricted response.");}
 if(!Array.isArray(data))throw new Error("National CSR eXchange returned an unexpected "+type+" format.");
 return data;
}
function normalisePortalCompany(row){
 return {
  portal_id:clean(row.id,40),company_name:clean(row.name,240),
  themes:clean(row.dev,900),sub_themes:clean(row.sub_dev,1500),
  states:clean(row.state,1200),districts:clean(row.district,1800)
 };
}
function portalRelevance(c,p){
 const themeTerms=p.themes.flatMap(themeKeywords);
 const text=(c.themes+" "+c.sub_themes).toLowerCase();
 const matchedThemes=p.themes.filter(t=>themeKeywords(t).some(k=>text.includes(k.toLowerCase())));
 const stateList=listTokens(c.states).map(x=>x.toLowerCase());
 const ngoState=p.state.toLowerCase();
 const geo=ngoState?(stateList.includes(ngoState)?1:stateList.includes("all")?0.72:stateList.length?0.12:0.3):0.45;
 const districts=p.districts.map(x=>x.toLowerCase());
 const districtList=listTokens(c.districts).map(x=>x.toLowerCase());
 const districtMatch=districts.length&&districtList.length?districts.some(x=>districtList.some(y=>y.includes(x)||x.includes(y))):false;
 const themeRatio=matchedThemes.length/Math.max(1,p.themes.length);
 const keywordHits=themeTerms.filter(k=>text.includes(k.toLowerCase())).length;
 const themeScore=Math.min(1,themeRatio*0.75+Math.min(1,keywordHits/Math.max(1,p.themes.length*2))*0.25);
 const geoScore=Math.min(1,geo+(districtMatch?0.18:0));
 return {matched_themes:matchedThemes,geo_score:geoScore,theme_score:themeScore,
  score:Math.round(themeScore*65+geoScore*35),state_list:stateList,district_match:!!districtMatch};
}
function aggregateProjectLandscape(projects){
 const states={},themes={},status={};
 for(const r of projects){
  const st=listTokens(r.state),dev=clean(r.dev,500),sub=clean(r.sub_dev,800),stateNames=st.length?st:["Not disclosed"];
  stateNames.forEach(s=>{states[s]=(states[s]||0)+1;});
  listTokens(dev+";"+sub).forEach(t=>{const k=t.trim();if(k)themes[k]=(themes[k]||0)+1;});
  const s=clean(r.status,40)||"Unspecified";status[s]=(status[s]||0)+1;
 }
 const top=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,35).map(([name,count])=>({name,count}));
 return {top_states:top(states),top_themes:top(themes),project_status:status,total_project_records:projects.length};
}
async function googleNewsSearch(query){
 const endpoint=NEWS+encodeURIComponent(query)+"&hl=en-IN&gl=IN&ceid=IN:en";
 const response=await fetch(endpoint,{headers:{"Accept":"application/rss+xml,application/xml,text/xml","User-Agent":"Mozilla/5.0 (compatible; AshrujitCSRIntelligence/1.0; +https://ashrujitadvisory.services)"},signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw new Error("Google News search returned HTTP "+response.status+".");
 const xml=await response.text();if(xml.length>900000)throw new Error("Google News response exceeded the safety limit.");
 const out=[],re=/<item\b[^>]*>([\s\S]*?)<\/item>/gi;let m;
 while((m=re.exec(xml))&&out.length<18){
  const block=m[1],title=xmlField(block,"title"),url=safeUrl(xmlField(block,"link"));
  const desc=xmlField(block,"description"),sourceBlock=String(block.match(/<source\b[^>]*>[\s\S]*?<\/source>/i)?.[0]||"");
  const sourceName=decodeXml(sourceBlock.replace(/<[^>]*>/g," "));
  const sourceUrlMatch=sourceBlock.match(/\burl\s*=\s*["']([^"']+)["']/i);
  const sourceUrl=sourceUrlMatch?safeUrl(decodeXml(sourceUrlMatch[1])):"";
  const snippet=decodeXml(desc).replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
  if(!title||!url||!CSR_TERMS.test(title+" "+snippet))continue;
  out.push({title:clean(title,300),url,source_name:clean(sourceName,140),
   source_url:sourceUrl,snippet:clean(snippet,900),published_at:discoverPubDate(xmlField(block,"pubDate"))});
 }
 return out;
}
function companyNewsMatch(company,news){
 return news.filter(n=>overlap(company.company_name,n.title+" "+n.snippet)>=0.65)
  .filter(n=>CSR_TERMS.test(n.title+" "+n.snippet)).slice(0,4);
}
async function autoSaveCandidate(env,c,profile){
 const name=clean(c.company_name,240),state=clean(c.headquarters_state,100);
 if(!name)return false;
 const existing=await env.DB.prepare("SELECT id FROM companies WHERE lower(company_name)=lower(?) AND (lower(headquarters_state)=lower(?) OR headquarters_state='' OR ?='') LIMIT 1").bind(name,state,state).first();
 const id=existing?.id||crypto.randomUUID(),timestamp=now();
 const sourceUrls=(c.sources||[]).map(x=>x.url).filter(Boolean);
 const sourceRefs=sourceUrls.concat(c.portal_id?[PORTAL]:[]);
 const pattern={discovery_class:c.candidate_class,fit_score:c.fit_score,confidence:c.confidence,
  discovered_at:timestamp,portal_id:c.portal_id||"",ngo_fit_reasons:c.fit_reasons||[],
  limitations:c.limitations||"Historical CSR activity is not proof of current available funding."};
 if(!existing){
  await env.DB.prepare("INSERT INTO companies(id,company_name,website,headquarters_city,headquarters_state,industry_sector,company_size_bucket,public_priorities_json,geographic_focus_json,source_refs_json,decision_pattern_json,last_scan_status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(id,name,safeUrl(c.website||""),clean(c.headquarters_city,100),state,clean(c.industry_sector,160),"unknown",
    JSON.stringify(c.fit_reasons||[]),JSON.stringify(c.states||[]),JSON.stringify(sourceRefs),
    JSON.stringify(pattern),"discovery_saved",timestamp,timestamp).run();
 }else{
  await env.DB.prepare("UPDATE companies SET source_refs_json=?,decision_pattern_json=?,updated_at=? WHERE id=?")
   .bind(JSON.stringify(Array.from(new Set(sourceRefs))),JSON.stringify(pattern),timestamp,id).run();
 }
 let sourceCount=0;
 for(const src of (c.sources||[]).slice(0,2)){
  const url=safeUrl(src.url);if(!url||url===PORTAL)continue;
  const old=await env.DB.prepare("SELECT id,company_id FROM funding_sources WHERE source_url=?").bind(url).first();
  if(old){if(!old.company_id)await env.DB.prepare("UPDATE funding_sources SET company_id=?,updated_at=? WHERE id=?").bind(id,timestamp,old.id).run();continue;}
  await env.DB.prepare("INSERT INTO funding_sources(id,source_name,source_url,source_type,access_mode,region,description,active,priority,company_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(crypto.randomUUID(),clean(src.title,240)||name+" public CSR coverage",url,"company_watchlist","public",state||"India",
    "Automatically discovered public evidence. "+clean(src.quote,450),1,5,id,timestamp,timestamp).run();
  sourceCount++;
 }
 return {id,already_saved:!!existing,source_count_added:sourceCount};
}

export async function discoverCompanies(req,env){
 if(!env.DB||!env.AI)throw new Error("D1 and Workers AI bindings are required.");
 const profile=normaliseProfile(await req.json());
 await consumeFundingQuota(env,"company_discovery",30);
 const tasks=[
  fetchPortalDirectory("Company").then(x=>({key:"companies",data:x})),
  fetchPortalDirectory("project").then(x=>({key:"projects",data:x}))
 ];
 const newsQueries=[
  '"CSR" India company NGO partnership donation foundation',
  'India corporate social responsibility CSR projects NGOs annual report',
  'Indian companies philanthropy donation NGO grant corporate foundation',
  'India listed company CSR expenditure implementing partner FY 2024 2025',
  profile.themes.join(" ")+' India corporate CSR NGO project foundation donation'
 ];
 for(const query of newsQueries)tasks.push(googleNewsSearch(query).then(x=>({key:"news",query,data:x})));
 const settled=await Promise.allSettled(tasks);
 const byKey={companies:[],projects:[],news:[]},sourceErrors=[];
 settled.forEach((r,i)=>{
  if(r.status==="fulfilled"){
   const x=r.value;if(x.key==="news")byKey.news.push(...x.data.map(y=>({...y,query:x.query})));
   else byKey[x.key]=x.data;
  }else sourceErrors.push({source:i<2?(i===0?"National CSR eXchange company directory":"National CSR eXchange project directory"):"Google News RSS",error:clean(r.reason?.message||"Source unavailable",260)});
 });
 if(!byKey.companies.length&&!byKey.news.length)throw new Error("Neither National CSR eXchange nor public news search could be reached. "+(sourceErrors[0]?.error||""));
 const companies=byKey.companies.map(normalisePortalCompany).filter(x=>x.company_name&&x.portal_id&&!/^(company|companies|corporate|implementation agencies)$/i.test(x.company_name));
 const dedup=new Map();companies.forEach(x=>{const k=norm(x.company_name);if(!dedup.has(k))dedup.set(k,x);});
 const allCompanies=Array.from(dedup.values());
 const projectContext=aggregateProjectLandscape(byKey.projects);
 const enriched=allCompanies.map(c=>{
  const fit=portalRelevance(c,profile),news=companyNewsMatch(c,byKey.news);
  const corroboration=news.some(n=>CSR_TERMS.test(n.title+" "+n.snippet));
  return {...c,...fit,news,corroboration,
   candidate_class:corroboration?"csr_activity_publicly_reported":"csr_exchange_directory_listed"};
 }).sort((a,b)=>((b.score+(b.corroboration?12:0))-(a.score+(a.corroboration?12:0))));
 const top=enriched.slice(0,75);
 const newsOnly=byKey.news.filter(n=>!top.some(c=>companyNewsMatch(c,[n]).length)).slice(0,30);
 const payload={
  ngo_profile:profile,
  national_coverage:{company_directory_records:allCompanies.length,project_records:byKey.projects.length,
   unique_companies:allCompanies.length,news_search_results:byKey.news.length},
  company_candidates:top.map(c=>({portal_id:c.portal_id,company_name:c.company_name,themes:c.themes,sub_themes:c.sub_themes,
   states:c.states,districts:c.districts,matched_themes:c.matched_themes,preliminary_fit_score:c.score,
   matched_news:c.news.map(n=>({title:n.title,url:n.url,publisher:n.source_name,published_at:n.published_at,snippet:n.snippet}))})),
  project_landscape_context:projectContext,
  additional_news:newsOnly.map(n=>({title:n.title,url:n.url,publisher:n.source_name,published_at:n.published_at,snippet:n.snippet}))
 };
 const prompt=[
  "You are the national CSR and corporate philanthropy intelligence engine for Indian NGOs.",
  "This is a SINGLE PAN-INDIA search. Company directory entries were fetched for all India, not filtered to the NGO's state. The NGO geography is only a fit-ranking signal.",
  "The government CSR eXchange public Company directory and Project directory are structured primary-source inputs. Project records are aggregated context only; do not attribute a project to a named company unless an explicitly matching company/news source supports that link.",
  "A company appearing in the eXchange directory means only that it is listed there. It does NOT prove a current open grant, available balance, statutory Section 135 applicability, or amount spent.",
  "A company is a publicly reported CSR/donor only when a matching news result explicitly documents its CSR activity, donation, grant or NGO partnership. Otherwise classify it as csr_exchange_directory_listed or potential_corporate_philanthropy_prospect. Do not fabricate companies, amounts, turnover, net worth, size, named contact, annual expenditure or funding routes.",
  "No private thoughts or internal decisions. No open RFP claims based on historical news. Only use exact portal_id values supplied and exact URLs from supplied news. Company name must match the portal directory company_name exactly for portal candidates. Include only candidates from supplied company_candidates; do not make up external companies.",
  "Rank by thematic fit, geography fit and evidence quality. Report size as unknown unless the supplied sources explicitly establish it. CSR project counts by state/theme are background only and must not be attributed to a company.",
  "Return JSON only: {overall_summary, candidates:[{portal_id,company_name,candidate_class,fit_score,confidence,industry_sector,headquarters_state,fit_reasons:[...],risks:[...],estimated_company_size,csr_spend,financial_year,matched_news_urls:[...]}], external_candidates:[{company_name,candidate_class,fit_score,confidence,fit_reasons:[...],risks:[...],matched_news_urls:[...]}]}. Include up to 35 portal candidates and up to 15 external_candidates. External names must be explicitly present in the additional_news title/snippet; provide only exact additional_news URLs. Use candidate_class values csr_activity_publicly_reported, csr_exchange_directory_listed, potential_corporate_philanthropy_prospect. If no evidence, confidence low and explain unknowns."
 ].join(" ");
 await consumeFundingQuota(env,"company_discovery_ai",30);
 let ai={candidates:[],external_candidates:[],overall_summary:""};
 let aiFallback=false,aiFallbackReason="";
 try{
  // Keep structured generation small enough to avoid output truncation.
  const compactPayload={
   ngo_profile:profile,
   national_coverage:payload.national_coverage,
   company_candidates:payload.company_candidates.slice(0,60),
   project_landscape_context:payload.project_landscape_context,
   additional_news:payload.additional_news.slice(0,18)
  };
  ai=await useGpt(env,prompt,compactPayload,3000);
  if(!ai||typeof ai!=="object"||Array.isArray(ai))throw new Error("AI output was not a JSON object.");
 }catch(error){
  // A malformed model response must never discard the real source-backed directory results.
  aiFallback=true;
  aiFallbackReason=clean(error&&error.message||"AI ranking output could not be parsed.",300);
  ai={candidates:[],external_candidates:[],overall_summary:"The AI response could not be parsed reliably in this run. Showing the deterministic, source-backed Pan-India relevance ranking instead."};
 }
 const portalById=new Map(top.map(x=>[x.portal_id,x]));
 const newsByUrl=new Map(byKey.news.map(x=>[x.url,x]));
 const candidates=[];
 for(const c of (Array.isArray(ai.candidates)?ai.candidates:[]).slice(0,50)){
  const row=portalById.get(clean(c.portal_id,40));if(!row)continue;
  if(clean(c.company_name,240).toLowerCase()!==row.company_name.toLowerCase())continue;
  const urls=arr(c.matched_news_urls,5).filter(u=>newsByUrl.has(u)&&companyNewsMatch(row,[newsByUrl.get(u)]).length);
  const matchedNews=urls.map(u=>newsByUrl.get(u));
  const directoryOnly=!matchedNews.length;
  let cls=directoryOnly?"csr_exchange_directory_listed":"csr_activity_publicly_reported";
  const aiScore=Math.max(0,Math.min(100,Math.round(Number(c.fit_score)||row.score)));
  const score=Math.round(row.score*0.65+aiScore*0.35);
  const matchedText=matchedNews.map(n=>n.title+" "+n.snippet).join(" ");
  const spendCandidate=clean(c.csr_spend,100);
  const spendVerified=spendCandidate&&matchedText.includes(spendCandidate);
  candidates.push({
   portal_id:row.portal_id,company_name:row.company_name,industry_sector:"",
   headquarters_state:"",
   states:listTokens(row.states),districts:listTokens(row.districts),themes:row.themes,
   candidate_class:cls,fit_score:score,confidence:directoryOnly?"medium":"low",
   estimated_company_size:"Not disclosed in retrieved public records",
   csr_spend:spendVerified?spendCandidate:"Not disclosed in retrieved public source snippets",
   financial_year:spendVerified?clean(c.financial_year,30):"",
   fit_reasons:arr(c.fit_reasons,6),risks:arr(c.risks,6),
   sources:[{url:PORTAL,title:"National CSR eXchange public company directory · record "+row.portal_id,
     source_grade:"official_primary",quote:row.company_name+" | Themes: "+row.themes+" | States: "+row.states+" | Districts: "+row.districts}]
     .concat(matchedNews.map(n=>({url:n.url,title:n.title,source_grade:"secondary",
      quote:n.title+" — "+n.snippet,source_name:n.source_name,published_at:n.published_at}))),
   news:matchedNews.map(n=>({title:n.title,url:n.url,publisher:n.source_name,published_at:n.published_at,snippet:n.snippet})),
   limitations:directoryOnly?"Listed in public CSR eXchange directory; no company-specific spend or current donation was verified in this search.":"Historical/public CSR coverage, not proof of available funding or an open RFP."
  });
 }
 if(aiFallback||(!candidates.length&&top.length)){
  for(const row of top.slice(0,25)){
   const matchedNews=row.news||[];
   const directoryOnly=!matchedNews.length;
   candidates.push({
    portal_id:row.portal_id,company_name:row.company_name,industry_sector:"",
    headquarters_state:"",states:listTokens(row.states),districts:listTokens(row.districts),
    themes:row.themes,candidate_class:directoryOnly?"csr_exchange_directory_listed":"csr_activity_publicly_reported",
    fit_score:row.score,confidence:row.score>=65?"medium":"low",
    estimated_company_size:"Not disclosed in retrieved public records",
    csr_spend:"Not disclosed in retrieved public records",financial_year:"",
    fit_reasons:[
     row.matched_themes.length?"CSR eXchange record lists matching programme themes: "+row.matched_themes.join(", "):"Directory record is available; theme match is limited.",
     row.geo_score>=0.65?"Company directory geography overlaps the NGO's target geography.":"Geographic match is weaker or not disclosed."
    ],
    risks:["Directory listing is not proof of current grant availability or statutory CSR applicability."],
    sources:[{url:PORTAL,title:"National CSR eXchange public company directory · record "+row.portal_id,
     source_grade:"official_primary",quote:row.company_name+" | Themes: "+row.themes+" | States: "+row.states+" | Districts: "+row.districts}]
     .concat(matchedNews.map(n=>({url:n.url,title:n.title,source_grade:"secondary",quote:n.title+" — "+n.snippet,source_name:n.source_name,published_at:n.published_at}))),
    news:matchedNews,
    limitations:"Evidence-backed directory lead; financial data and current funding status were not verified."
   });
  }
 }
 const externalNewsByUrl=new Map(newsOnly.map(x=>[x.url,x]));
 for(const c of (Array.isArray(ai.external_candidates)?ai.external_candidates:[]).slice(0,15)){
  const name=clean(c.company_name,240);if(!name)continue;
  const urls=arr(c.matched_news_urls,5).filter(u=>externalNewsByUrl.has(u));
  const matched=urls.map(u=>externalNewsByUrl.get(u)).filter(n=>overlap(name,n.title+" "+n.snippet)>=0.65&&CSR_TERMS.test(n.title+" "+n.snippet));
  if(!matched.length)continue;
  const cls="csr_activity_publicly_reported";
  candidates.push({portal_id:"",company_name:name,industry_sector:"",headquarters_state:"",
   states:[],districts:[],themes:"",candidate_class:cls,
   fit_score:Math.min(74,Math.max(0,Math.round(Number(c.fit_score)||35))),
   confidence:"low",estimated_company_size:"Not disclosed in retrieved public records",
   csr_spend:"Not disclosed in retrieved public source snippets",financial_year:"",
   fit_reasons:arr(c.fit_reasons,6),risks:arr(c.risks,6),
   sources:matched.map(n=>({url:n.url,title:n.title,source_grade:"secondary",quote:n.title+" — "+n.snippet,source_name:n.source_name,published_at:n.published_at})),
   news:matched.map(n=>({title:n.title,url:n.url,publisher:n.source_name,published_at:n.published_at,snippet:n.snippet})),
   limitations:"Identified from public news coverage; legal CSR eligibility, company size, project availability and current funding route were not verified."
  });
 }
 const ranked=Array.from(new Map(candidates.map(x=>[x.company_name.toLowerCase(),x])).values())
  .sort((a,b)=>b.fit_score-a.fit_score).slice(0,35);
 let saved=0,saveErrors=0;
 for(const c of ranked){
  try{await autoSaveCandidate(env,c,profile);saved++;}
  catch(e){saveErrors++;console.log(JSON.stringify({task:"csr_company_auto_save_error",company:c.company_name,error:clean(e.message,200)}));}
 }
 const statesCovered=new Set(allCompanies.flatMap(x=>listTokens(x.states))).size;
 return {
  ok:true,search_provider:"National CSR eXchange + Google News RSS + Workers AI",
  profile,companies:ranked,company_count:ranked.length,auto_saved_count:saved,auto_save_errors:saveErrors,
  coverage:{company_directory_records:allCompanies.length,project_records:byKey.projects.length,
   unique_company_names:allCompanies.length,news_results:byKey.news.length,states_and_regions_represented:statesCovered,
   project_landscape:projectContext},
  source_errors:sourceErrors,
  ai_fallback:aiFallback,ai_fallback_reason:aiFallbackReason,
  overall_summary:clean(ai.overall_summary,1400),
  limitations:[
   "CSR eXchange directory listing does not prove a company has a current grant, available budget or statutory CSR eligibility.",
   "The public directory response does not supply company turnover, net worth or CSR spend; company size and spend remain unknown unless a separate source discloses them.",
   "The project directory is used only for state/theme context; project records are not attributed to a company without explicit company-level evidence.",
   "MCA bulk exports may require CAPTCHA and are not bypassed. News feeds and disclosures do not constitute a complete universe of every Indian donor."
  ],
  as_of:now(),
  note:aiFallback?"One search covered the complete public CSR eXchange company and project directories across India. The AI response had a formatting issue, so a deterministic source-backed relevance ranking was used and results were still saved.":"One search covered the complete public CSR eXchange company and project directories across India. Candidates were AI-ranked and automatically saved to the private company database."
 };
}

export async function saveDiscoveredCompany(req,env){
 if(!env.DB)throw new Error("D1 database binding is missing.");
 const b=await req.json(),name=clean(b.company_name,240);
 if(!name)throw new Error("Company name is required.");
 const sources=Array.isArray(b.sources)?b.sources.slice(0,6):[];
 const safeSources=sources.map(s=>({url:safeUrl(s.url),title:clean(s.title,240),quote:clean(s.quote,900)})).filter(s=>s.url);
 if(!safeSources.length)throw new Error("At least one validated public source is required.");
 const result=await autoSaveCandidate(env,{...b,company_name:name,sources:safeSources},{state:clean(b.headquarters_state,100)});
 return {ok:true,company_id:result.id,already_saved:result.already_saved,source_count_added:result.source_count_added};
}
