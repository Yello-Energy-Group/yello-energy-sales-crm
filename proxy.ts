import { NextRequest, NextResponse } from "next/server";
import { hostedReview, sessionStatusPath, signInPath, signOutPath } from "@/lib/hosting/profile";
import { privateHeaders, reviewError } from "@/lib/hosting/responses";
import { plainReviewDocumentCsp, renderSignInDocument, reviewDocumentCsp } from "@/lib/hosting/review-document";
import { createHash } from "node:crypto";
import { allocatorRoster, allocateLead, decisionBinding, ownerReview, repLeadAccess, singleApproval, assignments, currentAdmission, isReadMethod, passwordSignIn, requestToken, retireReview, reviewConfig, reviewOrigin, sameHost, sameOrigin, sessionCookie, verifyReview } from "@/lib/hosting/session";

const leadSignIn=signInPath+"?view=lead";
const leadPath="/lead-creation";
const leadForm=leadPath+"?mode=rep";
const decisionPath = "/approvals";
const submissionPath = "/sales-submission";
const formLimit = 8192;
const signInNotices = {
  malformed: "Check your email and password and submit the sign-in form again.",
  rejected: "Sales CRM sign-in was rejected.",
  excluded: "No active Sales access for this account.",
  throttled: "Too many sign-in attempts. Try again shortly.",
  unverified: "The Sales CRM session could not be verified. Try again.",
  "review-unavailable": "Sales CRM review is temporarily unavailable. Retry before signing in.",
  unavailable: "Sales CRM sign-in is temporarily unavailable.",
} as const;
const signOutRetryPath = `${signOutPath}?notice=unavailable`;

function documentResponse(document: string, status: number, extra: Record<string, string> = {}) {
  return new NextResponse(document, {
    status,
    headers: {
      ...privateHeaders, "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": plainReviewDocumentCsp, ...extra,
    },
  });
}

function html(title: string, body: string, status: number) {
  return documentResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body><main><h1>${title}</h1>${body}</main></body></html>`, status);
}

function signInForm(status = 200, message = "", retryAfter: string | null = null, action: string = signInPath) {
  return documentResponse(renderSignInDocument(action, message), status, {
    "Content-Security-Policy": reviewDocumentCsp,
    ...(retryAfter ? { "Retry-After": retryAfter } : {}),
  });
}

function retrySignOut(status = 200) {
  return html("Sales CRM sign-out", `${status === 503 ? '<p role="alert">The provider could not confirm sign-out. Retry to finish signing out.</p>' : ""}
    <form method="post" action="${signOutPath}"><button type="submit">${status === 503 ? "Retry sign-out" : "Sign out"}</button></form>`, status);
}

function redirect(origin: string, path: string, token?: string) {
  const result = NextResponse.redirect(new URL(path, origin), { status: 303, headers: privateHeaders });
  if (token !== undefined) {
    result.cookies.set(sessionCookie, token, {
      httpOnly: true, secure: true, sameSite: "strict", path: "/", ...(token ? {} : { maxAge: 0 }),
    });
  }
  return result;
}

async function readCredentials(request: NextRequest) {
  const contentType = request.headers.get("content-type");
  if (!/^application\/x-www-form-urlencoded(?:\s*;\s*charset=utf-8)?$/i.test(contentType ?? "")) {
    return { status: 415, message: "Use the Sales CRM sign-in form." } as const;
  }
  const length = request.headers.get("content-length") ?? "";
  if (!/^[1-9]\d*$/.test(length) || !request.body) return { status: 400, message: "Incomplete sign-in form." } as const;
  const expected = Number(length);
  if (expected > formLimit) return { status: 413, message: "The sign-in form is too large." } as const;
  const reader = request.body.getReader();
  const buffer = new Uint8Array(expected);
  let total = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Sign-in form read deadline")), 2000);
  });

  try {
    for (;;) {
      const { value, done } = await Promise.race([reader.read(), deadline]);
      if (done) break;
      if (total + value.length > expected) return { status: 400, message: "Invalid sign-in form length." } as const;
      buffer.set(value, total);
      total += value.length;
    }
    if (total !== expected) return { status: 400, message: "Incomplete sign-in form." } as const;
    const pairs = new TextDecoder("utf-8", { fatal: true }).decode(buffer).split("&");
    if (pairs.length !== 2) return { status: 400, message: "Enter your email and password." } as const;
    const decode = (part: string) => decodeURIComponent(part.replaceAll("+", " "));
    const fields = new Map(pairs.map((pair) => {
      const divider = pair.indexOf("=");
      if (divider < 1) throw new Error("Malformed sign-in field");
      return [decode(pair.slice(0, divider)), decode(pair.slice(divider + 1))] as const;
    }));
    const email = fields.get("email");
    const password = fields.get("password");
    if (fields.size !== 2 || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email) ||
      !password || password.length > 1024) {
      return { status: 400, message: "Enter your email and password." } as const;
    }
    return { email, password };
  } catch {
    return { status: 400, message: "Incomplete sign-in form." } as const;
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
  }
}

function isDocument(request: NextRequest) {
  return request.method === "GET" && !request.headers.has("rsc") && !request.headers.has("next-router-prefetch") &&
    request.headers.get("accept")?.includes("text/html") && !request.nextUrl.pathname.startsWith("/_next/") &&
    !request.nextUrl.pathname.startsWith("/api/") && !/\.[a-z0-9]+$/i.test(request.nextUrl.pathname);
}

export async function proxy(request: NextRequest) {
  if (!hostedReview) return NextResponse.next();

  const origin = reviewOrigin();
  const config = reviewConfig(origin);
  const path = request.nextUrl.pathname;
  const safe = isReadMethod(request.method);
  const document = isDocument(request);
  const formNavigation = request.method === "POST" && request.headers.get("sec-fetch-mode") === "navigate";
  if (!config) {
    if (formNavigation && origin && (path === signInPath || path === signOutPath) && sameOrigin(request.headers, origin)) {
      const retryPath = path === signInPath ? `${signInPath}?notice=review-unavailable` : signOutRetryPath;
      return redirect(origin.origin, retryPath);
    }
    return document ? html("Sales CRM review unavailable", "", 503) : reviewError("unavailable");
  }
  // Only this build's generated URL may forward page navigation to the branch.
  // Never copy a query string, credential, form submission or API request.
  if (document && process.env.YELLO_SALES_REVIEW_ORIGIN === "vercel-preview" &&
      process.env.VERCEL_GIT_COMMIT_REF === "codex/signed-sales-handoff" &&
      request.headers.get("host") === process.env.VERCEL_URL &&
      !sameHost(request.headers, config) &&
      (path === "/" || path === signInPath || path === "/assigned-submissions" || path === "/assigned-approval" ||
       path === submissionPath || path === decisionPath || path === leadPath || path === "/rep-leads")) {
    return redirect(config.origin, path);
  }
  if (!sameHost(request.headers, config) || (!safe && !sameOrigin(request.headers, config))) return reviewError("origin");
  if (path === "/_next/image") return new NextResponse(null, { status: 404, headers: privateHeaders });

  const token = requestToken(request.headers);
  if (path === signOutPath) {
    if (request.method === "GET") return retrySignOut(request.nextUrl.searchParams.get("notice") === "unavailable" ? 503 : 200);
    if (request.method !== "POST") return new NextResponse(null, { status: 405, headers: privateHeaders });
    if (await retireReview(config, token)) return redirect(config.origin, signInPath, "");
    return formNavigation ? redirect(config.origin, signOutRetryPath) : retrySignOut(503);
  }

  const signIn = path === signInPath;
  const wantsAllocation = signIn && request.nextUrl.searchParams.get("view")==="allocate";
  const allocationPage=leadPath+"?mode=allocate";
  const wantsLead = signIn && request.nextUrl.searchParams.get("view")==="lead";
  const wantsList = signIn && request.nextUrl.searchParams.get("view")==="leads";
  const leadTarget = wantsList ? "/rep-leads?mode=rep" : leadForm;
  const action = wantsAllocation ? signInPath+"?view=allocate" : wantsList ? signInPath+"?view=leads" : wantsLead ? leadSignIn : signInPath;
  const noticePath = action + (wantsAllocation || wantsLead || wantsList ? "&notice=" : "?notice=");
  if (signIn && !safe && request.method !== "POST") {
    return new NextResponse(null, { status: 405, headers: privateHeaders });
  }
  const fields = signIn && request.method === "POST" ? await readCredentials(request) : null;
  if (fields?.status !== undefined) return formNavigation
    ? redirect(config.origin, noticePath+"malformed")
    : signInForm(fields.status, fields.message, null, action);

  const admission = await verifyReview(config, token);
  const kind = currentAdmission(admission);
  if (signIn) {
    const failure = (name: keyof typeof signInNotices, status: number, retryAfter?: string | null) => formNavigation
      ? redirect(config.origin, noticePath+name)
      : signInForm(status, signInNotices[name], retryAfter, action);
    if (wantsAllocation && await allocatorRoster(config,token,admission))return redirect(config.origin,allocationPage);
    if ((wantsLead || wantsList) && await repLeadAccess(config,token,admission)) return redirect(config.origin,leadTarget);
    if (kind === "admitted") return redirect(config.origin, "/");
    if (kind === "unavailable") return failure("review-unavailable", 503);
    if (kind === "excluded") {
      try {
        if ((await assignments(config, token, admission)).length) return redirect(config.origin, submissionPath);
        if (await singleApproval(config, token, admission)) return redirect(config.origin, decisionPath);
        if (await repLeadAccess(config,token,admission)) return redirect(config.origin,leadForm);
        if (!wantsAllocation && await allocatorRoster(config,token,admission))return redirect(config.origin,allocationPage);
        if (await ownerReview(config,token,admission,"access")) return redirect(config.origin,decisionPath);
      } catch { return failure("review-unavailable", 503); }
    }
    if (!fields) {
      if (kind === "excluded") return failure("excluded", 403);
      const notice = request.method === "GET" ? request.nextUrl.searchParams.get("notice") : null;
      const message = notice && Object.hasOwn(signInNotices, notice) ? signInNotices[notice as keyof typeof signInNotices] : "";
      return signInForm(200, message, null, action);
    }
    try {
      const result = await passwordSignIn(config, fields.email, fields.password);
      if (result.kind === "rejected") return failure("rejected", 401);
      if (result.kind === "throttled") return failure("throttled", 429, result.retryAfter);
      const verified = await verifyReview(config, result.token);
      const nextAdmission = currentAdmission(verified);
      if (wantsAllocation && await allocatorRoster(config,result.token,verified))return redirect(config.origin,allocationPage,result.token);
      if ((wantsLead || wantsList) && await repLeadAccess(config,result.token,verified))
        return redirect(config.origin,leadTarget,result.token);
      if (nextAdmission === "excluded") {
        try {
          if ((await assignments(config, result.token, verified)).length)
            return redirect(config.origin, submissionPath, result.token);
          if (await singleApproval(config, result.token, verified))
            return redirect(config.origin, decisionPath, result.token);
          if (await repLeadAccess(config,result.token,verified))
            return redirect(config.origin,leadForm,result.token);
          if (!wantsAllocation && await allocatorRoster(config,result.token,verified))return redirect(config.origin,allocationPage,result.token);
          if (await ownerReview(config,result.token,verified,"access")) return redirect(config.origin,decisionPath,result.token);
        } catch {
          await retireReview(config, result.token);
          return failure("review-unavailable", 503);
        }
      }
      if (nextAdmission === "admitted") return redirect(config.origin, "/", result.token);
      await retireReview(config, result.token);
      if (nextAdmission === "excluded") return failure("excluded", 403);
      return failure("unverified", nextAdmission === "inactive" ? 401 : 503);
    } catch {
      return failure("unavailable", 503);
    }
  }

  // Retire the standalone pages. A bookmark never grants access or forwards a POST.
  if (safe && (path === "/assigned-submissions" || path === "/assigned-approval"))
    return redirect(config.origin, path === "/assigned-submissions" ? submissionPath : decisionPath);
  const assignedStatus = path === "/api/assigned-session";
  const approvalStatus = path === "/api/approval-session";
  const asset = safe && (path === "/yello-energy-group-logo.jpg" ||
    /^\/_next\/static\/[a-zA-Z0-9_./~%()\[\]-]+\.(js|css|woff2)$/.test(path));
  if(path==="/api/reviewer-assignment"){
    try{
      if(request.nextUrl.search||request.headers.get("sec-fetch-site")!=="same-origin"||
        request.headers.get("x-sales-owner")!=="1")return reviewError("excluded");
      const binding=createHash("sha256").update("review-owner-v1:"+token).digest("hex");
      if(request.method==="GET"){
        const result=await ownerReview(config,token,admission,"list");
        if(!result||!("rows" in result))return reviewError("excluded");
        return NextResponse.json({...result,binding},{headers:privateHeaders});
      }
      if(request.method!=="POST"||request.headers.get("content-type")!=="application/json"||
        !/^[1-9][0-9]{1,2}$/.test(request.headers.get("content-length")??""))return reviewError("excluded");
      const body=await request.json();
      if(!body||Object.keys(body).sort().join(",")!=="binding,choice,entry,expected,mode,version"||
        body.binding!==binding||!["assign","revoke"].includes(body.mode)||
        typeof body.choice!=="string"||typeof body.entry!=="string")return reviewError("excluded");
      const saved=await ownerReview(config,token,admission,body.mode,body);
      return saved?new NextResponse(null,{status:204,headers:privateHeaders}):reviewError("excluded");
    }catch{return reviewError("unavailable");}
  }
  if(safe&&(approvalStatus||(kind==="excluded"&&path===decisionPath))&&(kind==="admitted"||kind==="excluded")){
    try{
      if(await ownerReview(config,token,admission,"access")){
        if(approvalStatus)return new NextResponse(null,{status:204,headers:{...privateHeaders,"X-Sales-View":"owner"}});
        const next=NextResponse.next();
        for(const [name,value] of Object.entries(privateHeaders))next.headers.set(name,value);
        return next;
      }
    }catch{return reviewError("unavailable");}
  }
  if (kind === "admitted" && safe && (assignedStatus || approvalStatus))
    return new NextResponse(null, {status:204, headers:{...privateHeaders,"X-Sales-View":"prototype"}});
  const allowPage = () => {
    const next = NextResponse.next();
    for (const [name,value] of Object.entries(privateHeaders)) next.headers.set(name,value);
    return next;
  };
  if(path==="/api/lead-allocation"||path==="/api/allocator-session"||
     (path===leadPath&&request.nextUrl.searchParams.get("mode")==="allocate")){
    if(path===leadPath&&document&&kind==="inactive")return redirect(config.origin,signInPath+"?view=allocate");
    const roster=await allocatorRoster(config,token,admission);
    if(!roster)return reviewError("excluded");
    if(path===leadPath)return safe&&request.nextUrl.search==="?mode=allocate"?allowPage():reviewError("excluded");
    if(request.nextUrl.search||request.headers.get("sec-fetch-site")!=="same-origin")return reviewError("excluded");
    if(path==="/api/allocator-session")return safe?new NextResponse(null,{status:204,headers:privateHeaders}):reviewError("excluded");
    if(request.method==="GET")return NextResponse.json(roster.map(({selection,name})=>({selection,name})),{headers:privateHeaders});
    if(request.method!=="POST"||request.headers.get("content-type")!=="application/json"||
       request.headers.has("content-encoding")||!request.body)return reviewError("excluded");
    try{
      const reader=request.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
      let size=0,raw="";
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.length;
        if(size>32768){await reader.cancel();return reviewError("excluded")}
        raw+=decoder.decode(value,{stream:true});
      }
      const row=await allocateLead(config,token,admission,roster,JSON.parse(raw+decoder.decode()));
      if(!row)return reviewError("excluded");
      return NextResponse.json(row,{headers:privateHeaders});
    }catch{return reviewError("unavailable")}
  }

  if(document&&path===leadPath&&!request.nextUrl.search&&await allocatorRoster(config,token,admission))return redirect(config.origin,allocationPage);
  const leadStatus=safe && path==="/api/lead-session";
  if((path==="/rep-leads" || path==="/client-profile") && kind==="excluded" && document && !request.nextUrl.search && await repLeadAccess(config,token,admission))
    return redirect(config.origin,"/rep-leads?mode=rep");
  if(path==="/client-profile/lead" && request.nextUrl.searchParams.get("mode")!=="rep")
    return reviewError("excluded");
  if ((path==="/rep-leads" || path==="/client-profile/lead") && request.nextUrl.searchParams.get("mode")==="rep") {
    if(document && kind==="inactive")return redirect(config.origin,signInPath+"?view=leads");
    if(!safe || !await repLeadAccess(config,token,admission))return reviewError("excluded");
    return allowPage();
  }
  if(leadStatus || (kind==="excluded" && safe && path===leadPath) ||
      (path==="/api/rep-lead" && request.method==="POST")){
    if(path===leadPath && request.nextUrl.searchParams.get("mode")!=="rep")return reviewError("excluded");
    if(!await repLeadAccess(config,token,admission))return reviewError("excluded");
    if(leadStatus)return new NextResponse(null,{status:204,headers:{...privateHeaders,"X-Sales-View":"lead"}});
    return allowPage();
  }
  if (kind === "excluded" && asset) {
    if(await allocatorRoster(config,token,admission))return allowPage();
    try {
      if ((await assignments(config,token,admission)).length || await singleApproval(config,token,admission) || await repLeadAccess(config,token,admission) || await ownerReview(config,token,admission,"access"))
        return allowPage();
      return reviewError("excluded");
    } catch { return reviewError("unavailable"); }
  }
  if (kind === "excluded" && (path === decisionPath || (safe && (approvalStatus || path === "/api/approval-detail")))) {
    try {
      if ((request.nextUrl.search && !safe) || (request.method !== "GET" && request.method !== "POST")) return reviewError("excluded");
      const row = await singleApproval(config, token, admission);
      if (!row) return document && path === decisionPath
        ? html("No active Sales approval assignment",
            `<p>This account has no submission available for review.</p><a href="${signInPath}">Return to Sales sign-in</a> · <a href="${signOutPath}">Sign out</a>`, 403)
        : reviewError("excluded");
      const binding = decisionBinding(token,row);
      if (request.method === "POST") {
        if (row.status !== "pending" || request.headers.get("content-type") !== "application/x-www-form-urlencoded" ||
            !/^[1-9][0-9]?$/.test(request.headers.get("content-length") ?? "")) return reviewError("excluded");
        const body = await request.text();
        const mode = body === "binding=" + binding + "&decision=approve" ? "approve" :
          body === "binding=" + binding + "&decision=return" ? "return" : null;
        if (!mode) return reviewError("excluded");
        const saved = await singleApproval(config, token, admission, mode, row);
        if (!saved) return reviewError("excluded");
        // A new queue read may already select another sale. Acknowledge only
        // the exact decision checked by singleApproval in the write response.
        if (request.headers.get("accept") === "application/json")
          return NextResponse.json({binding,status:saved.status},{headers:privateHeaders});
        return redirect(config.origin, decisionPath);
      }
      if (approvalStatus) return new NextResponse(null,{status:204,headers:{...privateHeaders,"X-Sales-View":"decision"}});
      if (path === "/api/approval-detail")
        return NextResponse.json({sale:row.sale,revision:row.revision,client:row.client,outstanding:row.outstanding,
          status:row.status,binding}, {headers:privateHeaders});
      return allowPage();
    } catch { return reviewError("unavailable"); }
  }
  const assignedList = path === "/api/assigned-submissions";
  const repRead = safe && (path === submissionPath || assignedStatus || assignedList);
  const repPost = request.method === "POST" && (path === "/api/upload-contract" || path === "/api/manual-pdf" || path === "/api/signed-intake");
  if ((kind === "excluded" && (repRead || repPost)) ||
      (kind === "admitted" && safe && (assignedStatus || assignedList))) {
    try {
      const rows = await assignments(config, token, admission);
      if (!rows.length) return reviewError("excluded");
      if (assignedStatus) return new NextResponse(null, { status: 204, headers: {...privateHeaders,"X-Sales-View":"assignment"} });
      if (assignedList) return NextResponse.json(rows, { headers: privateHeaders });
      const next = NextResponse.next();
      for (const [name, value] of Object.entries(privateHeaders)) next.headers.set(name, value);
      return next;
    } catch { return reviewError("unavailable"); }
  }
  if (kind !== "admitted") {
    if (!document) return reviewError(kind);
    if (kind === "inactive") return redirect(config.origin, path + request.nextUrl.search === leadForm ? leadSignIn : signInPath);
    return kind === "excluded"
      ? html("Sales CRM reviewer access denied", `<a href="${signOutPath}">Sign out</a>`, 403)
      : html("Sales CRM review unavailable", `<a href="${signOutPath}">Sign out</a>`, 503);
  }
  if (path === sessionStatusPath) {
    return new NextResponse(null, { status: safe ? 204 : 405, headers: privateHeaders });
  }
  const result = NextResponse.next();
  for (const [name, value] of Object.entries(privateHeaders)) result.headers.set(name, value);
  return result;
}
