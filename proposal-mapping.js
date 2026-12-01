
(function(){
"use strict";
const $=id=>document.getElementById(id);
const THEMES=[
"Healthcare & nutrition","Education & skills","Livelihoods & agriculture","Environment, climate & water",
"Women & child development","WASH & sanitation","Disability & inclusion","Tribal & rural development",
"Digital & financial inclusion","Governance & civic rights","Sports & culture","Animal welfare & conservation"
];
const BENEFICIARIES=["Children","Women & girls","Youth","Tribal / indigenous communities","Persons with disabilities","Small farmers","Rural households","Urban poor","Elderly people","Migrant workers","General community"];
const WORDS={
"Healthcare & nutrition":["health","healthcare","medical","hospital","diagnostic","nutrition","maternal","newborn","child health","mental health","wellness","sanitation","disease","wash"],
"Education & skills":["education","school","learning","literacy","skill","vocational","training","employability","education & skills"],
"Livelihoods & agriculture":["livelihood","agriculture","farmer","fpo","shg","income","enterprise","entrepreneur","rural development","economic empowerment"],
"Environment, climate & water":["environment","climate","water","watershed","forest","biodiversity","conservation","renewable","resilience","waste","sustainability"],
"Women & child development":["women","gender","girl","child","children","maternal","women empowerment","inclusion"],
"WASH & sanitation":["wash","sanitation","drinking water","toilet","hygiene"],
"Disability & inclusion":["disability","disabled","inclusion","mental health","accessibility"],
"Tribal & rural development":["tribal","indigenous","rural","community development","forest rights"],
"Digital & financial inclusion":["digital","technology","financial inclusion","fintech","digital literacy"],
"Governance & civic rights":["governance","democracy","human rights","civic","rule of law","policy","participation"],
"Sports & culture":["sport","culture","arts","heritage","youth development"],
"Animal welfare & conservation":["animal","wildlife","livestock","veterinary","animal welfare"]
};
let channelData=[],feedData=[],attachments=[],profileCache=null,activePresetId=null;

const RK_RUNGTA_PROFILE={
 presetId:"rk-rungta",
 orgName:"R K Rungta Charitable Trust",
 legalForm:"trust",
 registeredIndia:"yes",
 registrationYear:2011,
 pan:"yes",
 section12a:"yes",
 section80g:"no",
 csr1:"no",
 darpan:"no",
 audits:"partial",
 fcraStatus:"none",
 fcraExpiry:"",
 priorPermissionActive:"no",
 experience:"",
 projects:"",
 annualBudget:"",
 projectBudget:"",
 duration:"",
 states:["Jharkhand","Delhi"],
 districts:["Ranchi (address shown in AY 2023-24 ITR)"],
 themes:["Education & skills","Healthcare & nutrition","Women & child development","Environment, climate & water","Disability & inclusion","Livelihoods & agriculture"],
 beneficiaries:["Children","Women & girls","Persons with disabilities","Elderly people","Rural households"],
 fundingType:"national",
 projectTitle:"",
 projectSummary:"Trust Deed objects include education, women’s empowerment, violence prevention, environment, poor relief, disability and care facilities. The AY 2023-24 ITR lists education as the project classification. These are deed/return-based thematic signals, not proof of delivered projects. No detailed project completion reports, beneficiary counts or outcome reports were included in the uploaded pack.",
 documents:{registration:true,pan:true,section12a:true,section80g:true,csr1:false,audits:false,darpan:false,fcra:false}
};

const clean=v=>String(v==null?"":v).trim();
const esc=s=>clean(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function todayIST(){return new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Kolkata"});}
function addChoices(id,items,name){const host=$(id);if(!host)return;host.innerHTML=items.map((x,i)=>'<label class="pm-choice"><input type="checkbox" name="'+name+'" value="'+esc(x)+'"><span>'+esc(x)+'</span></label>').join("");}
function statusLabel(c){
 const s=c.intake_status;
 if(/closed/i.test(clean(c.status_label)))return ["Currently closed · monitor next cycle","watch"];
 if(s==="ongoing")return ["Portal / registration route","live"];
 if(s==="partner")return ["Partner profile / concept note","live"];
 if(s==="periodic")return ["Periodic call — verify current round","watch"];
 return ["Enquiry route — intake not verified","watch"];
}
function includeFCRA(p){return p.fcraStatus==="registered"||p.fcraStatus==="prior"&&p.priorPermissionActive==="yes";}
function getProfile(){
 const val=id=>$(id)?.value||"";
 return {
  orgName:val("pmOrgName"),legalForm:val("pmLegalForm"),registeredIndia:val("pmRegisteredIndia"),
  registrationYear:Number(val("pmRegYear"))||0,pan:val("pmPan"),section12a:val("pm12a"),section80g:val("pm80g"),
  csr1:val("pmCsr1"),darpan:val("pmDarpan"),audits:val("pmAudits"),fcraStatus:val("pmFcra"),
  fcraExpiry:val("pmFcraExpiry"),priorPermissionActive:val("pmPriorPermission"),
  experience:Number(val("pmExperience"))||0,projects:Number(val("pmProjects"))||0,
  annualBudget:Number(val("pmAnnualBudget"))||0,projectBudget:Number(val("pmProjectBudget"))||0,
  duration:Number(val("pmDuration"))||0,states:val("pmStates").split(/[,;|]/).map(x=>x.trim()).filter(Boolean),
  districts:val("pmDistricts").split(/[,;|]/).map(x=>x.trim()).filter(Boolean),
  themes:[...document.querySelectorAll('input[name="pmTheme"]:checked')].map(x=>x.value),
  beneficiaries:[...document.querySelectorAll('input[name="pmBeneficiary"]:checked')].map(x=>x.value),
  fundingType:val("pmFundingType"),projectTitle:val("pmProjectTitle"),projectSummary:val("pmProjectSummary"),presetId:activePresetId,
  documents:{registration:$("pmDocRegistration").checked,pan:$("pmDocPan").checked,section12a:$("pmDoc12a").checked,section80g:$("pmDoc80g").checked,csr1:$("pmDocCsr1").checked,audits:$("pmDocAudits").checked,darpan:$("pmDocDarpan").checked,fcra:$("pmDocFcra").checked},
  uploadedFiles:attachments.map(f=>f.name)
 };
}
function setValue(id,value){const el=$(id);if(!el||value===undefined||value===null)return;if(el.type==="checkbox")el.checked=!!value;else el.value=String(value);}
function fillProfile(p){
 const map={orgName:"pmOrgName",legalForm:"pmLegalForm",registeredIndia:"pmRegisteredIndia",registrationYear:"pmRegYear",pan:"pmPan",section12a:"pm12a",section80g:"pm80g",csr1:"pmCsr1",darpan:"pmDarpan",audits:"pmAudits",fcraStatus:"pmFcra",fcraExpiry:"pmFcraExpiry",priorPermissionActive:"pmPriorPermission",experience:"pmExperience",projects:"pmProjects",annualBudget:"pmAnnualBudget",projectBudget:"pmProjectBudget",duration:"pmDuration",states:"pmStates",districts:"pmDistricts",fundingType:"pmFundingType",projectTitle:"pmProjectTitle",projectSummary:"pmProjectSummary"};
 Object.keys(map).forEach(k=>{let v=p[k];if(Array.isArray(v))v=v.join(", ");setValue(map[k],v);});
 const themes=Array.isArray(p.themes)?p.themes:typeof p.themes==="string"?p.themes.split(/[,;|]/):[];
 document.querySelectorAll('input[name="pmTheme"]').forEach(x=>x.checked=themes.includes(x.value));
 const ben=Array.isArray(p.beneficiaries)?p.beneficiaries:typeof p.beneficiaries==="string"?p.beneficiaries.split(/[,;|]/):[];
 document.querySelectorAll('input[name="pmBeneficiary"]').forEach(x=>x.checked=ben.includes(x.value));
 if(p.documents){Object.entries({registration:"pmDocRegistration",pan:"pmDocPan",section12a:"pmDoc12a",section80g:"pmDoc80g",csr1:"pmDocCsr1",audits:"pmDocAudits",darpan:"pmDocDarpan",fcra:"pmDocFcra"}).forEach(([k,id])=>setValue(id,p.documents[k]));}
}
function parseCSV(text){
 const rows=[];let row=[],v="",q=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(q&&text[i+1]==='"'){v+='"';i++;}else q=!q;}else if(c===","&&!q){row.push(v);v="";}else if((c==="\n"||c==="\r")&&!q){if(c==="\r"&&text[i+1]==="\n")i++;row.push(v);rows.push(row);row=[];v="";}else v+=c;}
 row.push(v);if(row.some(x=>x.trim()))rows.push(row);
 if(rows.length<2)return {};
 const headers=rows[0].map(x=>x.trim()),out={};
 rows.slice(1).forEach(r=>{if(r.length>=2)out[r[0].trim()]=r[1].trim();});
 return out;
}
function importProfile(file){
 const reader=new FileReader();
 reader.onload=()=>{try{let p=JSON.parse(reader.result);if(p.profile)p=p.profile;if(!p||typeof p!=="object"||Array.isArray(p))throw new Error("JSON must contain a profile object");fillProfile(p);alert("NGO profile imported locally. Please review every field before matching.");}catch(e){try{const p=parseCSV(String(reader.result));if(!Object.keys(p).length)throw e;fillProfile(p);alert("CSV profile imported locally. Please review every field before matching.");}catch(err){alert("Profile file could not be read. Use JSON or CSV with field,value rows. "+err.message);}}};
 reader.readAsText(file);
}
function themeMatch(text,selected){
 const hay=String(text||"").toLowerCase();const matched=[];
 selected.forEach(theme=>{if((WORDS[theme]||[]).some(w=>hay.includes(w.toLowerCase())))matched.push(theme);});
 return matched;
}
function getDeadline(r){const m=clean(r.deadline||r.closing_date||"").match(/(20\d{2}-\d{2}-\d{2})/);return m?m[1]:"";}
function isOpenDated(r){
 const d=getDeadline(r),today=todayIST();
 return /open|rfp|call for/i.test(clean(r.stage))&&d&&d>=today&&
 !/unverified lead|procurement/i.test(clean(r.record_type))&&
 !/news\.google\.com/i.test(clean(r.source_url))&&
 !/not disclosed/i.test(clean(r.funder||""));
}
function isIndiaOpportunity(r){
 const hay=[r.country,r.geography,r.programme,r.purpose].join(" ").toLowerCase();
 return /\bindia\b|maharashtra|west bengal|karnataka|tamil nadu|gujarat|nagaland|assam|odisha|bihar|jharkhand|uttar pradesh|madhya pradesh|rajasthan|kerala|telangana|andhra pradesh|manipur|meghalaya|tripura|mizoram|arunachal|sikkim|chhattisgarh|haryana|punjab|uttarakhand|himachal|delhi|goa|worldwide|global|south asia|all countries|any country/.test(hay);
}
function isInternationalFunder(r){
 const hay=[r.funder,r.programme,r.source_publication].join(" ").toLowerCase();
 return ["united nations","un women","unicef","undp","who","ifad","unops","world bank","european commission","eu4health","sanofi","global fund for children","ford foundation","rockefeller foundation","wellcome","google.org","cisco","walmart foundation","ikea foundation","packard foundation","macarthur foundation"].some(term=>hay.includes(term));
}
function amountRupees(text){
 const s=clean(text).toLowerCase().replace(/,/g,"");
 let m=s.match(/(?:₹|inr|rs\.?\s*)([\d.]+)\s*(crore|cr|lakh|lac|l\b)?/);
 if(!m)return 0;let n=Number(m[1]);if(!Number.isFinite(n))return 0;
 return /crore|cr/.test(m[2]||"")?n*10000000:/lakh|lac|\bl\b/.test(m[2]||"")?n*100000:n;
}
function geographyScore(c,p){
 const text=[c.geography,c.geo_summary,c.focus,c.eligibility].join(" ").toLowerCase();
 if(/all india|across india|pan india|india-wide/.test(text))return 10;
 const places=[...p.states,...p.districts].map(x=>x.toLowerCase()).filter(Boolean);
 if(!places.length)return 5;
 if(places.some(x=>text.includes(x)))return 10;
 if(c.geography==="India"||/india/.test(c.geography||""))return 7;
 if(c.geo_band==="multi_state"||c.geo_band==="call_specific")return 6;
 if(c.geo_band==="not_published")return 4;
 if(c.geo_band==="operating_area")return 2;
 return 3;
}
function channelFit(c,p){
 const text=[c.name,c.organisation,c.focus,c.route,c.eligibility,(c.theme_tags||[]).join(" "),c.category].join(" ");
 let themes=themeMatch(text,p.themes);let score=themes.length?Math.min(40,22+themes.length*6):0;
 let geo=geographyScore(c,p);
 const status=c.intake_status==="ongoing"?12:c.intake_status==="partner"?10:c.intake_status==="periodic"?5:2;
 const years=Math.max(0,todayIST().slice(0,4)-p.registrationYear);
 let compliance=0;
 if(/csr|company|portal|implementing agency/i.test(c.category+" "+c.name)){
  if(p.csr1==="yes")compliance+=5;
  if(p.section12a==="yes"&&p.section80g==="yes")compliance+=4;
  if(years>=3)compliance+=2;
 }
 const capacity=p.experience>=3?5:p.experience>=1?3:1;
 const reasons=[];
 if(themes.length)reasons.push("Theme: "+themes.join(", "));
 if(geo>=7)reasons.push("Geography alignment");
 if(c.intake_status==="ongoing")reasons.push("Active portal / registration route");
 if(c.intake_status==="partner")reasons.push("Concept-note partnership route");
 if(compliance>=5)reasons.push("Compliance documents partly aligned");
 if(years>=3)reasons.push("3+ years since registration");
 return {score:Math.min(100,Math.round(score+geo+status+compliance+capacity)),themes,geo,reasons};
}
function eligibleRfp(r,p){
 if(p.registeredIndia!=="yes")return false;
 const intl=isInternationalFunder(r);
 if(p.fundingType==="national"&&intl)return false;
 if(p.fundingType==="international"&&!intl)return false;
 // FCRA is a hard gate for foreign-funded grants, even when the project is in India.
 if(intl&&!includeFCRA(p))return false;
 // This matcher serves India-based NGOs: exclude notices limited to other countries.
 if(!isIndiaOpportunity(r))return false;
 const hit=themeMatch([r.theme,r.purpose,r.programme].join(" "),p.themes);
 if(!hit.length)return false;
 const geo=[r.country,r.geography,r.purpose,r.programme].join(" ").toLowerCase();
 // For an Indian NGO, an international grant is relevant only when the notice
 // explicitly includes India, South Asia, or a genuinely global / worldwide scope.
 if(!/india|south asia|worldwide|global|all countries|any country|multiple countries|maharashtra|west bengal|karnataka|tamil nadu|gujarat|nagaland|assam|odisha|bihar|jharkhand|uttar pradesh|madhya pradesh|rajasthan|kerala|telangana|andhra pradesh|manipur|meghalaya|tripura|mizoram|arunachal|sikkim|chhattisgarh|haryana|punjab|uttarakhand|himachal|delhi|goa/.test(geo))return false;
 const places=[...p.states,...p.districts].map(x=>x.toLowerCase()).filter(Boolean);
 if(isIndiaOpportunity(r)&&places.length&&!/india|rural india/i.test(geo)&&!places.some(x=>geo.includes(x)))return false;
 if(p.projectBudget&&amountRupees(r.amount)>0&&amountRupees(r.amount)>p.projectBudget*1.6)return false;
 return {themes:hit,score:Math.min(100,60+hit.length*9+(p.experience>=3?8:0)+(p.csr1==="yes"?5:0)),intl};
}
function matchChannels(p){
 return channelData.filter(c=>{
  if(p.registeredIndia!=="yes")return false;
  // The R K Rungta case is restricted to routes checked as currently accessible,
  // not general corporate watchlist prospects or foreign-contribution channels.
  if(p.presetId==="rk-rungta"&&!["azim-premji","infosys-foundation","target-hdfc-bank"].includes(c.id))return false;
  // The MCA CSR eXchange and ONGC portal describe CSR registration as an entry requirement.
  if(c.id==="national-csr-exchange"&&p.csr1!=="yes")return false;
  if(c.id==="ongc-csr"&&p.csr1!=="yes")return false;
  if(c.id==="ongc-csr"&&p.legalForm!=="section8"&&(p.section12a!=="yes"||p.section80g!=="yes"))return false;
  const intl=c.geography==="International";
  if(intl&&!includeFCRA(p))return false;
  if(p.fundingType==="national"&&intl)return false;
  if(p.fundingType==="international"&&!intl)return false;
  if(!intl&&c.geography!=="India")return false;
  return true;
 }).map(c=>({c,fit:channelFit(c,p)})).filter(x=>x.fit.score>=35&&x.fit.themes.length>0)
 .sort((a,b)=>b.fit.score-a.fit.score).slice(0,15);
}
function matchedRfps(p){
 return feedData.filter(isOpenDated)
 .filter(r=>{
  if(p.presetId==="rk-rungta"&&/YES Foundation/i.test(clean(r.funder)))return false;
  return true;
 })
 .map(r=>({r,fit:eligibleRfp(r,p)}))
 .filter(x=>x.fit&&x.fit.score>=60).sort((a,b)=>b.fit.score-a.fit.score).slice(0,15);
}
function gapNotes(p){
 const notes=[];
 if(p.pan!=="yes")notes.push("PAN copy / details are not marked ready.");
 if(p.legalForm!=="individual"&&p.registeredIndia!=="yes")notes.push("Confirm current legal registration and certificate.");
 if(p.csr1!=="yes")notes.push("CSR-1 / CSR Registration Number is not marked ready; many corporate CSR implementing-agency routes require it.");
 if(p.section12a!=="yes"||p.section80g!=="yes")notes.push("12A and 80G status needs review for applicable CSR implementing-agency categories.");
 if(p.audits!=="yes")notes.push("Last three years of audited financial statements are not marked ready.");
 if(p.darpan!=="yes")notes.push("NGO Darpan ID is not marked ready; some government and foreign-funding processes may ask for it.");
 if(p.fcraStatus==="registered"&&p.fcraExpiry&&p.fcraExpiry<todayIST())notes.push("Entered FCRA expiry date is in the past. Do not accept foreign contribution until status is confirmed.");
 if(p.fcraStatus==="prior"&&p.priorPermissionActive!=="yes")notes.push("Prior permission is not confirmed as active for the specific donor, amount and project.");
 if(p.presetId==="rk-rungta"){
  notes.push("80G: the uploaded Form 10AC is a provisional approval only through AY 2024-25; a current approval order was not included. Confirm the present 80G status before submitting CSR or donor due-diligence forms.");
  notes.push("12AB: the supplied approval order covers AY 2022-23 to AY 2026-27. Plan to check renewal / fresh registration for AY 2027-28 before the present approval period ends.");
  notes.push("CSR-1 / CRN: no certificate was found in the supplied document pack. This blocks portals that expressly require a CSR Registration Number.");
  notes.push("NGO Darpan: no Unique ID proof was supplied. This is a prerequisite for schemes such as DDRS and must be obtained/verified before proceeding.");
  notes.push("Recent accounts: the pack contains audited statements for FY 2022-23 and FY 2023-24, but not a current three-year audited pack through FY 2024-25.");
  notes.push("Project track record: no detailed project reports, completion certificates, beneficiary counts, outcomes, staffing list or field-presence evidence were included; thematic objects are not treated as proven delivery experience.");
  notes.push("Address reconciliation: the AY 2023-24 ITR shows Ranchi, while the 12AB order and FY 2023-24 audited statements show Delhi. Confirm registered, correspondence and actual project addresses before applying.");
 }
 return notes;
}
function cardChannel(x){
 const c=x.c,f=x.fit,s=statusLabel(c),links=[];
 if(c.primary_url)links.push('<a href="'+esc(c.primary_url)+'" target="_blank" rel="noopener">Official route ↗</a>');
 if(c.secondary_url)links.push('<a href="'+esc(c.secondary_url)+'" target="_blank" rel="noopener">Eligibility / details ↗</a>');
 const labels=f.reasons.slice(0,4).map(t=>'<span>'+esc(t)+'</span>').join("");
 return '<article class="pm-result-card"><div class="pm-card-top"><div><div class="pm-status '+s[1]+'">'+esc(s[0])+'</div><h4 style="margin-top:7px">'+esc(c.name)+'</h4><p>'+esc(c.organisation)+' · '+esc(c.geography)+'</p></div><span class="pm-score">'+f.score+' match</span></div><p>'+esc(c.focus)+'</p><div class="pm-reasons">'+labels+'</div><p><b>Submission route:</b> '+esc(c.route)+'</p><p><b>Eligibility check:</b> '+esc(c.eligibility)+'</p><p><b>Important:</b> '+esc(c.caveat||"Verify current selection status directly with the funder.")+'</p><div class="pm-card-links">'+links.join("")+'</div></article>';
}
function cardRfp(x){
 const r=x.r,f=x.fit,dd=getDeadline(r);
 return '<article class="pm-result-card"><div class="pm-card-top"><div><span class="pm-status live">Open deadline · verify before applying</span><h4 style="margin-top:7px">'+esc(r.programme||r.funder)+'</h4><p>'+esc(r.funder)+' · '+esc(r.geography||r.country)+'</p></div><span class="pm-score">'+f.score+' match</span></div><p>'+esc(r.purpose||r.theme)+'</p><div class="pm-reasons"><span>'+esc(f.themes.join(", "))+'</span><span>Deadline: '+esc(r.deadline||"See notice")+'</span><span>'+esc(r.amount||"Amount not disclosed")+'</span></div><p class="pm-legal-note">Source status: '+esc(r.confidence||"Primary source link present; recheck notice amendments.")+'</p><div class="pm-card-links"><a href="'+esc(r.source_url)+'" target="_blank" rel="noopener">Open original notice ↗</a></div></article>';
}

function loadRkRungtaProfile(options={}){
 activePresetId="rk-rungta";
 const themeNote=$("pmRkThemeEvidenceNote");if(themeNote)themeNote.hidden=false;
 fillProfile(RK_RUNGTA_PROFILE);
 const p={...RK_RUNGTA_PROFILE,presetId:"rk-rungta"};
 const status=$("pmRkProfileStatus");
 if(status)status.textContent="Loaded from submitted documents · national funding only · FCRA excluded";
 renderMatch(p);
 if(options.scroll!==false){const host=$("pmResults");if(host)host.scrollIntoView({behavior:"smooth",block:"start"});}
}
function caseRouteCard(x){
 const status=x.status==="open"?"<span class='pm-status live'>Public route available</span>":x.status==="enquiry"?"<span class='pm-status watch'>Conditional enquiry · verify</span>":"<span class='pm-status watch'>Due diligence / intake route</span>";
 return '<article class="pm-result-card"><div class="pm-card-top"><div>'+status+'<h4 style="margin-top:7px">'+esc(x.name)+'</h4><p>'+esc(x.funder)+' · '+esc(x.geography)+'</p></div><span class="pm-score">'+esc(x.fitLabel)+'</span></div><p>'+esc(x.summary)+'</p><div class="pm-reasons">'+x.tags.map(t=>'<span>'+esc(t)+'</span>').join("")+'</div><p><b>Why it matches:</b> '+esc(x.why)+'</p><p><b>Before applying:</b> '+esc(x.gap)+'</p><p><b>Amount / deadline:</b> '+esc(x.amount)+" · "+esc(x.deadline)+'</p><div class="pm-card-links">'+x.links.map(l=>'<a href="'+esc(l.url)+'" target="_blank" rel="noopener">'+esc(l.label)+' ↗</a>').join("")+'</div></article>';
}
function caseConditionalCard(x){
 return '<article class="pm-result-card"><div class="pm-card-top"><div><span class="pm-status watch">Open for FY 2026-27 · not ready on current evidence</span><h4 style="margin-top:7px">'+esc(x.name)+'</h4><p>'+esc(x.funder)+'</p></div><span class="pm-score">Conditional</span></div><p>'+esc(x.summary)+'</p><p><b>Why it is not currently matched:</b> '+esc(x.reason)+'</p><div class="pm-card-links">'+x.links.map(l=>'<a href="'+esc(l.url)+'" target="_blank" rel="noopener">'+esc(l.label)+' ↗</a>').join("")+'</div></article>';
}
function caseOpenRoutes(){
 return [
  {name:"Multi-year grant registration",funder:"Azim Premji Foundation",geography:"India · Jharkhand relevance to confirm",status:"open",fitLabel:"Best thematic fit",summary:"The Foundation accepts NGO registration details and a short organisation brief into its grant-management process. Valid registrations receive portal login details; this is an open registration route, not a promise of a grant or a specific amount.",why:"The Trust Deed includes education, women and child welfare, disability, health and environmental/community objects. The AY 2023-24 ITR classifies the listed project as Education. The Foundation says its Jharkhand work includes Ranchi, Gumla, Simdega and Khunti and that it works with local partner organisations; Ranchi is also the address shown in the Trust's ITR. This is a geographic/thematic lead, not proof that the Trust has field operations there. The Foundation's grant themes include children, disability, gender justice, health, livelihoods and water.",gap:"The submitted pack has no programme completion reports, current three-year audited accounts, beneficiary/outcome evidence or detailed Jharkhand field footprint. Submit a concise evidence-backed concept note and ask whether the current Jharkhand/Ranchi geography is in scope. No amount or fixed closing date is published for this application route.",amount:"No applicant-specific amount published",deadline:"Rolling NGO registration · no fixed date shown",tags:["Education","Women & children","Disability","Health / vulnerable groups"],links:[{url:"https://azimpremjifoundation.org/apply-for-a-grant/",label:"Official NGO registration / grant route"},{url:"https://azimpremjifoundation.org/who-we-are/where-we-work/jharkhand/",label:"Foundation work in Jharkhand"},{url:"https://azimpremjifoundation.org/who-we-are/how-we-are-organised/grants/",label:"Grant themes and approach"}]},
  {name:"Request a Grant",funder:"Infosys Foundation",geography:"India · project geography to confirm",status:"open",fitLabel:"Thematic fit",summary:"The official Foundation page links NGOs to a dedicated grant request portal. This is a standing request route; the public page does not publish a current applicant-specific amount or a closing date.",why:"Published focus areas include learning, livelihoods and sport, healthcare, environmental sustainability and women’s empowerment—overlapping with the Trust Deed’s objects and the Education classification in the supplied ITR.",gap:"The Trust must establish current 80G status and submit current audited accounts, a complete NGO profile and proven implementation outcomes. The portal requests organisation identification/contact information; do not infer grant approval from portal access.",amount:"Not disclosed",deadline:"Portal route available · no public deadline stated",tags:["Education / learning","Healthcare","Environment","Women empowerment"],links:[{url:"https://www.infosys.org/infosys-foundation/initiatives.html",label:"Official Foundation focus areas"},{url:"https://infosys-foundation-grant.s2platform.co/ngo-application-login/cb059b88d99a4cd6dce5d0f5596a3a0b/infosys",label:"NGO grant portal"},{url:"https://www.infosys.org/infosys-foundation/contact.html",label:"Foundation contact"}]},
  {name:"Level 1 NGO Due Diligence onboarding",funder:"HDFC Bank · Parivartan360",geography:"India · programme location to confirm",status:"due",fitLabel:"Onboarding only",summary:"The Level 1 public due-diligence form is open to existing and new NGOs seeking association. HDFC reviews the submission; only NGOs that pass internal checks receive the private Level 2 form. This is not a grant award or a live project RFP.",why:"The Bank’s published Parivartan themes include education, healthcare, livelihoods and environment, matching several Trust Deed objects and the ITR’s Education classification.",gap:"The supplied 80G order is provisional only through AY 2024-25 and a current order was not supplied. CSR-1 and a current three-year audit pack were also not found. These gaps should be resolved or explained before the due-diligence submission.",amount:"No amount stated for Level 1 onboarding",deadline:"Public Level 1 form · no closing date stated",tags:["Education","Healthcare","Livelihoods","Environment"],links:[{url:"https://parivartan360.in/",label:"Parivartan360 Level 1 form"},{url:"https://parivartan360.in/faqs/",label:"Official due-diligence process"}]}
 ];
}
function caseConditionalRoutes(){
 return [
  {name:"DDRS — Deendayal Divyangjan Rehabilitation Scheme",funder:"Department of Empowerment of Persons with Disabilities · Government of India",summary:"The e-Anudaan portal currently states that DDRS proposals for FY 2026-27 may be submitted. The scheme supports structured rehabilitation programmes for persons with disabilities; it is not a general-purpose grant.",reason:"The Trust Deed includes disability and care-related objects, but the submitted documents do not show an established disability rehabilitation programme, specialised facilities/staff or beneficiary outcomes. The required NGO Darpan Unique ID was not supplied. DDRS requires at least two years of registration, resources/facilities and experience for the proposed programme, plus NGO Darpan registration.",links:[{url:"https://grants.depwd.gov.in/",label:"e-Anudaan · FY 2026-27 portal"},{url:"https://depwd.gov.in/en/ddrs/",label:"Official DDRS guidelines and FAQ"}]},
  {name:"ADIP — Assistive Devices / Aids and Appliances",funder:"Department of Empowerment of Persons with Disabilities · Government of India",summary:"The e-Anudaan portal currently lists ADIP proposals as open for FY 2026-27. Eligible implementing agencies help deliver assistive devices to persons with benchmark disabilities.",reason:"No Darpan ID, disability-aids programme history, technical delivery partner, beneficiary pipeline or relevant outcome reports were supplied. The Trust Deed’s disability-related objects alone do not prove implementing-agency readiness.",links:[{url:"https://grants.depwd.gov.in/",label:"e-Anudaan · FY 2026-27 portal"},{url:"https://depwd.gov.in/en/adip-scheme/",label:"Official ADIP scheme"}]},
  {name:"Bajaj Water Conservation Project — prospective NGO partner",funder:"Bajaj Auto Limited · CSR",summary:"An opportunity monitor reported a rolling search for a partner NGO for additional water-conservation work, but the official CSR link returned an error during this check. No amount, deadline, eligibility rules or formal application form could be confirmed.",reason:"Environment is an explicit Trust Deed object, but no delivered watershed/water-conservation project, active field location near Bajaj operations or specialist implementation team was evidenced. Treat this as an unverified routing enquiry—not confirmed open funding.",links:[{url:"https://patvaar.com/grants/7",label:"Third-party listing · verify with funder"}]}
 ];
}
function caseExcludedRfps(){
 return [
  {name:"YES Sashakt — Integrated Rural Livelihoods (Palghar)",funder:"YES Foundation",detail:"₹2 crore for FY 2026-27 · Wada/Vikramgad, Palghar · deadline 7 Dec 2026, 10:00 IST",reason:"The RFP requires 5 years’ proven rural livelihoods/agriculture/FPO/enterprise experience; at least two large-scale relevant programmes; 5–10 FIG/FPOs; PVTG/tribal work; 3 years’ presence in Palghar; more than 5 permanent staff; and annual grants above ₹5 crore in each of FY 2022-23, FY 2023-24 and FY 2024-25. The uploaded pack does not evidence these mandatory conditions.",url:"https://www.yesfoundation.in/pdf/rfp-for-yes-sashakt-palghar.pdf"},
  {name:"YES Sashakt Kendra — skills centre (Haveri)",funder:"YES Foundation",detail:"Up to ₹70 lakh for FY 2026-27 · Ranebennur, Haveri, Karnataka · deadline 7 Dec 2026, 10:00 IST",reason:"Requires 5 years’ skill/livelihood experience; 3 years’ presence in Haveri; at least 1,000 trainees in the last 3 years with placement/self-employment evidence; more than 5 permanent employees; and annual grants of at least ₹5 crore in each of FY 2022-23, FY 2023-24 and FY 2024-25. None of the Haveri operating/trainee/staff/placement evidence is in the supplied pack.",url:"https://www.yesfoundation.in/pdf/rfp-for-yes-sashakt-kendra-haveri.pdf"},
  {name:"YES Sashakt Accelerator — incubation partner",funder:"YES Foundation",detail:"₹1.5 crore for FY 2026-27 · deadline 7 Dec 2026, 10:00 IST",reason:"The RFP is specifically for leading eligible academic institutions and incubators to run a rural-technology startup accelerator. The applicant’s trust deed and uploaded accounts do not evidence an established university/incubator or startup-acceleration track record.",url:"https://www.yesfoundation.in/pdf/incubation-partnership-rfp.pdf"},
  {name:"Azim Premji Foundation — Social Startups Programme",funder:"Azim Premji Foundation",detail:"Apply by 31 Dec 2026 · seeding support for first-time individual founders",reason:"This currently open programme is for a development-sector professional to establish a new civil-society organisation; it requires the applicant to have no existing registered organisation. The existing Trust cannot apply as the applicant under this programme. A separately eligible individual founder would need to be assessed under the published age, degree, experience and relocation conditions.",url:"https://azimpremjifoundation.org/who-we-are/how-we-are-organised/grants/social-startups-programme/"},
  {name:"Paul Hamlyn Foundation — India Fund",funder:"Paul Hamlyn Foundation",detail:"Rolling call · ₹10–40 lakh shown by the opportunity monitor · Jharkhand among listed priority states",reason:"The published opportunity requires FCRA registration. This Trust has declared that it has no FCRA registration or prior permission, so the foreign-funded route is excluded completely.",url:"https://patvaar.com/grants/2"}
 ];
}
function renderRkRungtaReview(){
 const routes=caseOpenRoutes(),conditional=caseConditionalRoutes(),excluded=caseExcludedRfps();
 const routeHtml=routes.map(caseRouteCard).join("");
 const conditionalHtml=conditional.map(caseConditionalCard).join("");
 const excludedHtml=excluded.map(x=>'<article class="pm-result-card"><div class="pm-card-top"><div><span class="pm-status watch">Open RFP · not a suitable match on current documents</span><h4 style="margin-top:7px">'+esc(x.name)+'</h4><p>'+esc(x.funder)+' · '+esc(x.detail)+'</p></div><span class="pm-score">Not matched</span></div><p>'+esc(x.reason)+'</p><div class="pm-card-links"><a href="'+esc(x.url)+'" target="_blank" rel="noopener">Open original RFP ↗</a></div></article>').join("");
 return '<div class="pm-gap"><b>Case assessment:</b> The trust has 12AB documentation through AY 2026-27 and a trust deed with broad charitable objects. The current 80G order, CSR-1, NGO Darpan, newer audits and delivery evidence are not established by this upload. No currently open, dated RFP in the loaded feed passes all mandatory project, geography and capacity gates for this Trust. The routes below are domestic and do not require FCRA as a foreign-contribution route.</div>'+
 '<h4 class="pm-subhead">01 · Domestic grant / CSR routes available to approach now</h4><div class="pm-result-grid">'+routeHtml+'</div>'+
 '<h4 class="pm-subhead">02 · Conditional schemes / partner leads — prerequisites or verification missing</h4><div class="pm-result-grid">'+conditionalHtml+'</div>'+
 '<h4 class="pm-subhead">03 · Live calls and funding routes screened out by eligibility gates</h4><div class="pm-result-grid">'+excludedHtml+'</div>'+
 '<p class="pm-legal-note">No FCRA-based foreign grants are included. “Route available” means the official registration / due-diligence / enquiry page can be approached; it does not mean money is currently reserved for this NGO. Amounts and dates shown on excluded RFPs are programme ceilings/budgets, not funds available to this Trust.</p>';
}

function renderMatch(p){
 const channels=matchChannels(p),rfps=matchedRfps(p),gaps=gapNotes(p),fcra=includeFCRA(p);
 const host=$("pmResults");host.hidden=false;
 const liveCount=channels.filter(x=>["ongoing","partner"].includes(x.c.intake_status)).length;
 const intlCount=channels.filter(x=>x.c.geography==="International").length;
 const rfpHtml= p.presetId==="rk-rungta" ? '<div class="pm-empty">এই Trust-এর নথি ও বাধ্যতামূলক RFP criteria মিলিয়ে বর্তমানে কোনও নির্দিষ্ট deadline-সহ, documented eligibility পূরণ করা open RFP পাওয়া যায়নি। বর্তমান open কিন্তু অযোগ্য RFP-গুলো নিচের “screened out” অংশে কারণসহ দেখানো হয়েছে।</div>' : rfps.length?rfps.map(cardRfp).join(""):'<div class="pm-empty">আপনার বর্তমান প্রোফাইলের সঙ্গে মেলা, নির্দিষ্ট deadline-সহ এবং primary source-এ যাচাইযোগ্য কোনো open RFP এই ডেটাসেটে পাওয়া যায়নি। Unverified RSS/social leads-কে এখানে apply-now সুযোগ হিসেবে দেখানো হচ্ছে না।</div>';
 const channelHtml=p.presetId==="rk-rungta"?"<div class='pm-empty'>এই ক্লায়েন্টের জন্য আলাদা করে যাচাই করা route-গুলি উপরের অংশে দেখানো হয়েছে; পুনরাবৃত্তি এড়াতে নিচে আবার দেখানো হয়নি।</div>":channels.length?channels.map(cardChannel).join(""):'<div class="pm-empty">এই উত্তরগুলোর ভিত্তিতে পর্যাপ্ত থিম-ভিত্তিক proposal channel মেলেনি। থিম, জেলা/রাজ্য ও experience আরও নির্দিষ্ট করে দিন।</div>';
 const intlNote=fcra?'<div class="pm-gap">FCRA eligibility declared: international partnership/grant routes are included. Before accepting any foreign contribution, verify valid registration or project/donor-specific prior permission and the current account/reporting requirements with the official FCRA portal.</div>':'<div class="pm-gap">International grant routes are hidden because active FCRA registration or valid project-specific prior permission has not been declared. Domestic Indian CSR routes remain available. Some paid procurement/service contracts may be governed differently and need separate legal review.</div>';
 const html='<div class="pm-results-head"><div><h3 style="margin:0;color:#eff8ff;font-size:15px">Your proposal matches</h3><div class="tiny">Results ranked against themes, geography, registration readiness and programme fit.</div></div><div class="pm-actions"><button class="pm-secondary" type="button" id="pmCopyReport">Copy report</button><button class="pm-secondary" type="button" id="pmDownloadReport">Download profile + matches</button></div></div>'+
 '<div class="pm-side-stat"><div><b>'+rfps.length+'</b><span>Current dated RFP matches</span></div><div><b>'+channels.length+'</b><span>Relevant proposal routes</span></div><div><b>'+liveCount+'</b><span>Portal / partner routes</span></div><div><b>'+intlCount+'</b><span>International routes shown</span></div></div>'+
 intlNote+
 (p.presetId==="rk-rungta"?renderRkRungtaReview():"")+
 (gaps.length?'<div class="pm-gap"><b>Readiness gaps to address</b><br>'+gaps.map(esc).join("<br>")+'</div>':'<div class="pm-gap">Your self-declared document checklist is complete. Funders will still conduct their own due diligence.</div>')+
 (p.presetId==="rk-rungta"?"":'<h4 class="pm-subhead">01 · Best-fit open RFPs only</h4><div class="pm-result-grid">'+rfpHtml+'</div><h4 class="pm-subhead">02 · Best-fit national / international proposal routes</h4><div class="pm-result-grid">'+channelHtml+'</div>')+
 '<p class="pm-legal-note">Matching is a screening aid, not funding approval or a legal eligibility certificate. A portal can be open while a particular programme is not accepting proposals; periodic and enquiry-only routes are labelled accordingly. Recheck funder rules and the original notice before submission.</p>';
 host.innerHTML=html;
 const report={generated_at:new Date().toISOString(),profile:p,source_review_date:"2026-11-30",matches:{rfps:rfps.map(x=>({funder:x.r.funder,programme:x.r.programme,deadline:x.r.deadline,source_url:x.r.source_url,score:x.fit.score,reasons:x.fit.themes})),proposal_channels:channels.map(x=>({name:x.c.name,organisation:x.c.organisation,geography:x.c.geography,status:x.c.status_label,source_url:x.c.primary_url,score:x.fit.score,reasons:x.fit.reasons})),case_specific_routes:p.presetId==="rk-rungta"?caseOpenRoutes():[],conditional_schemes:p.presetId==="rk-rungta"?caseConditionalRoutes():[],screened_out_live_calls:p.presetId==="rk-rungta"?caseExcludedRfps():[]},readiness_gaps:gaps};
 profileCache=report;
 $("pmCopyReport").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(JSON.stringify(report,null,2));alert("Matching report copied.");}catch(e){alert("Copy was not available in this browser. Use Download instead.");}});
 $("pmDownloadReport").addEventListener("click",()=>downloadJSON(report,"ngo-proposal-mapping-report.json"));
 host.scrollIntoView({behavior:"smooth",block:"start"});
}
function downloadJSON(obj,name){
 const blob=new Blob([JSON.stringify(obj,null,2)],{type:"application/json"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}
async function init(){
 addChoices("pmThemeChoices",THEMES,"pmTheme");
 addChoices("pmBeneficiaryChoices",BENEFICIARIES,"pmBeneficiary");
 $("pmDocUpload").addEventListener("change",e=>{attachments=[...e.target.files];$("pmUploadedList").textContent=attachments.length?attachments.map(x=>x.name+" ("+Math.round(x.size/1024)+" KB)").join(" · "):"No supporting files selected.";});
 $("pmProfileUpload").addEventListener("change",e=>{const f=e.target.files[0];if(f){activePresetId=null;importProfile(f);}e.target.value="";});
 $("pmLoadRkRungta").addEventListener("click",()=>loadRkRungtaProfile());

 $("pmDownloadTemplate").addEventListener("click",()=>downloadJSON({orgName:"Example NGO",legalForm:"society",registeredIndia:"yes",registrationYear:2018,pan:"yes",section12a:"yes",section80g:"yes",csr1:"yes",darpan:"yes",audits:"yes",fcraStatus:"none",experience:5,projects:12,annualBudget:5000000,projectBudget:2500000,duration:12,states:["West Bengal"],districts:["South 24 Parganas"],themes:["Healthcare & nutrition","Education & skills"],beneficiaries:["Women & girls","Children"],fundingType:"both",documents:{registration:true,pan:true,section12a:true,section80g:true,csr1:true,audits:true,darpan:true,fcra:false}},"ngo-profile-template.json"));
 $("proposalMappingForm").addEventListener("submit",e=>{e.preventDefault();const p=getProfile();if(!p.orgName){alert("Please enter the NGO name.");return;}if(!p.themes.length){alert("Select at least one thematic area.");return;}if(p.fcraStatus==="registered"&&p.fcraExpiry&&p.fcraExpiry<todayIST()){p.fcraStatus="expired";}renderMatch(p);});
 $("pmOrgName").addEventListener("input",()=>{if(clean($("pmOrgName").value)!=="R K RUNGTA CHARITABLE TRUST"){activePresetId=null;const note=$("pmRkThemeEvidenceNote");if(note)note.hidden=true;}});
 $("pmReset").addEventListener("click",()=>{if(!confirm("Clear all questionnaire answers and selected files?"))return;activePresetId=null;$("proposalMappingForm").reset();attachments=[];$("pmUploadedList").textContent="No supporting files selected.";$("pmResults").hidden=true;const note=$("pmRkThemeEvidenceNote");if(note)note.hidden=true;});
 try{
  const [a,b]=await Promise.all([fetch("proposal_channels.json",{cache:"no-store"}),fetch("data.json",{cache:"no-store"})]);
  if(!a.ok||!b.ok)throw new Error("One or more dashboard datasets are unavailable.");
  const pa=await a.json(),pb=await b.json();channelData=Array.isArray(pa.channels)?pa.channels:[];feedData=Array.isArray(pb.records)?pb.records:[];
  $("pmDatasetStatus").textContent="Matching library loaded · "+channelData.length+" proposal routes · "+feedData.length+" funding feed records · as of "+(pa.as_of||"latest data file");
  loadRkRungtaProfile({scroll:false});
 }catch(err){$("pmDatasetStatus").textContent="Matching library unavailable: "+err.message;}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();

// Refresh the matching library when the main dashboard fetches a newer public snapshot.
// The visitor's current NGO form values are preserved.
window.addEventListener("dashboard-snapshots-updated",async()=>{
 try{
  const stamp=Date.now();
  const [a,b]=await Promise.all([
   fetch("proposal_channels.json?ts="+stamp,{cache:"no-store"}),
   fetch("data.json?ts="+stamp,{cache:"no-store"})
  ]);
  if(!a.ok||!b.ok)throw new Error("One or more dashboard datasets are unavailable.");
  const pa=await a.json(),pb=await b.json();
  channelData=Array.isArray(pa.channels)?pa.channels:[];
  feedData=Array.isArray(pb.records)?pb.records:[];
  $("pmDatasetStatus").textContent="Matching library refreshed · "+channelData.length+" proposal routes · "+feedData.length+" funding feed records · as of "+(pa.as_of||"latest data file");
  if($("pmResults")&&!$("pmResults").hidden)renderMatch(getProfile());
 }catch(err){
  console.warn("Proposal Mapping background refresh failed:",err);
 }
});
})();
