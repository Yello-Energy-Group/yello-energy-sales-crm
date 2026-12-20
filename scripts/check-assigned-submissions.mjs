import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
// The pinned TypeScript 7 CLI no longer exports transpileModule.
const require=createRequire(import.meta.url);
const {transformSync}=require('next/dist/compiled/babel/core');
const origin='https://fictional.invalid', actor='11111111-1111-4111-8111-111111111111', sid='22222222-2222-4222-8222-222222222222';
const exp=Math.floor(Date.now()/1000)+600;
const env={YELLO_SALES_REVIEW_ORIGIN:origin,SUPABASE_URL:'https://bbkgwqoigmznxirztkii.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',YELLO_SALES_REVIEWER_IDS:sid,NEXT_PUBLIC_YELLO_HOSTED_REVIEW:'1'};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const token=enc({alg:'fixture'})+'.'+enc({sub:actor,session_id:sid,exp})+'.fixture';
const assignment={lead:'lead',client:'client',sale:'sale',until:exp*1000};
let rows=[assignment], mismatch=false, revoke=false,calls=0, intakeRows=[], browser,reviewRpc;
async function provider(url,opts){
 if(url==='/api/signed-intake')return browser(opts);
 if(url.includes('/auth/v1/token'))return Response.json({access_token:token});
 if(url.includes('/logout'))return new Response(null,{status:204});
 assert.equal(opts.headers.Authorization,'Bearer '+token);
 if(url.endsWith('prototype_session'))return Response.json({actor,session_id:mismatch?actor:sid,expires_at:exp,not_after:null});
 if(url.endsWith('assigned_submissions'))return Response.json(rows);
 if(reviewRpc && url.endsWith('signed_intake'))return Response.json(reviewRpc(JSON.parse(opts.body)));
 if(url.endsWith('manual_pdf')||url.endsWith('signed_intake')){
   calls++;
   if(revoke)rows=[];
   return Response.json(url.endsWith('signed_intake')?intakeRows:[]);
 }
 throw Error();
}
class NextResponse extends Response{
 static next(){return new Response('pass')}
 static redirect(url){return {to:url.pathname, cookies:{set(){}}}}
}
const modules={'node:crypto':{createHash},'server-only':{},'next/server':{NextResponse},'@/lib/hosting/review-document':{renderSignInDocument:(_,msg)=>msg}};
function load(path){
 const exports={};
 const src=readFileSync(new URL('../'+path+'.ts',import.meta.url),'utf8');
 vm.runInNewContext(transformSync(src,{filename:path+'.ts',babelrc:false,configFile:false,
   presets:[require('next/dist/compiled/babel/preset-typescript')],
   plugins:[require('next/dist/compiled/babel/plugin-transform-modules-commonjs')]}).code,
 {exports,require:k=>modules[k.replace('./','@/lib/hosting/')],Response,Buffer,URL,TextDecoder,AbortSignal,fetch:provider,process:{env},setTimeout,clearTimeout});
 modules['@/'+path]=exports;return exports;
}
load('lib/hosting/profile');const s=load('lib/hosting/session');load('lib/hosting/responses');
const proxy=load('proxy').proxy, pdf=load('app/api/manual-pdf/route').POST, intake=load('app/api/signed-intake/route').POST;
function req(path,body,login=false){
 const host=env.VERCEL_URL??'fictional.invalid';
 const headers={host,origin:'https://'+host,accept:'text/html'};
 if(!login || path==='/approvals')headers.cookie=s.sessionCookie+'='+token;
 if(body)Object.assign(headers,{'content-type':login?'application/x-www-form-urlencoded':'application/json','content-length':String(body.length)});
 const r=new Request(headers.origin+path,{method:body?'POST':'GET',body,headers});r.nextUrl=new URL(r.url);return r;
}
const login=()=>proxy(req('/prototype-sign-in','email=rep%40example.test&password=fixture',true));
assert.equal((await login()).to,'/sales-submission');
assert.equal((await proxy(req('/assigned-submissions'))).to,'/sales-submission');
assert.equal((await proxy(req('/assigned-approval'))).to,'/approvals');
assert.equal((await proxy(req('/api/assigned-session'))).headers.get('X-Sales-View'),'assignment');
assert.equal(await (await proxy(req('/sales-submission'))).text(),'pass');
assert.equal((await proxy(req('/api/assigned-session'))).status,204);
assert.equal((await proxy(req('/api/prototype-session'))).status,403);
assert.equal((await proxy(req('/'))).status,403);
assert.equal((await proxy(req('/approvals'))).status,403);
assert.deepEqual(await (await proxy(req('/api/assigned-submissions'))).json(),rows);
const read=(lead='lead')=>pdf(req('/api/manual-pdf',JSON.stringify({lead,client:'client',review:null})));
assert.equal((await read('other')).status,403);
for(const mode of ['queue','approve','return'])assert.equal((await intake(req('/api/signed-intake',JSON.stringify({mode,lead:null,client:null,id:mode==='queue'?null:sid})))).status,403);
assert.equal(calls,0);
assert.equal((await read()).status,200);
assert.equal((await intake(req('/api/signed-intake',JSON.stringify({mode:'review',lead:'lead',client:'client',id:null})))).status,200);
const {submitHandoff}=load('lib/hosting/handoff-status');
const direct={id:sid,sale:'sale',revision:2,client:'client',kind:'Approved Submission',outstanding:[],status:'ready'};
const exception={...direct,kind:'Management Approval Submission',outstanding:['Missing file']};
const declare=row=>submitHandoff(row,'declare','lead','client');
let attempts=[];
browser=async ({body})=>{
 const {mode,id}=JSON.parse(body);
 attempts.push([mode,id]);
 const result=await intake(req('/api/signed-intake',body));
 if(mode==='declare'&&result.ok)throw Error('Lost acknowledgement');
 return result;
};
intakeRows=[{...direct,status:'received'}];
assert.equal((await declare(direct)).status,'received');
assert.deepEqual(attempts,[['declare',sid],['review',null]]);
intakeRows=[{...exception,status:'pending'}];
assert.equal((await declare(exception)).status,'pending');
for(const invalid of [{status:'pending'},{status:'ready'},{status:'received',revision:1},{status:'received',id:actor}]){
 attempts=[];intakeRows=[{...direct,...invalid}];
 await assert.rejects(declare(direct));
 assert.deepEqual(attempts,[['declare',sid],['review',null]]);
}
attempts=[];intakeRows=[{...direct,status:'received'}];revoke=true;
await assert.rejects(declare(direct));
assert.deepEqual(attempts,[['declare',sid]]);
rows=[assignment];intakeRows=[];
console.log('PASS exact receipt recovery, pending approval, no false success, no replay or read after denial');
revoke=true;assert.equal((await read()).status,403);
assert.equal((await login()).status,403);
assert.equal((await proxy(req('/api/assigned-session'))).status,403);
rows=[assignment,assignment];assert.equal((await login()).status,503);
rows=[{...assignment,until:1}];assert.equal((await login()).status,503);
rows=[assignment];mismatch=true;assert.equal((await login()).status,503);
mismatch=false;env.YELLO_SALES_REVIEWER_IDS=actor;assert.equal((await login()).to,'/');
assert.equal((await proxy(req('/api/approval-session'))).headers.get('X-Sales-View'),'prototype');
env.YELLO_SALES_REVIEWER_IDS=sid;rows=[];
Object.assign(env,{VERCEL:'1',VERCEL_ENV:'preview',VERCEL_TARGET_ENV:'preview',VERCEL_URL:'fictional.vercel.app',
 VERCEL_PROJECT_ID:'prj_wPPiZDXXXNGXMTiFi4U9ZyeyKeIC',YELLO_ASSIGNED_APPROVAL:'1',YELLO_SALES_REVIEW_ORIGIN:'vercel-preview'});
const pending={...exception,revision:1,status:'pending',assignment:'a'.repeat(64)};
let decision={...pending},writes=0,changeQueue=false,wrongResult=false,wrongAssignment=false;
reviewRpc=({p_mode,p_id})=>{
 if(p_mode==='queue')return decision?[decision]:[];
 assert.equal(p_id,decision.id);
 const [action,digest]=p_mode.split(':');
 assert.equal(p_mode,action+':'+decision.assignment);
 assert.equal(digest,decision.assignment);
 assert(['approve','return'].includes(action));
 writes++;
 const saved={...decision,status:action==='return'?'returned':'received'};
 decision=changeQueue?{...decision,id:actor,sale:'next'}:saved;
 return [wrongResult?{...saved,revision:7}:wrongAssignment?{...saved,assignment:'b'.repeat(64)}:saved];
};
assert.equal((await login()).to,'/approvals');
assert.equal((await proxy(req('/api/approval-session'))).headers.get('X-Sales-View'),'decision');
assert.equal((await proxy(req('/sales-submission'))).status,403);
assert.equal(await (await proxy(req('/approvals'))).text(),'pass');
const detail=await (await proxy(req('/api/approval-detail'))).json();
assert(!('id' in detail));assert(!JSON.stringify(detail).includes(token));
assert(!JSON.stringify(detail).includes(pending.assignment));
const approve=()=>proxy(req('/approvals','binding='+detail.binding+'&decision=approve',true));
decision.assignment='b'.repeat(64);
assert.equal((await approve()).status,403);
decision.assignment=undefined;
assert.equal((await approve()).status,403);
assert.equal(writes,0);
decision={...pending};
decision.revision=2;
assert.equal((await approve()).status,403);
decision.revision=1;
assert.equal((await approve()).to,'/approvals');
assert.equal(decision.status,'received');
assert.equal(writes,1);
const submit=async action=>{
 const request=req('/approvals','binding='+detail.binding+'&decision='+action,true);
 request.headers.set('accept','application/json');
 return proxy(request);
};
decision={...pending};changeQueue=true;
const ack=await submit('return');
assert.equal(ack.status,200);
assert.deepEqual(await ack.json(),{binding:detail.binding,status:'returned'});
assert.equal(decision.sale,'next');
assert.equal((await submit('return')).status,403);
assert.equal(writes,2);
decision={...pending};wrongResult=true;
assert.equal((await submit('approve')).status,403);
decision={...pending};wrongResult=false;wrongAssignment=true;
assert.equal((await submit('return')).status,403);
console.log('PASS exact reviewer confirmation despite queue changes, stale replay and mismatched receipt denied');
decision=null;
const closed=await proxy(req('/approvals'));
assert.equal(closed.status,403);
assert.match(closed.headers.get('content-type'),/^text\/html/);
assert.match(closed.headers.get('cache-control'),/no-store/);
const deniedPage=await closed.text();
assert.match(deniedPage,/href="\/prototype-sign-in"/);
assert(!deniedPage.includes(detail.binding) && !deniedPage.includes(token));
for(const request of [req('/api/approval-detail'),req('/approvals','binding='+detail.binding+'&decision=approve',true)]){
 const denied=await proxy(request);
 assert.equal(denied.status,403);
 assert.equal((await denied.json()).code,'excluded');
}
console.log('PASS expired assignment keeps the browser on a private 403 page and rejects API reads and stale decisions');
env.YELLO_SALES_REVIEWER_IDS=actor;
decision={...pending};changeQueue=false;wrongAssignment=false;
const fullQueue=async()=> {
 const result=await intake(req('/api/signed-intake',JSON.stringify({mode:'queue',id:null,lead:null,client:null})));
 assert.equal(result.status,200);
 const [row]=await result.json();
 assert(!JSON.stringify(row).includes(decision.assignment));
 assert(!JSON.stringify(row).includes(token));
 return row;
};
const prior=await fullQueue(),before=writes;
decision.assignment='c'.repeat(64);
await assert.rejects(submitHandoff(prior,'return',null,null));
assert.equal(writes,before);
const fresh=await fullQueue();
assert.notEqual(fresh.binding,prior.binding);
assert.equal((await submitHandoff(fresh,'return',null,null)).status,'returned');
assert.equal(writes,before+1);
console.log('PASS both reviewer routes deny stale reassignment, fresh full reviewer decision carries current assignment');
console.log('PASS assigned login, scope, session isolation, PDF, intake, Management denial, revocation, duplicate, expiry, mismatch, reviewer');
