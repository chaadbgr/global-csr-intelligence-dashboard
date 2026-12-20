(function(){
"use strict";
const API="https://ashrujit-csr-intelligence-api.chaadbonik.workers.dev",KEY="csr_user_session";
let cfg={registration_enabled:false,google_login_enabled:false},challengeId="",mode="register",stage="identity",busy=false,user=null,googleReady=false,googleNonceValue="",googleNonceMode="",googleNonceIssuedAt=0,googleSubmitting=false,googleLoadPromise=null,googleLoadingMode="",googleScriptPromise=null;
const $=id=>document.getElementById(id),token=()=>sessionStorage.getItem(KEY)||sessionStorage.getItem("ashrujit_ai_admin_token")||"";
function node(tag,attrs,html){const n=document.createElement(tag);Object.entries(attrs||{}).forEach(([k,v])=>n.setAttribute(k,v));if(html)n.innerHTML=html;return n;}
function api(path,body,method,auth){
 const headers={"Content-Type":"application/json"};if(auth!==false&&token())headers.Authorization="Bearer "+token();
 return fetch(API+path,{method:method||"POST",headers:headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store"}).then(async r=>{const d=await r.json().catch(()=>({error:"Invalid server response."}));if(!r.ok)throw new Error(d.error||("HTTP "+r.status));return d;});
}
function inject(){
 const style=node("style",{},'');
 style.textContent='#csrAuthTop{position:sticky;top:0;z-index:9990;display:flex;justify-content:flex-end;align-items:center;gap:9px;padding:7px 18px;background:#081523;border-bottom:1px solid #24445f;color:#b7cedd;font:12px/1.4 Inter,system-ui,Arial}#csrAuthTop strong{color:#65e0d7}#csrAuthTop button,.csr-auth-btn{cursor:pointer;border:1px solid #31627e;border-radius:7px;background:#103047;color:#eaf8ff;padding:7px 12px;font:inherit}#csrAuthTop button:hover,.csr-auth-btn:hover{border-color:#5ce1e6;color:#5ce1e6}#csrGoogleOnly{padding:8px 0 4px;text-align:center}#csrGoogleButton{display:flex;justify-content:center;min-height:44px}#csrGoogleButton[hidden]{display:none!important}#csrAuthOverlay{position:fixed;inset:0;z-index:10010;background:rgba(2,8,16,.82);backdrop-filter:blur(9px);display:none;align-items:center;justify-content:center;padding:18px}#csrAuthOverlay.open{display:flex}.csr-auth-card{width:min(480px,100%);background:#0b1a2b;border:1px solid #2c5872;border-radius:16px;padding:22px;box-shadow:0 22px 90px #000b;color:#e9f5fc;font:14px/1.5 Inter,system-ui,Arial}.csr-auth-card h2{margin:4px 0 7px;font-size:22px}.csr-auth-card p{color:#a8bfce;font-size:12px}.csr-auth-tabs{display:flex;gap:8px;margin:14px 0}.csr-auth-tabs button{flex:1;cursor:pointer;padding:9px;border:1px solid #24445f;border-radius:8px;background:#10243a;color:#c7d7e1}.csr-auth-tabs button.active{border-color:#5ce1e6;color:#5ce1e6}.csr-auth-card label{display:block;margin:11px 0 5px;color:#c7d8e4;font-size:12px}.csr-auth-card input{width:100%;padding:11px 12px;border-radius:8px;border:1px solid #31516a;background:#061321;color:#f1f8fc;font:14px Inter,system-ui,Arial;box-sizing:border-box}.csr-auth-card input:focus{outline:2px solid #5ce1e6;outline-offset:1px}.csr-auth-actions{display:flex;gap:8px;margin-top:16px}.csr-auth-actions button{flex:1}.csr-auth-primary{background:#0c5557!important;border-color:#2aa4a1!important}.csr-auth-secondary{background:#10243a!important}.csr-auth-close{float:right;background:none!important;border:0!important;color:#9eb2c1!important;font-size:20px;padding:0 4px!important}.csr-auth-msg{margin-top:12px;padding:10px;border:1px solid #26475e;border-radius:8px;background:#0a2032;color:#a9c8dc;font-size:12px;white-space:pre-line}.csr-auth-msg.error{border-color:#81504d;color:#ffc1b7}.csr-auth-msg.success{border-color:#25684e;color:#9cf0bf}.csr-auth-foot{margin-top:12px;color:#7893a8;font-size:10px}.csr-auth-code-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.csr-auth-code-grid input{text-align:center;letter-spacing:4px;font-size:18px}@media(max-width:520px){#csrAuthTop{padding:7px 10px}.csr-auth-card{padding:17px}.csr-auth-code-grid{grid-template-columns:1fr}}';
 document.head.append(style);
 const bar=node("div",{id:"csrAuthTop"},'<span id="csrAuthStatus">Preview mode · verified account required for feature use</span><button type="button" id="csrAuthOpen">Register / Login</button><button type="button" id="csrAuthLogout" style="display:none">Logout</button>');
 document.body.prepend(bar);
 const overlay=node("div",{id:"csrAuthOverlay","aria-modal":"true","role":"dialog","aria-labelledby":"csrAuthTitle"},'');
 overlay.innerHTML="<div class=\"csr-auth-card\"><button type=\"button\" class=\"csr-auth-close\" id=\"csrAuthClose\" aria-label=\"Close\">×</button><div style=\"font-size:10px;letter-spacing:2px;color:#5ce1e6;text-transform:uppercase\">Ashrujit Advisory · Member Access</div><h2 id=\"csrAuthTitle\">Create your account</h2><p id=\"csrAuthIntro\">Register with the required profile details before signing in.</p><div class=\"csr-auth-tabs\" id=\"csrAuthTabs\"><button type=\"button\" id=\"csrAuthRegister\" class=\"active\">Register</button><button type=\"button\" id=\"csrAuthLogin\">Login</button></div><div id=\"csrAuthIdentity\"><label for=\"csrAuthEmail\">Email address</label><input id=\"csrAuthEmail\" type=\"email\" autocomplete=\"email\" maxlength=\"254\" placeholder=\"name@example.com\"><label for=\"csrAuthPhone\" id=\"csrAuthPhoneLabel\">Mobile number</label><input id=\"csrAuthPhone\" type=\"tel\" autocomplete=\"tel\" inputmode=\"tel\" maxlength=\"18\" placeholder=\"+91 98765 43210\"></div><div id=\"csrProfileFields\"><label for=\"csrAuthFullName\">Full name</label><input id=\"csrAuthFullName\" type=\"text\" autocomplete=\"name\" maxlength=\"160\" placeholder=\"Your full name\"><label for=\"csrAuthProfilePhone\">Mobile number</label><input id=\"csrAuthProfilePhone\" type=\"tel\" autocomplete=\"tel\" inputmode=\"tel\" maxlength=\"18\" placeholder=\"+91 98765 43210\"><label for=\"csrAuthCity\">City</label><input id=\"csrAuthCity\" type=\"text\" autocomplete=\"address-level2\" maxlength=\"120\" placeholder=\"City\"><label for=\"csrAuthState\">State</label><input id=\"csrAuthState\" type=\"text\" autocomplete=\"address-level1\" maxlength=\"120\" placeholder=\"State\"><label for=\"csrAuthCountry\">Country</label><input id=\"csrAuthCountry\" type=\"text\" autocomplete=\"country-name\" maxlength=\"120\" placeholder=\"Country\"></div><div id=\"csrGoogleOnly\" hidden><p id=\"csrGoogleInstructions\">Complete all required details, then continue with Google to register.</p><div id=\"csrGoogleButton\" hidden></div></div><div id=\"csrAuthVerify\" hidden><div class=\"csr-auth-code-grid\"><div><label for=\"csrAuthEmailOtp\">Email OTP</label><input id=\"csrAuthEmailOtp\" type=\"text\" inputmode=\"numeric\" autocomplete=\"one-time-code\" maxlength=\"6\" placeholder=\"6-digit code\"></div><div><label for=\"csrAuthPhoneOtp\">Mobile OTP</label><input id=\"csrAuthPhoneOtp\" type=\"text\" inputmode=\"numeric\" maxlength=\"6\" placeholder=\"6-digit code\"></div></div><p id=\"csrAuthTarget\" style=\"margin-top:10px\"></p></div><div class=\"csr-auth-actions\"><button class=\"csr-auth-btn csr-auth-primary\" id=\"csrAuthMain\" type=\"button\">Send both OTP codes</button><button class=\"csr-auth-btn csr-auth-secondary\" id=\"csrAuthBack\" type=\"button\" hidden>Change details</button></div><div class=\"csr-auth-msg\" id=\"csrAuthMessage\" aria-live=\"polite\">Checking secure sign-in availability…</div><div class=\"csr-auth-foot\">Never share an OTP with anyone. Google Login is available after registration is complete.</div></div>";;
 document.body.append(overlay);
}
function msg(text,kind){const n=$("csrAuthMessage");n.textContent=text;n.className="csr-auth-msg"+(kind?" "+kind:"");}
function profileFields(){
 return {full_name:$("csrAuthFullName").value.trim(),phone:$("csrAuthProfilePhone").value.trim(),city:$("csrAuthCity").value.trim(),state:$("csrAuthState").value.trim(),country:$("csrAuthCountry").value.trim()};
}
function profileReady(){
 const p=profileFields(),digits=p.phone.replace(/\D/g,"");
 return p.full_name.length>=2&&digits.length>=8&&digits.length<=15&&!!p.city&&!!p.state&&!!p.country;
}
function profileFilled(){
 const p=profileFields();
 return !!p.full_name&&!!p.phone&&!!p.city&&!!p.state&&!!p.country;
}
function syncGoogleRegistrationButton(){
 const b=$("csrGoogleButton");
 if(b)b.hidden=!!(!googleReady||googleSubmitting||cfg.google_login_enabled&&mode==="register"&&!profileFilled());
}
function refreshBar(){
 const status=$("csrAuthStatus"),open=$("csrAuthOpen"),logout=$("csrAuthLogout");
 if(user){status.textContent=user.is_admin?"Site administrator · existing secure session":user.provider==="google"?"Signed in with Google · "+user.email:"Signed in · "+user.email+" · email + mobile verified";open.textContent=user.is_admin?"Admin session":"Account verified";logout.style.display="inline-block";}
 else{status.textContent=cfg.google_login_enabled?"Register first, then use Google Login":"Preview mode · verified account required for feature use";open.textContent="Register / Login";logout.style.display="none";}
 document.documentElement.dataset.csrAuthenticated=user?"true":"false";
 window.dispatchEvent(new CustomEvent("csr-auth-state",{detail:{authenticated:!!user,user:user}}));
}
function open(nextMode){
 mode=nextMode||mode||"register";stage="identity";challengeId="";
 $("csrAuthOverlay").classList.add("open");
 const useGoogle=!!cfg.google_login_enabled,isRegister=mode==="register";
 $("csrAuthTitle").textContent=useGoogle?(isRegister?"Register with Google":"Google Login"):isRegister?"Create your account":"Member login";
 $("csrAuthIntro").textContent=useGoogle?(isRegister?"Enter the required profile details before continuing with Google.":"Sign in with the Google account you registered earlier."):"Sign in securely to access your private workspace.";
 $("csrAuthEmailOtp").value="";$("csrAuthPhoneOtp").value="";
 $("csrAuthTabs").hidden=false;$("csrAuthRegister").classList.toggle("active",isRegister);$("csrAuthLogin").classList.toggle("active",!isRegister);
 $("csrGoogleOnly").hidden=!useGoogle;$("csrAuthIdentity").hidden=useGoogle;$("csrProfileFields").hidden=!isRegister;
 $("csrAuthPhone").hidden=isRegister;$("csrAuthPhoneLabel").hidden=isRegister;
 $("csrAuthEmail").required=!useGoogle;$("csrAuthPhone").required=!useGoogle&&!isRegister;
 ["csrAuthFullName","csrAuthProfilePhone","csrAuthCity","csrAuthState","csrAuthCountry"].forEach(id=>$(id).required=isRegister);
 $("csrAuthMain").hidden=useGoogle;$("csrAuthVerify").hidden=true;$("csrAuthBack").hidden=true;
 if(useGoogle){
   $("csrGoogleInstructions").textContent=isRegister?"Enter all five required details. Mobile number must contain 8–15 digits. Then continue with Google.":"Google Login works only for an account that has already completed registration.";
   googleReady=false;googleNonceValue="";googleNonceMode="";googleNonceIssuedAt=0;syncGoogleRegistrationButton();
   msg("Preparing secure Google sign-in…");
   loadGoogleSignIn(mode,true).catch(e=>{if(mode===(isRegister?"register":"login")&&$("csrAuthOverlay").classList.contains("open"))msg(e.message||"Google sign-in could not load. Please refresh the page.","error");});
   return;
 }
 $("csrAuthMain").textContent="Send both OTP codes";
 if(!cfg.registration_enabled){msg("Registration/login is not active yet. The administrator must configure the required authentication services.","error");$("csrAuthMain").disabled=true;}
 else{$("csrAuthMain").disabled=false;msg(isRegister?"Full name, mobile number, city, state, and country are required. Separate email and mobile OTP codes will be sent after you submit.":"Request separate email and mobile OTP codes to sign in.");}
}function close(){$("csrAuthOverlay").classList.remove("open");}
async function busyAction(fn){
 if(busy)return;busy=true;const b=$("csrAuthMain");b.disabled=true;b.textContent="Please wait…";
 try{await fn();}catch(e){msg(e.message||"Request failed.","error");}
 finally{busy=false;b.disabled=!cfg.registration_enabled;b.textContent=stage==="identity"?"Send both OTP codes":"Verify both OTP codes & continue";}
}
async function requestCodes(){
 const email=$("csrAuthEmail").value.trim(),profile=profileFields();
 const phone=mode==="register"?profile.phone:$("csrAuthPhone").value.trim();
 if(mode==="register"&&!profileReady()){msg("Enter your full name, mobile number, city, state, and country before registering.","error");return;}
 await busyAction(async()=>{
  const route=mode==="register"?"/api/auth/register/request":"/api/auth/login/request";
  const body=mode==="register"?{email:email,phone:phone,...profile}:{email:email,phone:phone};
  const d=await api(route,body,"POST",false);
  challengeId=d.challenge_id||"";
  if(!challengeId){stage="identity";msg("If the details match an active account, separate OTP codes will be sent. If no codes arrive, check both details or choose Register.","success");return;}
  stage="verify";$("csrAuthIdentity").hidden=true;$("csrProfileFields").hidden=true;$("csrAuthVerify").hidden=false;$("csrAuthBack").hidden=false;
  $("csrAuthTarget").textContent="Codes requested for "+email+" and "+phone+". They expire in 10 minutes.";
  msg(d.message||"Enter both codes to continue.","success");
 });
}
async function verifyCodes(){
 await busyAction(async()=>{
  if(!challengeId)throw new Error("No valid OTP challenge was created. Request new codes or check your account details.");
  const route=mode==="register"?"/api/auth/register/verify":"/api/auth/login/verify";
  const d=await api(route,{challenge_id:challengeId,email:$("csrAuthEmail").value.trim(),phone:mode==="register"?profileFields().phone:$("csrAuthPhone").value.trim(),email_otp:$("csrAuthEmailOtp").value.trim(),phone_otp:$("csrAuthPhoneOtp").value.trim()},"POST",false);
  if(!d.token||!d.user)throw new Error("The server did not return an authenticated member session.");
  sessionStorage.setItem(KEY,d.token);user=d.user;close();refreshBar();
  window.dispatchEvent(new CustomEvent("csr-auth-ready",{detail:{user:user}}));window.dispatchEvent(new Event("ai-backend-connected"));
 });
}
async function logout(){
 const t=token();if(t){try{await api("/api/auth/logout",{},"POST",true);}catch{}}
 sessionStorage.removeItem(KEY);sessionStorage.removeItem("ashrujit_ai_admin_token");user=null;refreshBar();
}
async function handleGoogleCredential(response,nonceForRequest,modeForRequest){
 if(googleSubmitting)return;
 if(modeForRequest!==mode||!$("csrAuthOverlay").classList.contains("open"))return;
 if(!nonceForRequest||nonceForRequest!==googleNonceValue||modeForRequest!==googleNonceMode){
  msg("This Google button is out of date. Preparing a fresh secure button…","error");
  try{await loadGoogleSignIn(mode,true);}catch(e){msg(e.message||"Google sign-in could not load. Please try again.","error");}
  return;
 }
 if(!response||!response.credential){
  msg("Google did not return a sign-in credential. Preparing a fresh button…","error");
  try{await loadGoogleSignIn(modeForRequest,true);}catch(e){msg(e.message||"Google sign-in could not load. Please try again.","error");}
  return;
 }
 if(modeForRequest==="register"&&!profileReady()){msg("Use a full name, mobile number with 8–15 digits, city, state, and country before registering with Google.","error");return;}
 googleSubmitting=true;googleReady=false;googleNonceValue="";syncGoogleRegistrationButton();
 try{
  msg("Verifying your Google account…");
  const body={credential:response.credential,nonce:nonceForRequest};
  const route=modeForRequest==="register"?"/api/auth/google/register":"/api/auth/google/login";
  if(modeForRequest==="register")Object.assign(body,profileFields());
  const d=await api(route,body,"POST",false);
  if(!d.token||!d.user)throw new Error("The server did not return an authenticated session.");
  sessionStorage.setItem(KEY,d.token);user=d.user;close();refreshBar();
  window.dispatchEvent(new CustomEvent("csr-auth-ready",{detail:{user:user}}));window.dispatchEvent(new Event("ai-backend-connected"));
 }catch(e){
  const reason=e.message||"Google sign-in failed. Please try again.";
  try{
   await loadGoogleSignIn(modeForRequest,true);
   msg(reason+" A fresh Google button is ready. Click it again to continue.","error");
  }catch(refreshError){
   msg(reason+" Refresh the page and try Google Login again.", "error");
  }
 }finally{
  googleSubmitting=false;syncGoogleRegistrationButton();
 }
}
async function loadGoogleSignIn(requestedMode,forceRefresh){
 const signInMode=requestedMode||mode;
 if(!cfg.google_login_enabled||!cfg.google_client_id||!$("csrGoogleButton"))return;
 if(signInMode!==mode||!$("csrAuthOverlay").classList.contains("open"))return;
 if(googleLoadPromise){
  if(googleLoadingMode===signInMode)return googleLoadPromise;
  await googleLoadPromise.catch(()=>{});
  if(signInMode!==mode||!$("csrAuthOverlay").classList.contains("open"))return;
 }
 if(!forceRefresh&&googleReady&&googleNonceMode===signInMode&&Date.now()-googleNonceIssuedAt<5*60*1000)return;
 googleReady=false;syncGoogleRegistrationButton();
 googleLoadingMode=signInMode;
 const pending=(async()=>{
  if(!(window.google&&window.google.accounts&&window.google.accounts.id)){
   if(!googleScriptPromise){
    const scriptPromise=new Promise((resolve,reject)=>{
     const script=document.createElement("script");script.src="https://accounts.google.com/gsi/client";script.async=true;script.defer=true;
     script.onload=()=>resolve();script.onerror=()=>reject(new Error("Google sign-in could not load. Check your connection and refresh the page."));
     document.head.append(script);
    });
    googleScriptPromise=scriptPromise;
   }
   try{await googleScriptPromise;}finally{googleScriptPromise=null;}
  }
  if(!window.google||!window.google.accounts||!window.google.accounts.id)throw new Error("Google sign-in could not load. Please refresh the page.");
  if(signInMode!==mode||!$("csrAuthOverlay").classList.contains("open"))return;
  const nonceResponse=await api("/api/auth/google/nonce",{},"POST",false);
  if(!nonceResponse.nonce)throw new Error("Secure Google sign-in could not start. Please refresh the page.");
  if(signInMode!==mode||!$("csrAuthOverlay").classList.contains("open"))return;
  const nonce=nonceResponse.nonce;
  googleNonceValue=nonce;googleNonceMode=signInMode;googleNonceIssuedAt=Date.now();
  window.google.accounts.id.initialize({client_id:cfg.google_client_id,nonce:nonce,callback:response=>handleGoogleCredential(response,nonce,signInMode),auto_select:false});
  const target=$("csrGoogleButton");target.textContent="";
  window.google.accounts.id.renderButton(target,{type:"standard",theme:"outline",size:"large",text:signInMode==="register"?"continue_with":"signin_with",shape:"rectangular",width:320});
  googleReady=true;syncGoogleRegistrationButton();msg(signInMode==="register"?"Google sign-in is ready. Complete the required details and continue.":"Google Login is ready. Continue with your registered account.");
 })();
 googleLoadPromise=pending;
 try{await pending;}finally{if(googleLoadPromise===pending){googleLoadPromise=null;googleLoadingMode="";}}
}
function gate(){
 const publicDiscoveryFilters="#search,#verificationLevel,#region,#stage,#kind,#noticeClass,#sourceType,#verification,#category,#status,#scope,#onlyIndiaEligible,#funderSearch,#funderType";
 const allowed=target=>!!(target.closest("#csrAuthOverlay")||target.closest("#csrAuthTop")||target.closest("[data-tab-target]")||target.closest("a")||target.closest(publicDiscoveryFilters));
 document.addEventListener("pointerdown",e=>{
  if(user||allowed(e.target))return;const c=e.target.closest("input,select,textarea,button,[role=button]");
  if(!c)return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();open("register");
 },true);
 document.addEventListener("click",e=>{
  if(user||allowed(e.target))return;const c=e.target.closest("input,select,textarea,button,[role=button]");
  if(!c)return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();open("register");
 },true);
 document.addEventListener("submit",e=>{
  if(user||e.target.closest("#csrAuthOverlay"))return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();open("register");
 },true);
 document.addEventListener("focusin",e=>{
  if(user||allowed(e.target))return;const c=e.target.closest("input,select,textarea");
  if(c){c.blur();open("register");}
 },true);
}
async function init(){
 inject();
 $("csrAuthOpen").addEventListener("click",()=>open("register"));$("csrAuthLogout").addEventListener("click",logout);
 $("csrAuthClose").addEventListener("click",close);$("csrAuthRegister").addEventListener("click",()=>open("register"));
 $("csrAuthLogin").addEventListener("click",()=>open("login"));
 ["csrAuthFullName","csrAuthProfilePhone","csrAuthCity","csrAuthState","csrAuthCountry"].forEach(id=>$(id).addEventListener("input",()=>{syncGoogleRegistrationButton();if(mode==="register"&&profileReady()&&googleReady&&Date.now()-googleNonceIssuedAt>=5*60*1000){msg("Refreshing your secure Google button…");loadGoogleSignIn("register",true).catch(e=>msg(e.message||"Google sign-in could not load.","error"));}}));
 $("csrAuthMain").addEventListener("click",()=>stage==="identity"?requestCodes():verifyCodes());
 $("csrAuthBack").addEventListener("click",()=>{stage="identity";challengeId="";$("csrAuthIdentity").hidden=false;$("csrAuthVerify").hidden=true;$("csrAuthBack").hidden=true;$("csrAuthMain").textContent="Send both OTP codes";msg("Update your email or mobile details before requesting new codes.");});
 $("csrAuthOverlay").addEventListener("click",e=>{if(e.target===$("csrAuthOverlay"))close();});gate();
 try{cfg=await api("/api/auth/config",undefined,"GET",false);}catch{cfg={registration_enabled:false,google_login_enabled:false};}
 if(cfg.google_login_enabled&&$("csrAuthOverlay").classList.contains("open"))open(mode);
 const t=token();if(t){try{const d=await api("/api/auth/me",undefined,"GET",true);user=d.user;}catch{sessionStorage.removeItem(KEY);user=null;}}
 refreshBar();$("csrAuthMain").disabled=!cfg.registration_enabled;
}
window.CSRAuth={token:token,open:open,logout:logout,authenticated:()=>!!user,base:()=>API};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();