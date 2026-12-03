(function(){
"use strict";
const API="https://ashrujit-csr-intelligence-api.chaadbonik.workers.dev",KEY="csr_user_session";
let cfg={registration_enabled:false,google_login_enabled:false},challengeId="",mode="register",stage="identity",busy=false,user=null,googleReady=false;
const $=id=>document.getElementById(id),token=()=>sessionStorage.getItem(KEY)||sessionStorage.getItem("ashrujit_ai_admin_token")||"";
function node(tag,attrs,html){const n=document.createElement(tag);Object.entries(attrs||{}).forEach(([k,v])=>n.setAttribute(k,v));if(html)n.innerHTML=html;return n;}
function api(path,body,method,auth){
 const headers={"Content-Type":"application/json"};if(auth!==false&&token())headers.Authorization="Bearer "+token();
 return fetch(API+path,{method:method||"POST",headers:headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store"}).then(async r=>{const d=await r.json().catch(()=>({error:"Invalid server response."}));if(!r.ok)throw new Error(d.error||("HTTP "+r.status));return d;});
}
function inject(){
 const style=node("style",{},'');
 style.textContent='#csrAuthTop{position:sticky;top:0;z-index:9990;display:flex;justify-content:flex-end;align-items:center;gap:9px;padding:7px 18px;background:#081523;border-bottom:1px solid #24445f;color:#b7cedd;font:12px/1.4 Inter,system-ui,Arial}#csrAuthTop strong{color:#65e0d7}#csrAuthTop button,.csr-auth-btn{cursor:pointer;border:1px solid #31627e;border-radius:7px;background:#103047;color:#eaf8ff;padding:7px 12px;font:inherit}#csrAuthTop button:hover,.csr-auth-btn:hover{border-color:#5ce1e6;color:#5ce1e6}#csrGoogleOnly{padding:8px 0 4px;text-align:center}#csrGoogleButton{display:flex;justify-content:center;min-height:44px}#csrAuthOverlay{position:fixed;inset:0;z-index:10010;background:rgba(2,8,16,.82);backdrop-filter:blur(9px);display:none;align-items:center;justify-content:center;padding:18px}#csrAuthOverlay.open{display:flex}.csr-auth-card{width:min(480px,100%);background:#0b1a2b;border:1px solid #2c5872;border-radius:16px;padding:22px;box-shadow:0 22px 90px #000b;color:#e9f5fc;font:14px/1.5 Inter,system-ui,Arial}.csr-auth-card h2{margin:4px 0 7px;font-size:22px}.csr-auth-card p{color:#a8bfce;font-size:12px}.csr-auth-tabs{display:flex;gap:8px;margin:14px 0}.csr-auth-tabs button{flex:1;cursor:pointer;padding:9px;border:1px solid #24445f;border-radius:8px;background:#10243a;color:#c7d7e1}.csr-auth-tabs button.active{border-color:#5ce1e6;color:#5ce1e6}.csr-auth-card label{display:block;margin:11px 0 5px;color:#c7d8e4;font-size:12px}.csr-auth-card input{width:100%;padding:11px 12px;border-radius:8px;border:1px solid #31516a;background:#061321;color:#f1f8fc;font:14px Inter,system-ui,Arial;box-sizing:border-box}.csr-auth-card input:focus{outline:2px solid #5ce1e6;outline-offset:1px}.csr-auth-actions{display:flex;gap:8px;margin-top:16px}.csr-auth-actions button{flex:1}.csr-auth-primary{background:#0c5557!important;border-color:#2aa4a1!important}.csr-auth-secondary{background:#10243a!important}.csr-auth-close{float:right;background:none!important;border:0!important;color:#9eb2c1!important;font-size:20px;padding:0 4px!important}.csr-auth-msg{margin-top:12px;padding:10px;border:1px solid #26475e;border-radius:8px;background:#0a2032;color:#a9c8dc;font-size:12px;white-space:pre-line}.csr-auth-msg.error{border-color:#81504d;color:#ffc1b7}.csr-auth-msg.success{border-color:#25684e;color:#9cf0bf}.csr-auth-foot{margin-top:12px;color:#7893a8;font-size:10px}.csr-auth-code-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.csr-auth-code-grid input{text-align:center;letter-spacing:4px;font-size:18px}@media(max-width:520px){#csrAuthTop{padding:7px 10px}.csr-auth-card{padding:17px}.csr-auth-code-grid{grid-template-columns:1fr}}';
 document.head.append(style);
 const bar=node("div",{id:"csrAuthTop"},'<span id="csrAuthStatus">Preview mode · verified account required for feature use</span><button type="button" id="csrAuthOpen">Register / Login</button><button type="button" id="csrAuthLogout" style="display:none">Logout</button>');
 document.body.prepend(bar);
 const overlay=node("div",{id:"csrAuthOverlay","aria-modal":"true","role":"dialog","aria-labelledby":"csrAuthTitle"},'');
 overlay.innerHTML='<div class="csr-auth-card"><button type="button" class="csr-auth-close" id="csrAuthClose" aria-label="Close">×</button><div style="font-size:10px;letter-spacing:2px;color:#5ce1e6;text-transform:uppercase">Ashrujit Advisory · Member Access</div><h2 id="csrAuthTitle">Create your account</h2><p id="csrAuthIntro">Sign in securely to access your private workspace.</p><div class="csr-auth-tabs" id="csrAuthTabs"><button type="button" id="csrAuthRegister" class="active">Register</button><button type="button" id="csrAuthLogin">Login</button></div><div id="csrGoogleOnly" hidden><p>Use your Google account to register or sign in. No phone number or OTP is needed.</p><div id="csrGoogleButton"></div></div><div id="csrAuthIdentity"><label for="csrAuthEmail">Email address</label><input id="csrAuthEmail" type="email" autocomplete="email" maxlength="254" placeholder="name@example.com"><label for="csrAuthPhone">Mobile number (India)</label><input id="csrAuthPhone" type="tel" autocomplete="tel" inputmode="tel" maxlength="18" placeholder="+91 98765 43210"></div><div id="csrAuthVerify" hidden><div class="csr-auth-code-grid"><div><label for="csrAuthEmailOtp">Email OTP</label><input id="csrAuthEmailOtp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code"></div><div><label for="csrAuthPhoneOtp">Mobile OTP</label><input id="csrAuthPhoneOtp" type="text" inputmode="numeric" maxlength="6" placeholder="6-digit code"></div></div><p id="csrAuthTarget" style="margin-top:10px"></p></div><div class="csr-auth-actions"><button class="csr-auth-btn csr-auth-primary" id="csrAuthMain" type="button">Send both OTP codes</button><button class="csr-auth-btn csr-auth-secondary" id="csrAuthBack" type="button" hidden>Change details</button></div><div class="csr-auth-msg" id="csrAuthMessage" aria-live="polite">Checking secure OTP delivery availability…</div><div class="csr-auth-foot">Codes expire after 10 minutes. Never share an OTP with anyone. Sessions are limited to this browser tab.</div></div>';
 document.body.append(overlay);
}
function msg(text,kind){const n=$("csrAuthMessage");n.textContent=text;n.className="csr-auth-msg"+(kind?" "+kind:"");}
function refreshBar(){
 const status=$("csrAuthStatus"),open=$("csrAuthOpen"),logout=$("csrAuthLogout");
 if(user){status.textContent=user.is_admin?"Site administrator · existing secure session":user.provider==="google"?"Signed in with Google · "+user.email:"Signed in · "+user.email+" · email + mobile verified";open.textContent=user.is_admin?"Admin session":"Account verified";logout.style.display="inline-block";}
 else{status.textContent=cfg.google_login_enabled?"Preview mode · continue with Google to use features":"Preview mode · verified account required for feature use";open.textContent="Register / Login";logout.style.display="none";}
 document.documentElement.dataset.csrAuthenticated=user?"true":"false";
 window.dispatchEvent(new CustomEvent("csr-auth-state",{detail:{authenticated:!!user,user:user}}));
}
function open(nextMode){
 mode=nextMode||mode||"register";stage="identity";challengeId="";
 $("csrAuthOverlay").classList.add("open");$("csrAuthTitle").textContent=cfg.google_login_enabled?"Continue with Google":mode==="register"?"Create your account":"Member login";
 $("csrAuthIntro").textContent=cfg.google_login_enabled?"Use your Google account to access the dashboard.":"Sign in securely to access your private workspace.";
 $("csrAuthEmailOtp").value="";$("csrAuthPhoneOtp").value="";
 $("csrAuthTabs").hidden=!!cfg.google_login_enabled;$("csrGoogleOnly").hidden=!cfg.google_login_enabled;$("csrAuthMain").hidden=!!cfg.google_login_enabled;
 if(cfg.google_login_enabled){$("csrAuthIdentity").hidden=true;$("csrAuthVerify").hidden=true;$("csrAuthBack").hidden=true;msg(googleReady?"Choose your Google account to create an account or sign in.":"Preparing secure Google sign-in…");return;}
 $("csrAuthRegister").classList.toggle("active",mode==="register");$("csrAuthLogin").classList.toggle("active",mode==="login");
 $("csrAuthIdentity").hidden=false;$("csrAuthVerify").hidden=true;$("csrAuthMain").textContent="Send both OTP codes";$("csrAuthMain").hidden=false;$("csrAuthBack").hidden=true;
 if(!cfg.registration_enabled){msg("Account registration/login is not active yet. Google sign-in or the required email and SMS OTP settings must be configured by the administrator. Dashboard previews remain available.","error");$("csrAuthMain").disabled=true;}
 else{$("csrAuthMain").disabled=false;msg(mode==="register"?"Separate email and mobile OTP codes will be sent after you submit your details.":"Request separate email and mobile OTP codes to sign in.");}
}
function close(){$("csrAuthOverlay").classList.remove("open");}
async function busyAction(fn){
 if(busy)return;busy=true;const b=$("csrAuthMain");b.disabled=true;b.textContent="Please wait…";
 try{await fn();}catch(e){msg(e.message||"Request failed.","error");}
 finally{busy=false;b.disabled=!cfg.registration_enabled;b.textContent=stage==="identity"?"Send both OTP codes":"Verify both OTP codes & continue";}
}
async function requestCodes(){
 const email=$("csrAuthEmail").value.trim(),phone=$("csrAuthPhone").value.trim();
 await busyAction(async()=>{
  const route=mode==="register"?"/api/auth/register/request":"/api/auth/login/request";
  const d=await api(route,{email:email,phone:phone},"POST",false);
  challengeId=d.challenge_id||"";
  if(!challengeId){stage="identity";msg("If the details match an active account, separate OTP codes will be sent. If no codes arrive, check both details or choose Register.","success");return;}
  stage="verify";$("csrAuthIdentity").hidden=true;$("csrAuthVerify").hidden=false;$("csrAuthBack").hidden=false;
  $("csrAuthTarget").textContent="Codes requested for "+email+" and "+phone+". They expire in 10 minutes.";
  msg(d.message||"Enter both codes to continue.","success");
 });
}
async function verifyCodes(){
 await busyAction(async()=>{
  if(!challengeId)throw new Error("No valid OTP challenge was created. Request new codes or check your account details.");
  const route=mode==="register"?"/api/auth/register/verify":"/api/auth/login/verify";
  const d=await api(route,{challenge_id:challengeId,email:$("csrAuthEmail").value.trim(),phone:$("csrAuthPhone").value.trim(),email_otp:$("csrAuthEmailOtp").value.trim(),phone_otp:$("csrAuthPhoneOtp").value.trim()},"POST",false);
  if(!d.token||!d.user)throw new Error("The server did not return an authenticated member session.");
  sessionStorage.setItem(KEY,d.token);user=d.user;close();refreshBar();
  window.dispatchEvent(new CustomEvent("csr-auth-ready",{detail:{user:user}}));window.dispatchEvent(new Event("ai-backend-connected"));
 });
}
async function logout(){
 const t=token();if(t){try{await api("/api/auth/logout",{},"POST",true);}catch{}}
 sessionStorage.removeItem(KEY);sessionStorage.removeItem("ashrujit_ai_admin_token");user=null;refreshBar();
}
async function handleGoogleCredential(response){
 if(!response||!response.credential){msg("Google did not return a sign-in credential. Please try again.","error");return;}
 try{
  msg("Verifying your Google account…");
  const d=await api("/api/auth/google",{credential:response.credential},"POST",false);
  if(!d.token||!d.user)throw new Error("The server did not return an authenticated session.");
  sessionStorage.setItem(KEY,d.token);user=d.user;close();refreshBar();
  window.dispatchEvent(new CustomEvent("csr-auth-ready",{detail:{user:user}}));window.dispatchEvent(new Event("ai-backend-connected"));
 }catch(e){msg(e.message||"Google sign-in failed. Please try again.","error");}
}
async function loadGoogleSignIn(){
 if(!cfg.google_login_enabled||!cfg.google_client_id)return;
 const target=$("csrGoogleButton");
 const nonceResponse=await api("/api/auth/google/nonce",{},"POST",false);
 if(!nonceResponse.nonce)throw new Error("Secure Google sign-in could not start. Please refresh the page.");
 const render=()=>{
  window.google.accounts.id.initialize({client_id:cfg.google_client_id,nonce:nonceResponse.nonce,callback:handleGoogleCredential,auto_select:false});
  target.textContent="";
  window.google.accounts.id.renderButton(target,{type:"standard",theme:"outline",size:"large",text:"continue_with",shape:"rectangular",width:320});
  googleReady=true;
 };
 if(window.google&&window.google.accounts&&window.google.accounts.id){render();return;}
 await new Promise((resolve,reject)=>{
  const script=document.createElement("script");script.src="https://accounts.google.com/gsi/client";script.async=true;script.defer=true;
  script.onload=()=>resolve();script.onerror=()=>reject(new Error("Google sign-in could not load. Check your connection and refresh the page."));
  document.head.append(script);
 });
 if(!window.google||!window.google.accounts||!window.google.accounts.id)throw new Error("Google sign-in could not load. Please refresh the page.");
 render();
}
function gate(){
 const allowed=target=>!!(target.closest("#csrAuthOverlay")||target.closest("#csrAuthTop")||target.closest("[data-tab-target]")||target.closest("a"));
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
 $("csrAuthMain").addEventListener("click",()=>stage==="identity"?requestCodes():verifyCodes());
 $("csrAuthBack").addEventListener("click",()=>{stage="identity";challengeId="";$("csrAuthIdentity").hidden=false;$("csrAuthVerify").hidden=true;$("csrAuthBack").hidden=true;$("csrAuthMain").textContent="Send both OTP codes";msg("Update your email or mobile details before requesting new codes.");});
 $("csrAuthOverlay").addEventListener("click",e=>{if(e.target===$("csrAuthOverlay"))close();});gate();
 try{cfg=await api("/api/auth/config",undefined,"GET",false);}catch{cfg={registration_enabled:false,google_login_enabled:false};}
 if(cfg.google_login_enabled)loadGoogleSignIn().catch(e=>msg(e.message||"Google sign-in could not load.","error"));
 const t=token();if(t){try{const d=await api("/api/auth/me",undefined,"GET",true);user=d.user;}catch{sessionStorage.removeItem(KEY);user=null;}}
 refreshBar();$("csrAuthMain").disabled=!cfg.registration_enabled;
}
window.CSRAuth={token:token,open:open,logout:logout,authenticated:()=>!!user,base:()=>API};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();