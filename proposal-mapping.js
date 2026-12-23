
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
let channelData=[],feedData=[],attachments=[],profileCache=null,latestMatchSnapshot=null;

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
  fundingType:val("pmFundingType"),projectTitle:val("pmProjectTitle"),projectSummary:val("pmProjectSummary"),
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
 const ref=window.AshrujitIntelligence.platformReferenceId(r),detail=window.AshrujitIntelligence.detailHref(r,"funding");
 return '<article class="pm-result-card"><div class="pm-card-top"><div><span class="pm-status live">NGO-Matched Opportunity · verify before applying</span><h4 style="margin-top:7px">'+esc(window.AshrujitIntelligence.publicText(r.programme||r.funder))+'</h4><p>'+esc(window.AshrujitIntelligence.publicText(r.funder))+' · '+esc(window.AshrujitIntelligence.publicText(r.geography||r.country))+'</p></div><span class="pm-score">'+f.score+' match</span></div><div class="pm-legal-note">Discovered by Ashrujit CSR Intelligence · Platform reference ID '+esc(ref)+'</div><p>'+esc(window.AshrujitIntelligence.publicText(r.purpose||r.theme))+'</p><div class="pm-reasons"><span>'+esc(window.AshrujitIntelligence.publicText(f.themes.join(", ")))+'</span><span>Deadline: '+esc(r.deadline||"Not confirmed")+'</span><span>'+esc(r.amount||"Amount not disclosed")+'</span></div><p class="pm-legal-note">Evidence status: '+esc(window.AshrujitIntelligence.classification(r))+' · '+esc(window.AshrujitIntelligence.publicText(r.confidence||"Verify the recorded evidence before applying."))+'</p><div class="pm-card-links"><a href="'+esc(detail)+'">Open CSR Opportunity Intelligence →</a></div></article>';
}

function renderMatch(p){
 const channels=matchChannels(p),rfps=matchedRfps(p),gaps=gapNotes(p),fcra=includeFCRA(p);
 const host=$("pmResults");host.hidden=false;
 const liveCount=channels.filter(x=>["ongoing","partner"].includes(x.c.intake_status)).length;
 const intlCount=channels.filter(x=>x.c.geography==="International").length;
 latestMatchSnapshot={generated_at:new Date().toISOString(),profile:{orgName:p.orgName,projectTitle:p.projectTitle,projectSummary:p.projectSummary,projectBudget:p.projectBudget,duration:p.duration,states:p.states,districts:p.districts,themes:p.themes,beneficiaries:p.beneficiaries,fundingType:p.fundingType,fcraStatus:p.fcraStatus,fcraExpiry:p.fcraExpiry,priorPermissionActive:p.priorPermissionActive},rfps:rfps.map((x,i)=>({id:"rfp-"+i,kind:"rfp",record:x.r,fit:x.fit})),channels:channels.map((x,i)=>({id:"channel-"+(x.c.id||i),kind:"channel",record:x.c,fit:x.fit}))};
 window.getProposalMatchSnapshot=function(){return latestMatchSnapshot;};
 const rfpHtml=rfps.length?rfps.map(cardRfp).join(""):'<div class="pm-empty">আপনার বর্তমান profile-এর সঙ্গে মেলা, নির্দিষ্ট deadline-সহ এবং primary source-এ যাচাইযোগ্য কোনো open RFP এই dataset-এ পাওয়া যায়নি। Unverified RSS leads-কে apply-now সুযোগ হিসেবে দেখানো হচ্ছে না।</div>';
 const channelHtml=channels.length?channels.map(cardChannel).join(""):'<div class="pm-empty">এই উত্তরগুলোর ভিত্তিতে পর্যাপ্ত theme-based proposal channel মেলেনি। Theme, geography ও experience আরও নির্দিষ্ট করুন।</div>';
 const intlNote=fcra?'<div class="pm-gap">FCRA eligibility declared: international grant routes are included. Verify valid registration or project/donor-specific prior permission with the official FCRA portal before accepting foreign contribution.</div>':'<div class="pm-gap">International grant routes are hidden because active FCRA registration or valid project-specific prior permission has not been declared. Domestic Indian CSR routes remain available.</div>';
 host.innerHTML='<div class="pm-results-head"><div><h3 style="margin:0;color:#eff8ff;font-size:15px">Your proposal matches</h3><div class="tiny">Rules-based eligibility screening · AI semantic ranking is a separate layer below.</div></div><div class="pm-actions"><button class="pm-secondary" type="button" id="pmCopyReport">Copy report</button><button class="pm-secondary" type="button" id="pmDownloadReport">Download profile + matches</button></div></div>'+
 '<div class="pm-side-stat"><div><b>'+rfps.length+'</b><span>Current dated RFP matches</span></div><div><b>'+channels.length+'</b><span>Relevant proposal routes</span></div><div><b>'+liveCount+'</b><span>Portal / partner routes</span></div><div><b>'+intlCount+'</b><span>International routes shown</span></div></div>'+intlNote+
 (gaps.length?'<div class="pm-gap"><b>Readiness gaps to address</b><br>'+gaps.map(esc).join("<br>")+'</div>':'<div class="pm-gap">Your self-declared document checklist is complete. Funders will still conduct their own due diligence.</div>')+
 '<h4 class="pm-subhead">01 · Best-fit open RFPs only</h4><div class="pm-result-grid">'+rfpHtml+'</div><h4 class="pm-subhead">02 · Best-fit national / international proposal routes</h4><div class="pm-result-grid">'+channelHtml+'</div>'+
 '<p class="pm-legal-note">Matching is a screening aid, not funding approval or a legal eligibility certificate. Recheck the original notice before submission.</p>';
 const report={generated_at:new Date().toISOString(),source_review_date:"2026-11-30",profile:p,matches:{rfps:rfps.map(x=>({funder:x.r.funder,programme:x.r.programme,deadline:x.r.deadline,source_url:x.r.source_url,score:x.fit.score,reasons:x.fit.themes})),proposal_channels:channels.map(x=>({name:x.c.name,organisation:x.c.organisation,geography:x.c.geography,status:x.c.status_label,source_url:x.c.primary_url,score:x.fit.score,reasons:x.fit.reasons}))},readiness_gaps:gaps};
 profileCache=report;
 $("pmCopyReport").addEventListener("click",async function(){try{await navigator.clipboard.writeText(JSON.stringify(report,null,2));alert("Matching report copied.");}catch(e){alert("Copy was not available. Use Download instead.");}});
 $("pmDownloadReport").addEventListener("click",function(){downloadJSON(report,"ngo-proposal-mapping-report.json");});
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
 $("pmProfileUpload").addEventListener("change",e=>{const f=e.target.files[0];if(f){importProfile(f);}e.target.value="";});
 $("pmDownloadTemplate").addEventListener("click",()=>downloadJSON({orgName:"Example NGO",legalForm:"society",registeredIndia:"yes",registrationYear:2018,pan:"yes",section12a:"yes",section80g:"yes",csr1:"yes",darpan:"yes",audits:"yes",fcraStatus:"none",experience:5,projects:12,annualBudget:5000000,projectBudget:2500000,duration:12,states:["West Bengal"],districts:["South 24 Parganas"],themes:["Healthcare & nutrition","Education & skills"],beneficiaries:["Women & girls","Children"],fundingType:"both",documents:{registration:true,pan:true,section12a:true,section80g:true,csr1:true,audits:true,darpan:true,fcra:false}},"ngo-profile-template.json"));
 $("proposalMappingForm").addEventListener("submit",e=>{e.preventDefault();const p=getProfile();if(!p.orgName){alert("Please enter the NGO name.");return;}if(!p.themes.length){alert("Select at least one thematic area.");return;}if(p.fcraStatus==="registered"&&p.fcraExpiry&&p.fcraExpiry<todayIST()){p.fcraStatus="expired";}renderMatch(p);});
 $("pmReset").addEventListener("click",()=>{if(!confirm("Clear all questionnaire answers and selected files?"))return;$("proposalMappingForm").reset();attachments=[];$("pmUploadedList").textContent="No supporting files selected.";$("pmResults").hidden=true;});
 try{
  const [a,b]=await Promise.all([fetch("proposal_channels.json",{cache:"no-store"}),fetch("data.json",{cache:"no-store"})]);
  if(!a.ok||!b.ok)throw new Error("One or more dashboard datasets are unavailable.");
  const pa=await a.json(),pb=await b.json();channelData=Array.isArray(pa.channels)?pa.channels:[];feedData=Array.isArray(pb.records)?pb.records:[];
  $("pmDatasetStatus").textContent="Matching library loaded · "+channelData.length+" proposal routes · "+feedData.length+" funding feed records · as of "+(pa.as_of||"latest data file");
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
