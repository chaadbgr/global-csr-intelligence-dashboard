const json = (v) => JSON.stringify(v);
const now = () => new Date().toISOString();
const fail = (message, status=400) => { const e=new Error(message); e.statusCode=status; return e; };
const clean = (v,n=500) => String(v==null?"":v).trim().slice(0,n);
const hex = (bytes) => Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
async function sha(value){ return hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(String(value)))); }
async function hmac(env,value){
  if(!env.AUTH_OTP_PEPPER)throw fail("Authentication security key is not configured.",503);
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.AUTH_OTP_PEPPER),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return hex(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(String(value))));
}
function constantEqual(a,b){a=String(a||"");b=String(b||"");let d=a.length^b.length,n=Math.max(a.length,b.length);for(let i=0;i<n;i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;}
function emailValue(v){const x=clean(v,254).toLowerCase();return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x)?x:"";}
function phoneValue(v){
  let x=String(v||"").replace(/[^\d+]/g,"");
  if(x.startsWith("+"))x=x.slice(1);
  if(x.startsWith("0"))x=x.slice(1);
  if(x.length===10)x="91"+x;
  if(x.length===12&&x.startsWith("91")&&/^[6-9]\d{9}$/.test(x.slice(2)))return x;
  return "";
}
function otp(){const a=new Uint32Array(1);crypto.getRandomValues(a);return String(a[0]%1000000).padStart(6,"0");}
function randomToken(){const a=new Uint8Array(32);crypto.getRandomValues(a);return hex(a);}
let googleKeyCache={expiresAt:0,keys:[]};
const GOOGLE_AUTH_ORIGINS=new Set(["https://ashrujitadvisory.services","https://www.ashrujitadvisory.services"]);
function assertGoogleOrigin(req){
  const origin=clean(req.headers.get("Origin"),200);
  if(!GOOGLE_AUTH_ORIGINS.has(origin))throw fail("Google sign-in is only available on the official dashboard.",403);
}
function base64UrlBytes(value){
  const raw=String(value||"").replace(/-/g,"+").replace(/_/g,"/");
  const binary=atob(raw+"=".repeat((4-raw.length%4)%4));
  return Uint8Array.from(binary,ch=>ch.charCodeAt(0));
}
function decodeJwtSegment(value){return JSON.parse(new TextDecoder().decode(base64UrlBytes(value)));}
async function googleSigningKeys(force=false){
  if(!force&&googleKeyCache.keys.length&&googleKeyCache.expiresAt>Date.now())return googleKeyCache.keys;
  const response=await fetch("https://www.googleapis.com/oauth2/v3/certs",{signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw fail("Google sign-in could not be verified right now. Please try again.",503);
  const data=await response.json(),keys=Array.isArray(data.keys)?data.keys:[];
  if(!keys.length)throw fail("Google sign-in could not be verified right now. Please try again.",503);
  const cacheControl=response.headers.get("Cache-Control")||"",match=cacheControl.match(/max-age=(\d+)/i);
  const ttl=Math.max(60,Math.min(86400,Number(match&&match[1]||300)));
  googleKeyCache={keys,expiresAt:Date.now()+ttl*1000};
  return keys;
}
async function verifyGoogleCredential(env,credential,expectedNonce){
  const token=clean(credential,12000),parts=token.split(".");
  if(parts.length!==3)throw fail("Google sign-in response is invalid.",401);
  let header,claims;
  try{header=decodeJwtSegment(parts[0]);claims=decodeJwtSegment(parts[1]);}catch{throw fail("Google sign-in response is invalid.",401);}
  if(header.alg!=="RS256"||!header.kid)throw fail("Google sign-in response is invalid.",401);
  let signingKeys=await googleSigningKeys(false),jwk=signingKeys.find(key=>key.kid===header.kid&&key.kty==="RSA");
  if(!jwk){signingKeys=await googleSigningKeys(true);jwk=signingKeys.find(key=>key.kid===header.kid&&key.kty==="RSA");}
  if(!jwk)throw fail("Google sign-in response is invalid.",401);
  let verified=false;
  try{
    const publicKey=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
    verified=await crypto.subtle.verify({name:"RSASSA-PKCS1-v1_5"},publicKey,base64UrlBytes(parts[2]),new TextEncoder().encode(parts[0]+"."+parts[1]));
  }catch{verified=false;}
  if(!verified)throw fail("Google sign-in response is invalid.",401);
  const aud=Array.isArray(claims.aud)?claims.aud:[claims.aud],stamp=Math.floor(Date.now()/1000);
  if(!aud.includes(String(env.GOOGLE_CLIENT_ID||""))||(claims.azp&&claims.azp!==String(env.GOOGLE_CLIENT_ID||""))||!["accounts.google.com","https://accounts.google.com"].includes(claims.iss)||!Number.isFinite(Number(claims.exp))||Number(claims.exp)<=stamp||!Number.isFinite(Number(claims.iat))||Number(claims.iat)>stamp+60||!constantEqual(claims.nonce,expectedNonce))
    throw fail("Google sign-in expired or could not be verified. Please try again.",401);
  const email=emailValue(claims.email);
  if(!claims.sub||!email||!(claims.email_verified===true||claims.email_verified==="true"))throw fail("Google did not confirm this email address.",401);
  return {sub:clean(claims.sub,255),email,name:clean(claims.name,200)};
}
async function googleNonce(req,env){
  if(!env.DB||!env.AUTH_OTP_PEPPER||!env.GOOGLE_CLIENT_ID)throw fail("Google sign-in is not configured yet. Please contact the administrator.",503);
  assertGoogleOrigin(req);
  await parseBody(req);
  const ip=clean(req.headers.get("CF-Connecting-IP"),80)||"unknown";
  await throttle(env,"google-nonce-ip:"+ip,20,900);
  const nonce=randomToken(),created=now(),expires=new Date(Date.now()+15*60*1000).toISOString();
  await env.DB.prepare("DELETE FROM google_auth_challenges WHERE expires_at<? OR consumed_at IS NOT NULL").bind(created).run();
  await env.DB.prepare("INSERT INTO google_auth_challenges(nonce_hash,created_at,expires_at,consumed_at) VALUES(?,?,?,NULL)").bind(await sha("google-nonce:"+nonce),created,expires).run();
  return {ok:true,nonce,expires_in:900};
}
async function googleLogin(req,env){
  if(!env.DB||!env.AUTH_OTP_PEPPER||!env.GOOGLE_CLIENT_ID)throw fail("Google sign-in is not configured yet. Please contact the administrator.",503);
  assertGoogleOrigin(req);
  const body=await parseBody(req),stamp=now(),ip=clean(req.headers.get("CF-Connecting-IP"),80)||"unknown";
  await throttle(env,"google-login-ip:"+ip,30,900);
  const claims=await verifyGoogleCredential(env,body.credential,body.nonce);
  await throttle(env,"google-login-sub:"+claims.sub,20,900);
  const nonceHash=await sha("google-nonce:"+claims.nonce);
  const nonceRow=await env.DB.prepare("SELECT nonce_hash FROM google_auth_challenges WHERE nonce_hash=? AND consumed_at IS NULL AND expires_at>?").bind(nonceHash,stamp).first();
  if(!nonceRow)throw fail("This Google sign-in attempt expired. Please try again.",401);
  const consumed=await env.DB.prepare("UPDATE google_auth_challenges SET consumed_at=? WHERE nonce_hash=? AND consumed_at IS NULL AND expires_at>?").bind(stamp,nonceHash,stamp).run();
  if(Number(consumed?.meta?.changes)!==1)throw fail("This Google sign-in attempt expired. Please try again.",401);
  const linked=await env.DB.prepare("SELECT u.id,u.email,u.phone,u.email_verified_at,u.phone_verified_at,u.status FROM google_auth_links g JOIN app_users u ON u.id=g.user_id WHERE g.google_sub=? LIMIT 1").bind(claims.sub).first();
  if(linked){
    if(linked.status!=="active")throw fail("This account is not active. Please contact the administrator.",403);
    return await newSession(env,linked,"google");
  }
  const legacy=await env.DB.prepare("SELECT id,email,phone,email_verified_at,phone_verified_at,status FROM app_users WHERE email=? LIMIT 1").bind(claims.email).first();
  if(legacy){
    if(legacy.status!=="active"||!legacy.email_verified_at)throw fail("This email is linked to an inactive account. Please contact the administrator.",403);
    try{await env.DB.prepare("INSERT INTO google_auth_links(google_sub,user_id,created_at) VALUES(?,?,?)").bind(claims.sub,legacy.id,stamp).run();}
    catch{throw fail("This Google account could not be linked. Please contact the administrator.",409);}
    return await newSession(env,legacy,"google");
  }
  const prior=await env.DB.prepare("SELECT id,sub,email,name,status FROM google_users WHERE sub=? LIMIT 1").bind(claims.sub).first();
  if(prior){
    if(prior.status!=="active")throw fail("This account is not active. Please contact the administrator.",403);
    const emailOwner=await env.DB.prepare("SELECT id FROM google_users WHERE email=? AND id<>? LIMIT 1").bind(claims.email,prior.id).first();
    const otpOwner=await env.DB.prepare("SELECT id FROM app_users WHERE email=? LIMIT 1").bind(claims.email).first();
    if(emailOwner||otpOwner)throw fail("This email already belongs to another dashboard account. Please contact the administrator.",409);
    await env.DB.prepare("UPDATE google_users SET email=?,name=?,last_login_at=? WHERE id=?").bind(claims.email,claims.name,stamp,prior.id).run();
    return await newGoogleSession(env,{id:prior.id,email:claims.email});
  }
  const emailOwner=await env.DB.prepare("SELECT id FROM google_users WHERE email=? LIMIT 1").bind(claims.email).first();
  if(emailOwner)throw fail("This email already belongs to another Google account. Please contact the administrator.",409);
  const user={id:crypto.randomUUID(),sub:claims.sub,email:claims.email,name:claims.name};
  try{await env.DB.prepare("INSERT INTO google_users(id,sub,email,name,status,created_at,last_login_at) VALUES(?,?,?,?, 'active',?,?)").bind(user.id,user.sub,user.email,user.name,stamp,stamp).run();}
  catch{throw fail("This dashboard account could not be created. Please try again or contact the administrator.",409);}
  return await newGoogleSession(env,user);
}

async function parseBody(req){const s=await req.text();if(s.length>12000)throw fail("Request body is too large.");try{return JSON.parse(s);}catch{throw fail("Request must contain valid JSON.");}}
async function sendEmailOtp(env,email,code){
  if(!env.RESEND_API_KEY||!env.AUTH_EMAIL_FROM)throw fail("Email OTP delivery is not configured yet. Please contact the administrator.",503);
  const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":"auth-"+crypto.randomUUID()},body:json({from:env.AUTH_EMAIL_FROM,to:[email],subject:"Your Ashrujit Advisory verification code",text:"Your verification code is "+code+". It expires in 10 minutes. Do not share this code with anyone."}),signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw fail("Email OTP could not be sent. Please try again later.",503);
}
async function sendSmsOtp(env,phone,code){
  if(!env.MSG91_AUTH_KEY||!env.MSG91_TEMPLATE_ID)throw fail("Mobile OTP delivery is not configured yet. Please contact the administrator.",503);
  const response=await fetch("https://control.msg91.com/api/v5/flow",{method:"POST",headers:{"authkey":env.MSG91_AUTH_KEY,"accept":"application/json","Content-Type":"application/json"},body:json({template_id:env.MSG91_TEMPLATE_ID,short_url:"0",recipients:[{mobiles:phone,VAR1:code}]}),signal:AbortSignal.timeout(12000)});
  let data={};try{data=await response.json();}catch{}
  if(!response.ok||String(data.type||"").toLowerCase()==="error"||data.hasError===true)throw fail("Mobile OTP could not be sent. Please try again later.",503);
}
async function throttle(env,key,limit,windowSeconds){
  const keyHash=await sha("rate:"+env.AUTH_OTP_PEPPER+":"+key),stamp=Math.floor(Date.now()/1000);
  const row=await env.DB.prepare("SELECT window_start,hit_count FROM auth_rate_limits WHERE key_hash=?").bind(keyHash).first();
  if(row&&stamp-Number(row.window_start)<windowSeconds&&Number(row.hit_count)>=limit)throw fail("Too many attempts. Please try again later.",429);
  if(!row||stamp-Number(row.window_start)>=windowSeconds){
    await env.DB.prepare("INSERT INTO auth_rate_limits(key_hash,window_start,hit_count) VALUES(?,?,1) ON CONFLICT(key_hash) DO UPDATE SET window_start=excluded.window_start,hit_count=1").bind(keyHash,stamp).run();
  }else{
    await env.DB.prepare("UPDATE auth_rate_limits SET hit_count=hit_count+1 WHERE key_hash=?").bind(keyHash).run();
  }
}
async function startChallenge(req,env,purpose){
  if(!env.DB)throw fail("Authentication database is unavailable.",503);
  if(!env.RESEND_API_KEY||!env.AUTH_EMAIL_FROM||!env.MSG91_AUTH_KEY||!env.MSG91_TEMPLATE_ID||!env.AUTH_OTP_PEPPER)
    throw fail("OTP delivery is not fully configured. Email and SMS provider credentials are required before registration can be activated.",503);
  const b=await parseBody(req),email=emailValue(b.email),phone=phoneValue(b.phone);
  if(!email||!phone)throw fail("Enter a valid email address and a 10-digit Indian mobile number.");
  const ip=clean(req.headers.get("CF-Connecting-IP"),80)||"unknown";
  await throttle(env,"ip:"+ip,10,900);
  await throttle(env,"email:"+email,4,900);
  await throttle(env,"phone:"+phone,4,900);
  await throttle(env,"identity:"+email+":"+phone,4,900);
  const existing=purpose==="register"
    ? await env.DB.prepare("SELECT id,status FROM app_users WHERE email=? OR phone=? LIMIT 1").bind(email,phone).first()
    : await env.DB.prepare("SELECT id,status FROM app_users WHERE email=? AND phone=? LIMIT 1").bind(email,phone).first();
  if(purpose==="register"&&existing)throw fail("This email address or mobile number may already be registered. Please use Login or contact support.",409);
  if(purpose==="login"&&(!existing||existing.status!=="active")){
    return {ok:true,challenge_id:"",expires_in:600,message:"If the email and mobile number match an active account, OTP codes will be sent."};
  }
  const previous=await env.DB.prepare("SELECT created_at FROM auth_challenges WHERE email=? AND phone=? AND purpose=? AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1").bind(email,phone,purpose).first();
  if(previous&&Date.now()-Date.parse(previous.created_at)<60000)throw fail("Please wait 60 seconds before requesting new OTP codes.",429);
  await env.DB.prepare("DELETE FROM auth_challenges WHERE expires_at<? OR consumed_at IS NOT NULL").bind(now()).run();
  const id=crypto.randomUUID(),emailCode=otp(),phoneCode=otp(),created=now(),expires=new Date(Date.now()+10*60*1000).toISOString();
  const emailHash=await hmac(env,id+"|"+purpose+"|email|"+emailCode),phoneHash=await hmac(env,id+"|"+purpose+"|phone|"+phoneCode);
  await env.DB.prepare("INSERT INTO auth_challenges(id,purpose,email,phone,email_code_hash,phone_code_hash,attempts,created_at,expires_at,consumed_at) VALUES(?,?,?,?,?, ?,0,?,?,NULL)").bind(id,purpose,email,phone,emailHash,phoneHash,created,expires).run();
  try{await Promise.all([sendEmailOtp(env,email,emailCode),sendSmsOtp(env,phone,phoneCode)]);}
  catch(error){await env.DB.prepare("DELETE FROM auth_challenges WHERE id=?").bind(id).run();throw error;}
  return {ok:true,challenge_id:id,expires_in:600,message:"Separate verification codes have been sent to your email and mobile number."};
}
async function newSession(env,user,provider="otp"){
  const token=randomToken(),hash=await sha(token),created=now(),expires=new Date(Date.now()+7*24*60*60*1000).toISOString();
  await env.DB.prepare("INSERT INTO app_sessions(token_hash,user_id,created_at,expires_at,revoked_at,last_seen_at) VALUES(?,?,?,?,NULL,?)").bind(hash,user.id,created,expires,created).run();
  await env.DB.prepare("UPDATE app_users SET last_login_at=? WHERE id=?").bind(created,user.id).run();
  return {ok:true,token,expires_at:expires,user:{id:user.id,email:user.email,phone:user.phone?"+"+user.phone:null,email_verified:true,phone_verified:!!user.phone,provider}};
}
async function newGoogleSession(env,user){
  const token=randomToken(),hash=await sha(token),created=now(),expires=new Date(Date.now()+7*24*60*60*1000).toISOString();
  await env.DB.prepare("INSERT INTO google_sessions(token_hash,user_id,created_at,expires_at,revoked_at,last_seen_at) VALUES(?,?,?,?,NULL,?)").bind(hash,user.id,created,expires,created).run();
  await env.DB.prepare("UPDATE google_users SET last_login_at=? WHERE id=?").bind(created,user.id).run();
  return {ok:true,token,expires_at:expires,user:{id:user.id,email:user.email,phone:null,email_verified:true,phone_verified:false,provider:"google"}};
}
async function verifyChallenge(req,env,purpose){
  const b=await parseBody(req),id=clean(b.challenge_id,80),email=emailValue(b.email),phone=phoneValue(b.phone);
  if(!id||!email||!phone)throw fail("The verification session has expired. Request new OTP codes.",401);
  const challenge=await env.DB.prepare("SELECT * FROM auth_challenges WHERE id=? AND purpose=? AND email=? AND phone=? AND consumed_at IS NULL").bind(id,purpose,email,phone).first();
  if(!challenge||Date.parse(challenge.expires_at)<=Date.now()||Number(challenge.attempts)>=5)throw fail("Verification session expired or invalid. Request new OTP codes.",401);
  const emailHash=await hmac(env,id+"|"+purpose+"|email|"+clean(b.email_otp,12)),phoneHash=await hmac(env,id+"|"+purpose+"|phone|"+clean(b.phone_otp,12));
  if(!constantEqual(emailHash,challenge.email_code_hash)||!constantEqual(phoneHash,challenge.phone_code_hash)){
    await env.DB.prepare("UPDATE auth_challenges SET attempts=attempts+1 WHERE id=?").bind(id).run();
    throw fail("One or both OTP codes are incorrect. Check both codes and try again.",401);
  }
  let user;
  if(purpose==="register"){
    user={id:crypto.randomUUID(),email,phone};
    try{
      await env.DB.prepare("INSERT INTO app_users(id,email,phone,email_verified_at,phone_verified_at,status,created_at,last_login_at) VALUES(?,?,?,?,?,'active',?,?)").bind(user.id,email,phone,now(),now(),now(),now()).run();
    }catch{throw fail("This email or mobile number is already registered. Please use Login.",409);}
  }else{
    user=await env.DB.prepare("SELECT id,email,phone,status,email_verified_at,phone_verified_at FROM app_users WHERE email=? AND phone=? LIMIT 1").bind(email,phone).first();
    if(!user||user.status!=="active"||!user.email_verified_at||!user.phone_verified_at)throw fail("The account could not be verified. Check the details or register first.",401);
  }
  await env.DB.prepare("UPDATE auth_challenges SET consumed_at=? WHERE id=?").bind(now(),id).run();
  return await newSession(env,user);
}
export async function cleanupAuthState(env){
  if(!env.DB)return;
  const expiry=now();
  await env.DB.prepare("DELETE FROM auth_challenges WHERE expires_at<? OR consumed_at IS NOT NULL").bind(expiry).run();
  await env.DB.prepare("DELETE FROM google_auth_challenges WHERE expires_at<? OR consumed_at IS NOT NULL").bind(expiry).run();
  await env.DB.prepare("DELETE FROM google_sessions WHERE expires_at<? OR revoked_at IS NOT NULL").bind(expiry).run();
  await env.DB.prepare("DELETE FROM auth_rate_limits WHERE window_start<?").bind(Math.floor(Date.now()/1000)-86400).run();
}
export async function authenticate(req,env){
  const bearer=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"").trim();
  const admin=String(env.APP_ADMIN_TOKEN||"");
  if(admin.length>=32&&bearer.length>=32&&constantEqual(admin,bearer))return {id:"__admin__",email:"Admin account",isAdmin:true,provider:"admin"};
  if(!bearer||!env.DB)return null;
  const tokenHash=await sha(bearer),stamp=now();
  const row=await env.DB.prepare("SELECT u.id,u.email,u.phone,u.status FROM app_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND u.status='active' LIMIT 1").bind(tokenHash,stamp).first();
  if(row){
    await env.DB.prepare("UPDATE app_sessions SET last_seen_at=? WHERE token_hash=?").bind(stamp,tokenHash).run();
    return {id:row.id,email:row.email,phone:row.phone,isAdmin:false,provider:"otp"};
  }
  const google=await env.DB.prepare("SELECT u.id,u.email,u.status FROM google_sessions s JOIN google_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND u.status='active' LIMIT 1").bind(tokenHash,stamp).first();
  if(!google)return null;
  await env.DB.prepare("UPDATE google_sessions SET last_seen_at=? WHERE token_hash=?").bind(stamp,tokenHash).run();
  return {id:google.id,email:google.email,phone:null,isAdmin:false,provider:"google"};
}
export async function authRoute(req,env,u){
  const p=u.pathname.replace(/\/+$/,"");
  if(p==="/api/auth/config"&&req.method==="GET"){
    const emailReady=!!(env.RESEND_API_KEY&&env.AUTH_EMAIL_FROM),smsReady=!!(env.MSG91_AUTH_KEY&&env.MSG91_TEMPLATE_ID),otpReady=!!(emailReady&&smsReady&&env.AUTH_OTP_PEPPER),googleReady=!!(env.DB&&env.AUTH_OTP_PEPPER&&env.GOOGLE_CLIENT_ID);
    return {ok:true,email_otp_configured:emailReady,sms_otp_configured:smsReady,google_login_enabled:googleReady,google_client_id:googleReady?String(env.GOOGLE_CLIENT_ID):"",registration_enabled:otpReady||googleReady};
  }
  if(p==="/api/auth/google/nonce"&&req.method==="POST")return await googleNonce(req,env);
  if(p==="/api/auth/google"&&req.method==="POST")return await googleLogin(req,env);
  if(p==="/api/auth/register/request"&&req.method==="POST")return await startChallenge(req,env,"register");
  if(p==="/api/auth/login/request"&&req.method==="POST")return await startChallenge(req,env,"login");
  if(p==="/api/auth/register/verify"&&req.method==="POST")return await verifyChallenge(req,env,"register");
  if(p==="/api/auth/login/verify"&&req.method==="POST")return await verifyChallenge(req,env,"login");
  if(p==="/api/auth/me"&&req.method==="GET"){
    const identity=await authenticate(req,env);
    if(!identity)throw fail("Sign in to continue.",401);
    return {ok:true,user:{id:identity.id,email:identity.email,is_admin:!!identity.isAdmin,provider:identity.provider||"admin"}};
  }
  if(p==="/api/auth/logout"&&req.method==="POST"){
    const bearer=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"").trim();
    if(bearer){const hash=await sha(bearer);await env.DB.prepare("UPDATE app_sessions SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL").bind(now(),hash).run();await env.DB.prepare("UPDATE google_sessions SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL").bind(now(),hash).run();}
    return {ok:true};
  }
  return null;
}
