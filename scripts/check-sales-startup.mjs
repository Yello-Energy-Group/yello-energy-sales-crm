import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = name => readFileSync(new URL("../components/"+name+".tsx",import.meta.url),"utf8");
const compile = name => ts.transpileModule(source(name),{compilerOptions:{
  target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX
}}).outputText;
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function check(page,endpoint,path){
  const listeners={},requests=[],views=[],redirects=[];
  let masked=true,timer;
  const ctx=vm.createContext({
    location:{pathname:path,replace:url=>redirects.push(url)},
    document:{documentElement:{setAttribute(){masked=true},removeAttribute(){masked=false}}},
    window:{addEventListener(k,f){(listeners[k]??=[]).push(f)},clearTimeout(){timer=null},setTimeout(fn){timer=fn}},
    fetch:(url,opts)=>new Promise(resolve=>{
      assert.equal(opts.cache,"no-store");
      requests.push({url,resolve});
    }),AbortSignal,exports:{},require:key=>({
      "react/jsx-runtime":{jsx:()=>null,jsxs:()=>null},
      react:{useEffect:fn=>fn(),useState:()=>["",v=>views.push(v)]},
      "@/lib/hosting/profile":{hostedReview:true,sessionStatusPath:"/api/prototype-session",signInPath:"/prototype-sign-in"}
    }[key]??{})
  });
  const fire=(k,persisted=true)=>listeners[k].forEach(f=>f({persisted}));
  const reply=(i,scope,status=204)=>requests[i].resolve(new Response(null,{status,headers:{"X-Sales-View":scope}}));
  vm.runInContext(compile("review-shell")+"\n;"+'this.startup=guard;',ctx);
  vm.runInContext(ctx.startup,ctx);
  vm.runInContext("(()=>{"+compile("sales-workspace")+"})();",ctx);
  ctx.exports.SalesWorkspace({page});
  fire("pageshow",false);
  assert.equal(masked,true);
  assert.deepEqual(requests.map(x=>x.url),[endpoint]);
  reply(0,page); await tick();
  assert.equal(masked,false);
  assert.equal(views.at(-1),page);
  assert.equal(ctx.window.__salesAdmission,undefined);
  timer();
  assert.equal(requests.length,2);
  reply(1,page==="decision"?"assignment":"decision");await tick();
  assert.equal(views.at(-1),"denied");
  fire("pagehide"); fire("pageshow");
  assert.equal(masked,true);
  assert.equal(requests.length,3);
  fire("pagehide"); fire("pageshow");
  reply(2,page);await tick();
  assert.equal(masked,true);
  assert.equal(views.at(-1),"");
  reply(3,"",403);await tick();
  assert.equal(masked,true);
  assert.deepEqual(redirects,["/prototype-sign-in"]);
  assert.equal(views.at(-1),"denied");
  console.log(page,"one overlapping request, fresh poll, role mismatch, stale response and revoked restore passed");
}
await check("assignment","/api/assigned-session","/sales-submission");
await check("decision","/api/approval-session","/approvals");
