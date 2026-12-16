import ts from 'typescript';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const origin='https://fictional.invalid', actor='11111111-1111-4111-8111-111111111111', sid='22222222-2222-4222-8222-222222222222';
const exp=Math.floor(Date.now()/1000)+600;
const env={YELLO_SALES_REVIEW_ORIGIN:origin,SUPABASE_URL:'https://bbkgwqoigmznxirztkii.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',YELLO_SALES_REVIEWER_IDS:sid,NEXT_PUBLIC_YELLO_HOSTED_REVIEW:'1'};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const token=enc({alg:'fixture'})+'.'+enc({sub:actor,session_id:sid,exp})+'.fixture';
const assignment={lead:'lead',client:'client',sale:'sale',until:exp*1000};
let rows=[assignment], mismatch=false, revoke=false,calls=0;
async function provider(url,opts){
 if(url.includes('/auth/v1/token'))return Response.json({access_token:token});
 if(url.includes('/logout'))return new Response(null,{status:204});
 assert.equal(opts.headers.Authorization,'Bearer '+token);
 if(url.endsWith('prototype_session'))return Response.json({actor,session_id:mismatch?actor:sid,expires_at:exp,not_after:null});
 if(url.endsWith('assigned_submissions'))return Response.json(rows);
 if(url.endsWith('manual_pdf')||url.endsWith('signed_intake')){
   calls++;
   if(revoke)rows=[];
   return Response.json([]);
 }
 throw Error();
}
class NextResponse extends Response{
 static next(){return new Response('pass')}
 static redirect(url){return {to:url.pathname, cookies:{set(){}}}}
}
const modules={'server-only':{},'next/server':{NextResponse},'@/lib/hosting/review-document':{renderSignInDocument:(_,msg)=>msg}};
function load(path){
 const exports={};
 const src=readFileSync(new URL('../'+path+'.ts',import.meta.url),'utf8');
 vm.runInNewContext(ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,
 {exports,require:k=>modules[k.replace('./','@/lib/hosting/')],Response,Buffer,URL,TextDecoder,AbortSignal,fetch:provider,process:{env},setTimeout,clearTimeout});
 modules['@/'+path]=exports;return exports;
}
load('lib/hosting/profile');const s=load('lib/hosting/session');load('lib/hosting/responses');
const proxy=load('proxy').proxy, pdf=load('app/api/manual-pdf/route').POST, intake=load('app/api/signed-intake/route').POST;
function req(path,body,login=false){
 const headers={host:'fictional.invalid',origin,accept:'text/html'};
 if(!login)headers.cookie=s.sessionCookie+'='+token;
 if(body)Object.assign(headers,{'content-type':login?'application/x-www-form-urlencoded':'application/json','content-length':String(body.length)});
 const r=new Request(origin+path,{method:body?'POST':'GET',body,headers});r.nextUrl=new URL(r.url);return r;
}
const login=()=>proxy(req('/prototype-sign-in','email=rep%40example.test&password=fixture',true));
assert.equal((await login()).to,'/assigned-submissions');
assert.equal(await (await proxy(req('/assigned-submissions'))).text(),'pass');
assert.equal((await proxy(req('/api/assigned-session'))).status,204);
assert.equal((await proxy(req('/api/prototype-session'))).status,403);
assert.equal((await proxy(req('/'))).status,403);
assert.equal((await proxy(req('/sales-submission'))).status,403);
assert.deepEqual(await (await proxy(req('/api/assigned-submissions'))).json(),rows);
const read=(lead='lead')=>pdf(req('/api/manual-pdf',JSON.stringify({lead,client:'client',review:null})));
assert.equal((await read('other')).status,403);
for(const mode of ['queue','approve','return'])assert.equal((await intake(req('/api/signed-intake',JSON.stringify({mode,lead:null,client:null,id:mode==='queue'?null:sid})))).status,403);
assert.equal(calls,0);
assert.equal((await read()).status,200);
assert.equal((await intake(req('/api/signed-intake',JSON.stringify({mode:'review',lead:'lead',client:'client',id:null})))).status,200);
revoke=true;assert.equal((await read()).status,403);
assert.equal((await login()).status,403);
assert.equal((await proxy(req('/api/assigned-session'))).status,403);
rows=[assignment,assignment];assert.equal((await login()).status,503);
rows=[{...assignment,until:1}];assert.equal((await login()).status,503);
rows=[assignment];mismatch=true;assert.equal((await login()).status,503);
mismatch=false;env.YELLO_SALES_REVIEWER_IDS=actor;assert.equal((await login()).to,'/');
console.log('PASS assigned login, scope, session isolation, PDF, intake, Management denial, revocation, duplicate, expiry, mismatch, reviewer');
