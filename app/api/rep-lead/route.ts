import { beginContract, qualification, reviewConfig, sameOrigin, requestToken, verifyReview, repLeadAccess, validRepLead, saveRepLead, reopenRepLead, listRepLeads } from "@/lib/hosting/session";
import { hostedReview } from "@/lib/hosting/profile";
import { dealActivity, dealActivityEnabled } from "@/lib/hosting/session";

const headers={"Cache-Control":"private, no-store"};
const fail=(status:number)=>new Response(null,{status,headers});
export async function POST(request:Request) {
  try {
    const config=reviewConfig();
    if(!hostedReview || process.env.VERCEL_ENV!=="preview" ||
       !config || !sameOrigin(request.headers,config) || request.headers.get("sec-fetch-site")!=="same-origin") return fail(403);
    if(request.headers.get("content-type")!=="application/json" || !request.body) return fail(400);
    const token=requestToken(request.headers);
    const admission=await verifyReview(config,token);
    if(!("until" in admission)||admission.until<=Date.now())return fail(403);
    const reader=request.body.getReader();
    const decoder=new TextDecoder("utf-8",{fatal:true});
    let size=0, text="";
    for (;;) {
      const part=await reader.read();
      if(part.done)break;
      size+=part.value.length;
      if(size>32768){await reader.cancel();return fail(413);}
      text+=decoder.decode(part.value,{stream:true});
    }
    const data=JSON.parse(text+decoder.decode());
    if(data?.action==="read-deal" || data?.action==="add-deal-note"){
      if(!dealActivityEnabled(token,admission) || !await repLeadAccess(config,token,admission))return fail(403);
      const result=await dealActivity(config,token,admission,data);
      if(!await repLeadAccess(config,token,admission)||admission.until<=Date.now())return fail(403);
      return Response.json(result,{headers});
    }
    if(data?.action==="begin-contract"){
      if(Object.keys(data).length!==2 || !validRepLead(token,data.lead,true))return fail(400);
      if(admission.kind!=="excluded" || !await repLeadAccess(config,token,admission))return fail(403);
      const row=await beginContract(config,token,admission,data.lead);
      if(!await repLeadAccess(config,token,admission)||row.until<=Date.now())return fail(403);
      return Response.json(row,{headers});
    }
    if(data?.action!==undefined){
      const {lead,action,previous,request:id}=data;
      if(!validRepLead(token,lead,true) ||
         !(action==="inspect" && Object.keys(data).length===2 ||
         action==="Qualified" && Object.keys(data).length===4 && ["New Lead","Working On It"].includes(previous)
         && typeof id==="string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)))return fail(400);
      if(!await repLeadAccess(config,token,admission))return fail(403);
      const row=await qualification(config,token,lead,action,previous??null,id??null);
      if(!await repLeadAccess(config,token,admission)||admission.until<=Date.now())return fail(403);
      if(row.status==="Qualified" && dealActivityEnabled(token,admission))
        return Response.json({...row,activity:true},{headers});
      return Response.json(row,{headers});
    }
    if(data?.list===true && Object.keys(data).length===1){
      if(!await repLeadAccess(config,token,admission))return fail(403);
      const leads=await listRepLeads(config,token);
      if(!await repLeadAccess(config,token,admission)||admission.until<=Date.now())return fail(403);
      return Response.json({leads},{headers});
    }
    if(typeof data?.lead==="string" && Object.keys(data).length===1){
      if(!validRepLead(token,data.lead))return fail(400);
      if(!await repLeadAccess(config,token,admission))return fail(403);
      const row=await reopenRepLead(config,token,data.lead);
      if(admission.until<=Date.now())return fail(403);
      return Response.json(row,{headers});
    }
    if(typeof data?.request!=="string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(data.request) ||
       Object.keys(data).length!==2 || !data.form || typeof data.form!=="object" || Array.isArray(data.form) ||
       Object.values(data.form).some(v=>typeof v!=="string"))return fail(400);
    if(!await repLeadAccess(config,token,admission))return fail(403);
    const saved=await saveRepLead(config,token,data.request,data.form);
    if(admission.until<=Date.now())return fail(403);
    return Response.json(saved,{headers});
  }catch{return fail(503);}
}
