'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const configured=()=>Boolean(process.env.HELIUS_API_KEY?.trim()&&process.env.COPY_ACCESS_CODE?.length>=16);
const salt=crypto.randomBytes(32);
const digest=x=>crypto.createHash('sha256').update(String(x)).digest();
const equals=(a,b)=>crypto.timingSafeEqual(digest(a),digest(b));
const sign=x=>crypto.createHmac('sha256',salt).update(x).digest('hex');
function session(req){const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('copy_session='))?.slice(13)||'';const [expiry,mac,extra]=raw.split('.');return !extra&&/^\d+$/.test(expiry||'')&&Number(expiry)>Date.now()&&equals(mac||'',sign(expiry));}
function validate(body){const p=body?.params;if(!Array.isArray(p)||p.length!==2||typeof p[0]!=='string'||!p[1]||typeof p[1]!=='object')return null;const addr=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/,sig=/^[1-9A-HJ-NP-Za-km-z]{64,88}$/;switch(body.method){case 'getSignaturesForAddress':if(!addr.test(p[0]))return null;return {method:body.method,params:[p[0],{limit:12,commitment:'confirmed'}]};case 'getTransaction':if(!sig.test(p[0]))return null;return {method:body.method,params:[p[0],{encoding:'jsonParsed',commitment:'confirmed',maxSupportedTransactionVersion:0}]};case 'getAccountInfo':if(!addr.test(p[0]))return null;return {method:body.method,params:[p[0],{encoding:'jsonParsed',commitment:'finalized'}]};default:return null;}}
function send(res,status,value,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...headers});res.end(typeof value==='string'?value:JSON.stringify(value));}
function error(res,status,message,headers={}){send(res,status,{error:{message}},headers);}
async function read(req){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>4096)throw Error('body');chunks.push(chunk);}return Buffer.concat(chunks).toString('utf8');}
let authAttempts=[],calls=[],lastSecond=[],inflight=0;
const login='<!doctype html><html lang="it"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Accesso Copy Lab</title><style>body{background:#101615;color:#eee;font:18px system-ui;max-width:420px;margin:12vh auto;padding:20px}input,button{box-sizing:border-box;width:100%;padding:14px;margin:8px 0;border-radius:8px;font:inherit}button{background:#42e99a;color:#102017;font-weight:bold}</style><h1>AI Trading System</h1><p>Inserisci il codice di accesso privato impostato in Render. Non inserire la chiave Helius o una chiave del wallet.</p><form method="post" action="/login"><label>Codice di accesso<input type="password" name="code" required autocomplete="current-password"></label><button>Accedi</button></form></html>';
const htmlHeaders={'Content-Type':'text/html; charset=utf-8','X-Frame-Options':'DENY'};
function sameOrigin(req){const origin=req.headers.origin;if(!origin)return true;try{return new URL(origin).host===req.headers.host;}catch{return false;}}
async function handler(req,res){try{const route=new URL(req.url,'http://localhost').pathname;const method=req.method;
if(method==='GET'&&route==='/health')return send(res,200,{ok:true,service:'protected-rpc',configured:configured()});
if(route==='/login'&&method==='GET')return send(res,200,login,{...htmlHeaders,'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"});
if(route==='/login'&&method==='POST'){if(!sameOrigin(req))return error(res,403,'Origine non consentita');if(!configured())return error(res,503,'Configurazione mancante');const now=Date.now();authAttempts=authAttempts.filter(t=>now-t<60000);if(authAttempts.length>=10)return error(res,429,'Troppi tentativi, riprova fra un minuto');authAttempts.push(now);const form=new URLSearchParams(await read(req));if(!equals(form.get('code')||'',process.env.COPY_ACCESS_CODE))return error(res,401,'Codice errato. Torna alla pagina di accesso.');const expiry=String(now+8*3600000);return send(res,303,'',{'Location':'/#copyDesk','Set-Cookie':'copy_session='+expiry+'.'+sign(expiry)+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800'});}
if(method==='GET'&&(route==='/'||route==='/index.html')){if(configured()&&!session(req))return send(res,303,'',{'Location':'/login'});return send(res,200,html,htmlHeaders);}
if(method==='GET'&&route==='/api/status')return send(res,200,{configured:configured(),provider:'Helius',authenticated:configured()&&session(req)});
if(method!=='POST'||route!=='/api/rpc')return error(res,404,'Non trovato');
if(!configured())return error(res,503,'Configura HELIUS_API_KEY e COPY_ACCESS_CODE sul server Render');
if(!session(req))return error(res,401,'Sessione scaduta: ricarica la pagina e accedi');
if(!sameOrigin(req))return error(res,403,'Origine non consentita');
if(!String(req.headers['content-type']||'').startsWith('application/json'))return error(res,415,'Formato richiesto: JSON');
let payload;try{payload=validate(JSON.parse(await read(req)));}catch{return error(res,400,'Richiesta non valida');}
if(!payload)return error(res,400,'Metodo o parametri non consentiti: sola lettura');
const now=Date.now();calls=calls.filter(t=>now-t<60000);lastSecond=lastSecond.filter(t=>now-t<1000);if(calls.length>=60||lastSecond.length>=4||inflight>=2)return error(res,429,'Limite locale di richieste: pausa 60 secondi',{'Retry-After':'60'});
calls.push(now);lastSecond.push(now);inflight++;try{const url=new URL('https://mainnet.helius-rpc.com/');url.searchParams.set('api-key',process.env.HELIUS_API_KEY);const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,...payload}),signal:AbortSignal.timeout(9000),redirect:'error'});if(!r.ok)return error(res,r.status===429?429:502,'Helius HTTP '+r.status+(r.status===429?' · quota o frequenza superata':' · controlla configurazione'),r.status===429?{'Retry-After':'60'}:{});const j=await r.json();if(j.error)return error(res,502,'Helius RPC '+(Number.isFinite(j.error.code)?j.error.code:'errore'));return send(res,200,{result:j.result});}catch{return error(res,502,'Helius non raggiungibile o risposta non valida');}finally{inflight--;}
}catch{return error(res,400,'Richiesta non valida');}}
if(process.argv.includes('--test')){const assert=require('node:assert/strict');const a='So11111111111111111111111111111111111111112';assert.equal(validate({method:'sendTransaction',params:[a,{}]}),null);assert.equal(validate({method:'getSignaturesForAddress',params:[a,{limit:1000}]}).params[1].limit,12);assert.equal(validate({method:'getAccountInfo',params:['bad',{}]}),null);assert.equal(validate({method:'getTransaction',params:['1'.repeat(88),{}]}).params[1].encoding,'jsonParsed');assert.equal(session({headers:{cookie:'copy_session=invalid'}}),false);const expiry=String(Date.now()+10000);assert.equal(session({headers:{cookie:'copy_session='+expiry+'.'+sign(expiry)}}),true);console.log('6 secure RPC tests passed');}else{http.createServer(handler).listen(Number(process.env.PORT)||10000,'0.0.0.0',()=>console.log('Protected RPC server ready'));}
