import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { setTimeout as pause } from "node:timers/promises";
import { excluded, form, reviewerA, reviewerB } from "./hosting-stage-one-http.mjs";

const publicImage = "/yello-energy-group-logo.jpg";
const proposalImage = "/proposal/technology-hero-v3.png";
const signIn = "/prototype-sign-in";
const signOut = "/prototype-sign-out";
const protectedPage = "/gp-protection";
const status = "/api/prototype-session";
const prerequisites = {
  dealId: "preview-residential", siteType: "Residential", systemType: "PV", dwellingType: "Torrens Title",
  phaseType: "Single Phase", roofType: "Tile", height: "Single", checksDone: true,
};
const params = new URLSearchParams(prerequisites);
const pricing = [`/api/pricelist?${params}`, `/api/pricing-options?${params}`];

function privateResponse(response) {
  assert.match(response.headers["cache-control"] ?? "", /\bprivate\b/);
  assert.match(response.headers["cache-control"] ?? "", /\bno-store\b/);
  assert.doesNotMatch(response.headers["cache-control"] ?? "", /\b(?:public|immutable)\b/);
}

function code(response, expectedStatus, expectedCode) {
  assert.equal(response.status, expectedStatus);
  privateResponse(response);
  assert.match(response.headers["content-type"], /application\/json/);
  assert.equal(JSON.parse(response.body).code, expectedCode);
}

function authDocument(response, expectedStatus) {
  assert.equal(response.status, expectedStatus);
  privateResponse(response);
  assert.equal(response.headers["content-type"], "text/html; charset=utf-8");
  assert.equal(response.headers["referrer-policy"], "strict-origin");
  assert.equal(response.headers["x-content-type-options"], "nosniff");
  return response.body.toString();
}

function plainDocument(response, expectedStatus) {
  const html = authDocument(response, expectedStatus);
  assert.equal(response.headers["content-security-policy"], "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  assert.match(html, /<\/head><body><main><h1>/);
  assert.doesNotMatch(html, /<style\b/);
  return html;
}

function styledDocument(response, expectedStatus) {
  const html = authDocument(response, expectedStatus);
  const styles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)];
  assert.equal(styles.length, 1);
  assert.ok(styles[0].index < html.indexOf("</head>"));
  const hash = createHash("sha256").update(styles[0][1]).digest("base64");
  assert.equal(response.headers["content-security-policy"],
    `default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; style-src 'sha256-${hash}'`);
  assert.doesNotMatch(html, /<(?:script|link|img|iframe)\b|\sstyle="/i);
  return html;
}

async function fixtureDeadline(promise, context) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Verification was not observed for ${context}.`)), 5000);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

export async function checkUnconfiguredHostedAuth({ origin, request }, trustedOrigin) {
  const native = { origin, accept: "text/html", "sec-fetch-mode": "navigate", "Content-Type": "application/x-www-form-urlencoded" };
  for (const [path, notice, body] of [
    [signIn, "review-unavailable", form(reviewerA.email)], [signOut, "unavailable", ""],
  ]) {
    const submit = (headers) => request(path, { method: "POST", headers, body });
    const response = await submit(native);
    if (trustedOrigin) {
      assert.equal(response.status, 303);
      privateResponse(response);
      assert.equal(response.headers.location, `${origin}${path}?notice=${notice}`);
      assert.equal(response.headers["set-cookie"], undefined);
      const document = await request(`${path}?notice=${notice}`, { headers: { accept: "text/html" } });
      assert.match(plainDocument(document, 503), /<h1>Sales CRM review unavailable<\/h1>/);
      code(await submit({ ...native, host: "other.example.test" }), 503, "unavailable");
      code(await submit({ ...native, origin: "https://other.example.test" }), 503, "unavailable");
      code(await submit({ ...native, "sec-fetch-mode": "cors" }), 503, "unavailable");
    } else {
      code(response, 503, "unavailable");
    }
  }
  code(await request("/api/deal-quote", { method: "POST", headers: native, body: "synthetic" }), 503, "unavailable");
}

export async function checkProfileIdentityAndDocuments(page, origin) {
  const key = "yeg-client-profile-register-review-v1";
  await page.goto(origin + "/client-profile");
  const original = await page.evaluate((key) => localStorage.getItem(key), key);
  const register = page.getByRole("table", { name: "Client profiles" });
  const openSaved = async (name, leadId) => {
    const row = register.getByRole("row").filter({ hasText: name }).filter({ hasText: leadId });
    await row.getByRole("button", { name, exact: true }).click();
    await page.getByRole("heading", { name, exact: true }).waitFor();
  };
  const allClients = page.getByRole("button", { name: /All Clients/ });
  const openDocuments = () => page.getByRole("navigation", { name: "Client profile sections" })
    .getByRole("button", { name: /^Documents/ }).click();
  try {
    await page.evaluate((key) => localStorage.removeItem(key), key);
    await page.reload();
    await openSaved("Aarav Sharma", "PL-001245");
    await allClients.click();
    await register.waitFor();
    const [aarav] = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
    assert.equal(aarav.clientId, "CID-001245");
    assert.equal(aarav.leadId, "PL-001245");
    // Simulate the saved pair written by earlier previews, including a user edit.
    await page.evaluate(({ key, aarav }) => localStorage.setItem(key, JSON.stringify([
      { ...aarav, leadId: "PL-001000", preferredName: "Aarav Edited" },
    ])), { key, aarav });
    await page.goto(origin + "/lead-management");
    await page.getByRole("link", { name: "Ava Morgan", exact: true }).click();
    await page.getByRole("heading", { name: "Ava Morgan", exact: true }).waitFor();
    await page.getByRole("textbox", { name: /Preferred Name/ }).first().fill("Ava Edited");
    await openDocuments();
    const upload = page.locator("#profile-file");
    await upload.setInputFiles({ name: "Ava bill.pdf", mimeType: "application/pdf", buffer: Buffer.from("Synthetic bill") });
    await page.getByText("Electricity Bill · Linked to CID-001000", { exact: true }).waitFor();
    await allClients.click();
    await openSaved("Aarav Edited", "PL-001245");
    await openDocuments();
    assert.equal(await page.getByText("Ava bill.pdf", { exact: true }).count(), 0);
    await upload.setInputFiles({ name: "Aarav bill 2.pdf", mimeType: "application/pdf", buffer: Buffer.from("Second synthetic bill") });
    await page.locator(".cp-file-list article").filter({ hasText: "Aarav bill 2.pdf" })
      .getByText("Electricity Bill · Linked to CID-001245", { exact: true }).waitFor();
    await allClients.click();
    await openSaved("Ava Edited", "PL-001000");
    await openDocuments();
    await page.getByText("Ava bill.pdf", { exact: true }).waitFor();
    assert.equal(await page.getByText("Aarav bill 2.pdf", { exact: true }).count(), 0);
    await page.goto(origin + "/client-profile?leadId=PL-001000");
    await page.getByRole("heading", { name: "Ava Edited", exact: true }).waitFor();
    await page.goto(origin + "/client-profile?leadId=PL-001245");
    await page.getByRole("heading", { name: "Aarav Edited", exact: true }).waitFor();
  } finally {
    await page.evaluate(({ key, original }) => {
      if (original === null) localStorage.removeItem(key);
      else localStorage.setItem(key, original);
    }, { key, original });
  }
}

export async function checkHostedAccess(ingress, provider, authNavigation) {
  const { origin, request } = ingress;
  const submit = (path, body, headers = {}) => request(path, {
    method: "POST", headers: { origin, "Content-Type": "application/x-www-form-urlencoded", ...headers }, body,
  });
  const approved = provider.mint(reviewerA);
  const cookie = provider.browserCookie(approved);
  const removed = provider.browserCookie(provider.mint(excluded));
  const rsc = { rsc: "1", accept: "text/x-component" };
  const pageHeaders = { accept: "text/html" };
  const review = await request("/", { headers: { cookie, ...pageHeaders } });
  assert.equal(review.status, 200);
  assert.match(review.body.toString(), /<html\b[^>]*\bdata-review-pending\b/);
  assert.match(review.body.toString(), /Project Requirement/);
  for (const [path, content] of [[protectedPage, /CONTROLLED PRICING REGISTER/], ["/rep-leads", /Start the Conversation\./]]) {
    const page = await request(path, { headers: { cookie, ...pageHeaders } });
    assert.equal(page.status, 200);
    privateResponse(page);
    assert.match(page.body.toString(), content);
  }
  assert.match(review.headers["content-security-policy"], /frame-ancestors 'none'/);
  assert.equal(review.headers["referrer-policy"], "strict-origin");
  privateResponse(review);
  const script = review.body.toString().match(/src="(\/_next\/static\/[^"]+\.js)"/)?.[1];
  assert.ok(script, "No generated JavaScript asset was found in the hosted document.");
  for (const path of [script, publicImage, proposalImage]) {
    const asset = await request(path, { headers: { cookie } });
    assert.equal(asset.status, 200);
    privateResponse(asset);
    code(await request(path), 401, "inactive");
    code(await request(path, { headers: { cookie: removed } }), 403, "excluded");
  }
  assert.equal((await request("/_next/image?url=%2Fyello-energy-group-logo.jpg&w=640&q=75", { headers: { cookie } })).status, 404);
  const navigation = await request(protectedPage, { headers: pageHeaders });
  assert.equal(navigation.status, 303);
  assert.equal(navigation.headers.location, origin + signIn);
  assert.equal(navigation.headers["set-cookie"], undefined);
  let framePath = protectedPage;
  let frame = await request(framePath, { headers: { cookie, ...rsc } });
  if (frame.status === 307) {
    const canonical = new URL(frame.headers.location, origin);
    assert.equal(canonical.origin, origin);
    assert.equal(canonical.pathname, protectedPage);
    assert.ok(canonical.searchParams.has("_rsc"), "Only Next's same-route RSC normalization is expected.");
    framePath = canonical.pathname + canonical.search;
    frame = await request(framePath, { headers: { cookie, ...rsc } });
  }
  assert.equal(frame.status, 200);
  assert.match(frame.headers["content-type"], /text\/x-component/);
  const flight = frame.body.toString();
  assert.ok(flight.includes('"GpProtectionCalculator"') && flight.includes('"sourceSheet":"Battery Prices"'),
    "Approved Flight must carry the GP workspace and its reviewed source rows.");
  privateResponse(frame);
  code(await request(framePath, { headers: rsc }), 401, "inactive");
  code(await request(framePath, { headers: { ...rsc, cookie: removed } }), 403, "excluded");
  code(await request(protectedPage, { headers: { ...pageHeaders, cookie, host: "other.example.test" } }), 403, "origin");
  assert.equal((await request(status, { headers: { cookie } })).status, 204);

  for (const path of pricing) {
    code(await request(path), 401, "inactive");
    code(await request(path, { headers: { cookie: removed } }), 403, "excluded");
    const result = await request(path, { headers: { cookie } });
    assert.equal(result.status, 200);
    privateResponse(result);
    for (const [headers, expected] of [[{ cookie }, 200], [{}, 401], [{ cookie: removed }, 403]]) {
      const head = await request(path, { method: "HEAD", headers });
      assert.equal(head.status, expected);
      assert.equal(head.body.length, 0);
      privateResponse(head);
    }
  }
  const options = await request(pricing[0], { headers: { cookie } });
  const basePackageId = JSON.parse(options.body).packages[0]?.id;
  assert.ok(basePackageId);
  const quote = JSON.stringify({ prerequisites, basePackageId, extras: [], fixturePadding: "x".repeat(12000) });
  const post = { method: "POST", body: quote, headers: { "Content-Type": "application/json", origin, cookie } };
  let result = await request("/api/deal-quote", post);
  assert.equal(result.status, 200);
  privateResponse(result);
  assert.ok(JSON.parse(result.body).totalPrice > 0);
  code(await request("/api/deal-quote", { ...post, body: "malformed", headers: { ...post.headers, cookie: undefined } }), 401, "inactive");
  code(await request("/api/deal-quote", { ...post, body: "malformed", headers: { ...post.headers, cookie: removed } }), 403, "excluded");
  code(await request("/api/deal-quote", { ...post, headers: { ...post.headers, origin: "https://other.example.test" } }), 403, "origin");
  code(await submit(signIn, form(reviewerA.email), { origin: "https://other.example.test" }), 403, "origin");

  const priorProviderCalls = { ...provider.stats };
  const nativeForm = { ...pageHeaders, "sec-fetch-mode": "navigate" };
  for (const [path, body] of [[signIn, form(reviewerA.email)], [signOut, ""]]) {
    for (const headers of [{ origin: undefined }, { origin: "https://other.example.test" }, { host: "other.example.test" }]) {
      code(await submit(path, body, { ...nativeForm, ...headers, cookie }), 403, "origin");
    }
  }
  for (const headers of [{}, { cookie }]) {
    for (const path of [signIn, signIn + "?from=review"]) {
      assert.equal((await request(path, { method: "POST", headers: { origin, ...headers } })).status, 400);
      assert.equal((await submit(path, "x".repeat(8193), headers)).status, 413);
      assert.equal((await submit(path, "email=missing-password%40example.test", headers)).status, 400);
      for (const password of ["malformed%XZ", "%E0%A4"]) {
        const response = await submit(path, "email=synthetic%40example.test&password=" + password, headers);
        assert.equal(response.status, 400);
        assert.equal(response.headers["set-cookie"], undefined);
      }
      assert.equal((await submit(path, "{}", { ...headers, "content-type": "application/json" })).status, 415);
      await ingress.incompleteSignIn(path, headers.cookie);
    }
  }
  const malformed = await submit(signIn + "?notice=excluded", "email=missing-password%40example.test", nativeForm);
  assert.equal(malformed.status, 303);
  assert.equal(malformed.headers.location, origin + signIn + "?notice=malformed");
  assert.equal(malformed.headers["set-cookie"], undefined);
  assert.match(styledDocument(await request(signIn + "?notice=malformed", { headers: pageHeaders }), 200),
    /Check your email and password/);
  assert.deepEqual(provider.stats, priorProviderCalls, "Malformed sign-in must not call the provider.");

  const signInPage = await request(signIn, { headers: pageHeaders });
  assert.match(styledDocument(signInPage, 200), /<h1>Sales CRM sign-in<\/h1>/);
  const signOutPage = await request(signOut, { headers: pageHeaders });
  assert.match(plainDocument(signOutPage, 200), /<form method="post" action="\/prototype-sign-out">/);
  assert.doesNotMatch(styledDocument(await request(signIn + "?notice=constructor", { headers: pageHeaders }), 200), /<p role="alert">/);
  const admittedSignIn = await request(signIn + "?notice=rejected", { headers: { cookie, ...pageHeaders } });
  assert.equal(admittedSignIn.status, 303);
  assert.equal(admittedSignIn.headers.location, origin + "/");
  assert.match(styledDocument(await request(signIn + "?notice=rejected", { headers: { cookie: removed, ...pageHeaders } }), 403),
    /Sales CRM reviewer access denied/);
  const deniedPage = await request(protectedPage, { headers: { ...pageHeaders, cookie: removed } });
  assert.match(plainDocument(deniedPage, 403), /<h1>Sales CRM reviewer access denied<\/h1><a href="\/prototype-sign-out">Sign out<\/a>/);
  const throttle = await submit(signIn, form("throttle@example.test"), { ...pageHeaders, "sec-fetch-mode": "cors" });
  assert.match(styledDocument(throttle, 429), /<p role="alert">Too many sign-in attempts\. Try again shortly\.<\/p>/);
  assert.equal(throttle.headers["retry-after"], "11");
  assert.equal(throttle.headers["set-cookie"], undefined);
  assert.match(throttle.body.toString(), /<form method="post"/);
  const throttleNotice = await request(signIn + "?notice=throttled&retry-after=9999", { headers: pageHeaders });
  assert.match(styledDocument(throttleNotice, 200), /Too many sign-in attempts/);
  assert.equal(throttleNotice.headers["retry-after"], undefined);
  const outage = await submit(signIn, form("outage@example.test"));
  assert.match(styledDocument(outage, 503), /<p role="alert">Sales CRM sign-in is temporarily unavailable\.<\/p>/);
  assert.equal(outage.headers["set-cookie"], undefined);
  const excludedLogin = await submit(signIn, form(excluded.email));
  assert.match(styledDocument(excludedLogin, 403), /<p role="alert">Sales CRM reviewer access denied\.<\/p>/);
  assert.equal(excludedLogin.headers["set-cookie"], undefined);
  approved.unavailable = true;
  code(await request(pricing[0], { headers: { cookie } }), 503, "unavailable");
  const unavailablePage = await request(protectedPage, { headers: { ...pageHeaders, cookie } });
  assert.match(plainDocument(unavailablePage, 503), /<h1>Sales CRM review unavailable<\/h1><a href="\/prototype-sign-out">Sign out<\/a>/);
  const count = provider.stats.signIns;
  assert.equal((await submit(signIn, form(reviewerB.email), { cookie })).status, 503);
  const unavailableForm = await submit(signIn, form(reviewerB.email), { ...nativeForm, cookie });
  assert.equal(unavailableForm.status, 303);
  assert.equal(unavailableForm.headers.location, origin + signIn + "?notice=review-unavailable");
  assert.match(styledDocument(await request(signIn + "?notice=review-unavailable", { headers: { ...pageHeaders, cookie } }), 503),
    /Sales CRM review is temporarily unavailable/);
  assert.equal(provider.stats.signIns, count);
  approved.unavailable = false;
  approved.verify401 = "gateway_rejected_api_key";
  const signInsBefore401 = provider.stats.signIns;
  for (const submitLogin of [
    () => request(signIn, { headers: { cookie } }),
    () => submit(signIn, form(reviewerB.email), { cookie }),
  ]) {
    const unavailable = await submitLogin();
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.headers["set-cookie"], undefined);
  }
  assert.equal(provider.stats.signIns, signInsBefore401);
  approved.verify401 = "PGRST301";
  code(await request(pricing[0], { headers: { cookie } }), 401, "inactive");
  delete approved.verify401;
  assert.equal((await request(status, { headers: { cookie } })).status, 204);

  for (const [path, document] of [[protectedPage, true], [pricing[0], false]]) {
    const delayed = provider.mint(reviewerA);
    const hold = provider.holdVerification(delayed, 220);
    const pending = request(path, { headers: { cookie: provider.browserCookie(delayed), ...(document && pageHeaders) } });
    try {
      const { snapshot, capturedAt } = await fixtureDeadline(hold.captured, path);
      assert.equal(snapshot?.session_id, delayed.sessionId);
      const cutoff = Date.parse(snapshot.not_after);
      assert.ok(capturedAt < cutoff);
      await pause(Math.max(0, cutoff - Date.now() + 30));
      hold.release();
      const { snapshot: delivered, deliveredAt } = await fixtureDeadline(hold.delivered, path);
      assert.deepEqual(delivered, snapshot);
      assert.ok(deliveredAt > cutoff);
      const denied = await pending;
      if (document) {
        assert.equal(denied.status, 303);
        assert.equal(denied.headers.location, origin + signIn);
        privateResponse(denied);
      } else {
        code(denied, 401, "inactive");
      }
    } finally {
      hold.release();
      await pending.catch(() => {});
    }
  }
  const failedRetirement = provider.mint(reviewerA);
  failedRetirement.retire = "unavailable";
  const failedLogout = await submit(signOut, "", { cookie: provider.browserCookie(failedRetirement) });
  assert.match(plainDocument(failedLogout, 503), /could not confirm sign-out/);
  assert.equal(failedLogout.headers["set-cookie"], undefined);
  const expired = provider.mint(reviewerA, -5);
  expired.retire = "unavailable";
  const logoutCalls = provider.stats.logouts;
  result = await submit(signOut, "", { cookie: provider.browserCookie(expired) });
  assert.equal(result.status, 303);
  assert.match(result.headers["set-cookie"]?.[0] ?? "", /Max-Age=0/);
  assert.equal(provider.stats.logouts, logoutCalls);
  await checkBrowser(ingress, provider, script, authNavigation);
  console.log("Hosted TLS request limits, protected pages/RSC/pricing/assets, provider outcomes and final private/no-store headers passed.");
}

async function checkRestoration(browser, ingress, provider, visible, reportSignIn) {
  const { origin, request } = ingress;
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  async function activePage() {
    const session = provider.mint(reviewerA);
    await context.addCookies([{ name: provider.cookieName, value: session.token, url: origin, secure: true, httpOnly: true, sameSite: "Strict" }]);
    const page = await context.newPage();
    await page.goto(origin + protectedPage);
    await visible(page);
    return { page, session };
  }
  const retireWithoutBrowserCookieUpdate = async (session) => {
    const response = await request(signOut, { method: "POST", headers: { origin, cookie: provider.browserCookie(session) }, body: "" });
    assert.equal(response.status, 303);
    assert.ok(session.retired);
  };
  const assertMaskedRetainedDocument = async (page) => {
    const state = await page.evaluate(() => ({
      marker: document.body.dataset.fixtureRetained,
      mask: document.documentElement.hasAttribute("data-review-pending"),
      visibility: getComputedStyle(document.body).visibility,
      rendered: document.body.textContent.includes("CONTROLLED PRICING REGISTER"),
    }));
    assert.deepEqual(state, { marker: "yes", mask: true, visibility: "hidden", rendered: true });
  };
  try {
    let { page, session } = await activePage();
    let persisted = false;
    let verifiedMask = false;
    page.on("console", (message) => { if (message.text() === "stage-one persisted browser page") persisted = true; });
    await page.evaluate(() => {
      document.body.dataset.fixtureRetained = "yes";
      addEventListener("pageshow", (event) => { if (event.persisted) console.log("stage-one persisted browser page"); });
    });
    await page.goto(origin + signOut);
    await retireWithoutBrowserCookieUpdate(session);
    const check = provider.holdVerification(session);
    const back = page.goBack({ waitUntil: "commit", timeout: 15000 });
    try {
      assert.equal((await fixtureDeadline(check.captured, "the browser Back check")).snapshot, null);
      await pause(120);
      if (persisted) {
        await assertMaskedRetainedDocument(page);
        verifiedMask = true;
      }
    } finally {
      check.release();
      await back;
    }
    await reportSignIn(page);
    if (verifiedMask) {
      console.log("Edge genuinely restored the protected document from BFCache and held it masked until the retired session was denied.");
      return;
    }

    await page.close();
    ({ page, session } = await activePage());
    await retireWithoutBrowserCookieUpdate(session);
    const retained = provider.holdVerification(session);
    await page.evaluate(() => {
      document.body.dataset.fixtureRetained = "yes";
      dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    try {
      assert.equal((await fixtureDeadline(retained.captured, "the retained-document restoration check")).snapshot, null);
      await assertMaskedRetainedDocument(page);
    } finally {
      retained.release();
    }
    await reportSignIn(page);
    console.log("Edge Back denied the retired session. A separate retained DOM persisted-lifecycle check held the document masked until denial.");
  } finally {
    await context.close();
  }
}

async function checkSignInLayout(context, origin) {
  for (const width of [1280, 320]) {
    const page = await context.newPage();
    try {
      await page.setViewportSize({ width, height: 800 });
      const requests = [];
      page.on("request", (request) => requests.push(request.url()));
      const response = await page.goto(origin + signIn);
      assert.equal(response.status(), 200);
      const heading = page.getByRole("heading", { name: "Sales CRM sign-in", level: 1 });
      assert.ok(await heading.isVisible());
      assert.ok(await page.getByText("Yello Energy Group", { exact: true }).isVisible());
      const form = page.locator("form");
      assert.equal(await form.getAttribute("action"), signIn);
      assert.equal(await form.getAttribute("method"), "post");
      const brand = await page.locator(".review-brand").boundingBox();
      const panel = await page.locator(".review-panel").boundingBox();
      assert.equal(await page.locator("body").evaluate((body) => getComputedStyle(body).backgroundColor), "rgb(243, 246, 250)");
      if (width === 1280) {
        assert.ok(brand.x + brand.width <= panel.x && brand.y <= panel.y && panel.y < brand.y + brand.height);
      } else {
        assert.equal(brand.x, panel.x);
        assert.equal(brand.width, panel.width);
        assert.ok(brand.y + brand.height <= panel.y && panel.x + panel.width <= width);
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      const email = page.getByLabel("Email", { exact: true });
      const password = page.getByLabel("Password", { exact: true });
      for (const [field, expected] of [
        [email, ["email", "email", "username", 254, true]],
        [password, ["password", "password", "current-password", 1024, true]],
      ]) {
        assert.ok(await field.isVisible());
        assert.deepEqual(await field.evaluate((input) =>
          [input.name, input.type, input.autocomplete, input.maxLength, input.required]), expected);
      }
      const button = page.getByRole("button", { name: "Sign in", exact: true });
      for (const control of [email, password, button]) {
        await page.keyboard.press("Tab");
        assert.ok(await control.evaluate((element) =>
          element.matches(":focus-visible") && getComputedStyle(element).outlineStyle === "solid" &&
          parseFloat(getComputedStyle(element).outlineWidth) >= 2));
      }
      assert.deepEqual(requests, [origin + signIn], "The sign-in document must make no asset requests.");
    } finally {
      await page.close();
    }
  }
  console.log("Edge verified responsive sign-in, accessible fields and keyboard focus with the hash-authorized stylesheet and no asset requests.");
}

async function checkBrowser(ingress, provider, script, authNavigation) {
  const { origin, request } = ingress;
  const { chromium } = await import(pathToFileURL(process.env.QA_PLAYWRIGHT).href);
  const browser = await chromium.launch({ headless: true, executablePath: process.env.QA_EDGE, ignoreDefaultArgs: ["--disable-back-forward-cache"] });
  const initialProfile = {
    clientId: "QA-LOCAL-001", preferredName: "Synthetic Browser Customer", legalName: "Synthetic Browser Customer",
    phone: "0000000000", email: "synthetic@example.test", address: "Test address", suburb: "Test suburb",
    postcode: "2000", systemType: "PV Only", stage: "Lead", creationDate: "2026-12-01T00:00:00Z", lastActivity: null, lastNote: "Synthetic saved record",
  };
  async function profile() {
    const context = await browser.newContext({ ignoreHTTPSErrors: true });
    await context.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    return context;
  }
  async function submitLogin(page, email, password = new URLSearchParams(form(email)).get("password")) {
    await page.getByRole("heading", { name: "Sales CRM sign-in" }).waitFor();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
  }
  async function checkNativeRetry(page, path, notice, submit, status, feedback, calls) {
    const url = origin + path + "?notice=" + notice;
    const navigation = { timeout: 15000 };
    const [post, get] = await Promise.all([
      page.waitForResponse((response) => response.url() === origin + path && response.request().method() === "POST", navigation),
      page.waitForResponse((response) => response.url() === url && response.request().method() === "GET", navigation),
      submit(),
    ]);
    assert.equal(post.status(), 303);
    const postHeaders = await post.allHeaders();
    assert.equal(postHeaders.location, url);
    assert.equal(postHeaders["set-cookie"], undefined);
    assert.equal(get.request().redirectedFrom(), post.request());
    assert.equal(get.status(), status);
    await page.getByRole("alert").getByText(feedback).waitFor();
    const document = { status: get.status(), headers: await get.allHeaders(), body: await get.body() };
    assert.deepEqual([provider.stats.signIns, provider.stats.logouts], calls);
    const refreshed = await page.reload({ waitUntil: "domcontentloaded", ...navigation });
    assert.equal(refreshed.url(), url);
    assert.equal(refreshed.request().method(), "GET");
    assert.equal(refreshed.status(), status);
    await page.getByRole("alert").getByText(feedback).waitFor();
    assert.deepEqual([provider.stats.signIns, provider.stats.logouts], calls, "Refreshing the notice must not submit again.");
    return document;
  }
  const visible = (page) => page.getByRole("link", { name: "Sign out", exact: true }).waitFor();
  async function activeSession(context) {
    const cookie = (await context.cookies(origin)).find((item) => item.name === provider.cookieName);
    assert.ok(cookie?.secure && cookie?.httpOnly && cookie.sameSite === "Strict" && cookie.path === "/" && cookie.domain === "127.0.0.1");
    const session = provider.session(cookie.value);
    assert.ok(session, "Expected a fixture session for the browser.");
    return session;
  }
  const profilePage = async (context) => {
    const page = await context.newPage();
    await page.goto(origin + "/client-profile");
    await page.getByRole("heading", { name: "Every Client. One Clear Record." }).waitFor();
    return page;
  };
  const rowButton = (page, name) => page.getByRole("row").filter({ hasText: name }).getByRole("button", { name, exact: true });
  const reportSignIn = async (page) => {
    await page.waitForURL(origin + signIn, { waitUntil: "commit" });
    await page.getByRole("heading", { name: "Sales CRM sign-in" }).waitFor();
  };
  async function checkNativeSignOut(page, context, session) {
    await page.getByRole("link", { name: "Sign out", exact: true }).click();
    const signOutButton = (name) => page.getByRole("button", { name, exact: true });
    for (const [index, retire] of ["ambiguous401", "ambiguous404", "unavailable"].entries()) {
      session.retire = retire;
      const retry = await checkNativeRetry(page, signOut, "unavailable", () => signOutButton(index ? "Retry sign-out" : "Sign out").click(),
        503, /could not confirm sign-out/, [provider.stats.signIns, provider.stats.logouts + 1]);
      plainDocument(retry, 503);
      assert.ok((await activeSession(context)).sessionId === session.sessionId);
    }
    session.retire = "normal";
    await signOutButton("Retry sign-out").click();
    await reportSignIn(page);
    assert.equal((await context.cookies(origin)).length, 0);
    assert.ok(session.retired);
  }
  const holdReviewReply = async (page, path = status) => {
    const captured = Promise.withResolvers();
    const release = Promise.withResolvers();
    const delivered = Promise.withResolvers();
    await page.route("**" + path, async (route) => {
      try {
        const response = await route.fetch();
        captured.resolve(response.status());
        await release.promise;
        await route.fulfill({ response });
        delivered.resolve({ status: response.status() });
      } catch (error) {
        captured.reject(error);
        delivered.resolve({ error: error.message });
        await route.abort().catch(() => {});
      }
    }, { times: 1 });
    return { captured: captured.promise, release: release.resolve, delivered: delivered.promise };
  };
  const denyStaleSelection = async (page, select, checkPrevious, label = "a stale record selection") => {
    await page.bringToFront();
    const held = await holdReviewReply(page);
    const action = select();
    try {
      assert.equal(await fixtureDeadline(held.captured, label), 401, label);
      await checkPrevious();
    } finally {
      held.release();
      await action;
    }
    try {
      await reportSignIn(page);
    } catch (error) {
      throw new Error("The browser did not show sign-in after " + label, { cause: error });
    }
  };
  try {
    const profileA = await profile();
    const profileB = await profile();
    const profileDenied = await profile();
    await checkSignInLayout(profileDenied, origin);
    const a = await profileA.newPage();
    const stale = await profileA.newPage();
    const b = await profileB.newPage();
    await b.addInitScript(() => {
      let rendererCount = 0;
      // React calls this hook after updating the DOM and before running passive effects.
      window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
        supportsFiber: true,
        inject() { return ++rendererCount; },
        onCommitFiberRoot() {
          const probe = window.salesQaPackageCommit;
          if (!probe || probe.observed) return;
          const select = document.querySelector(".deal-builder .builder-section.hot select");
          const size = document.querySelector(".deal-builder .builder-section.hot input[type=number]");
          if (select?.value !== probe.packageId || size?.placeholder !== probe.sizeLabel) return;
          probe.observed = true;
          probe.showedPreviousDecision = Boolean(document.querySelector(".deal-builder .protection-result"));
        },
      };
    });
    const rejected = await profileDenied.newPage();
    for (const page of [a, b, stale]) await page.goto(origin + signIn);
    for (const [notice, email, password, feedback] of [
      ["excluded", excluded.email, undefined, "Sales CRM reviewer access denied."],
      ["rejected", reviewerA.email, "wrong fixture password", "Sales CRM sign-in was rejected."],
      ["throttled", "throttle@example.test", undefined, "Too many sign-in attempts. Try again shortly."],
      ["unavailable", "outage@example.test", undefined, "Sales CRM sign-in is temporarily unavailable."],
    ]) {
      await rejected.goto(origin + signIn);
      const response = await checkNativeRetry(rejected, signIn, notice, () => submitLogin(rejected, email, password), 200,
        feedback, [provider.stats.signIns + 1, provider.stats.logouts + Number(notice === "excluded")]);
      styledDocument(response, 200);
      assert.equal(response.headers["retry-after"], undefined);
      assert.ok(await rejected.getByRole("button", { name: "Sign in", exact: true }).isVisible());
    }
    assert.equal((await profileDenied.cookies(origin)).length, 0);
    await submitLogin(a, reviewerA.email);
    await submitLogin(b, reviewerB.email);
    await Promise.all([visible(a), visible(b)]);
    const sessionA = await activeSession(profileA);
    const sessionB = await activeSession(profileB);
    assert.equal(sessionA.user.id, reviewerA.id);
    assert.equal(sessionB.user.id, reviewerB.id);
    assert.ok(sessionA.sessionId !== sessionB.sessionId);
    const before = provider.stats.signIns;
    await submitLogin(stale, reviewerB.email);
    await visible(stale);
    assert.equal(provider.stats.signIns, before);
    assert.ok((await activeSession(profileA)).sessionId === sessionA.sessionId);

    let image = a.getByRole("img", { name: "Yello Energy Group" }).first();
    await image.waitFor();
    await a.waitForFunction((asset) => Array.from(document.images).some((img) => new URL(img.currentSrc || img.src).pathname === asset && img.complete && img.naturalWidth > 0), publicImage);
    await a.goto(origin + "/proposal-templates/default-proposal");
    image = a.getByRole("img", { name: "Future-ready solar, battery, EV and intelligent energy technology" });
    await image.waitFor();
    await a.waitForFunction((asset) => Array.from(document.images).some((img) => new URL(img.currentSrc || img.src).pathname === asset && img.complete && img.naturalWidth > 0), proposalImage);
    await checkRestoration(browser, ingress, provider, visible, reportSignIn);
    if (authNavigation) {
      await checkNativeSignOut(a, profileA, sessionA);
      console.log("Edge verified hosted native sign-in and sign-out retries reload with GET and the final sign-out retires the session.");
      return;
    }

    const deals = await profileA.newPage();
    await deals.goto(origin + "/deals?view=management&dealId=YEG-D-1048");
    await visible(deals);
    await deals.getByRole("heading", { name: "Aarav Sharma", level: 1 }).waitFor();
    await deals.getByRole("navigation", { name: "Deal workspace pages" }).getByRole("button", { name: /Assessment/ }).click();
    await deals.getByRole("heading", { name: "Use one assessment method for every site." }).waitFor();
    const dealClient = deals.locator('select:has(option[value="YEG-D-1051"])');
    const dealAddress = () => deals.evaluate(() => [...document.querySelectorAll("input[readonly]")].map((input) => input.value));
    await dealClient.selectOption("YEG-D-1051");
    await deals.waitForFunction(() => [...document.querySelectorAll("input")].some((input) => input.value === "8 King Road, Blacktown NSW"));
    const olderDealTab = await holdReviewReply(deals);
    try {
      const nav = deals.getByRole("navigation", { name: "Deal workspace pages" });
      await nav.getByRole("button", { name: "Proposal", exact: false }).first().click();
      assert.equal(await fixtureDeadline(olderDealTab.captured, "a Deals tab request"), 204);
      await dealClient.selectOption("YEG-D-1054");
      await deals.waitForFunction(() => [...document.querySelectorAll("input")].some((input) => input.value === "14 Market Lane, Sydney NSW"));
      const days = deals.getByRole("spinbutton", { name: "Bill Period Days", exact: true });
      await days.fill("73");
      const olderResponse = deals.waitForResponse((response) => response.url() === origin + status);
      olderDealTab.release();
      assert.equal((await olderResponse).status(), 204);
      await deals.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.ok(await dealClient.isVisible());
      assert.equal(await dealClient.inputValue(), "YEG-D-1054");
      assert.equal(await days.inputValue(), "73");
      await dealClient.selectOption("YEG-D-1051");
      await deals.waitForFunction(() => [...document.querySelectorAll("input")].some((input) => input.value === "8 King Road, Blacktown NSW"));
    } finally { olderDealTab.release(); }
    const reactivation = await profileA.newPage();
    await reactivation.goto(origin + "/reactivation");
    await visible(reactivation);
    await reactivation.getByRole("button", { name: "Review Aarav Sharma YEG-D-1048" }).click();
    const assignment = reactivation.locator('section[aria-labelledby="assignment-heading"]');
    await assignment.getByText(/YEG-D-1048/).waitFor();
    const oldSelection = await holdReviewReply(reactivation);
    try {
      await reactivation.getByRole("button", { name: "Review Olivia Martin YEG-D-1051" }).click();
      assert.equal(await fixtureDeadline(oldSelection.captured, "the first Reactivation selection"), 204);
      const note = assignment.getByLabel("Handover note");
      await note.fill("Earlier draft");
      await reactivation.getByRole("button", { name: "Review Aarav Sharma YEG-D-1048" }).click();
      // Reopening the same record resets its draft only when the newer check completes.
      await assignment.locator("textarea").and(reactivation.locator("textarea:placeholder-shown")).waitFor();

      await note.fill("Synthetic draft for the latest selection");
      const olderResponse = reactivation.waitForResponse((response) => response.url() === origin + status);
      oldSelection.release();
      const older = await olderResponse;
      assert.equal(older.status(), 204);
      await older.finished();
      await reactivation.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.match(await assignment.textContent(), /YEG-D-1048/);
      assert.equal(await note.inputValue(), "Synthetic draft for the latest selection");
    } finally { oldSelection.release(); }

    const filteredSelection = await holdReviewReply(reactivation);
    const search = reactivation.getByPlaceholder("Client name or reference");
    try {
      const otherRow = reactivation.getByRole("button", { name: "Review Olivia Martin YEG-D-1051" });
      await otherRow.click();
      assert.equal(await fixtureDeadline(filteredSelection.captured, "the selection before Reactivation filtering"), 204);
      await search.fill("YEG-D-1048");
      await otherRow.waitFor({ state: "detached" });
      const response = reactivation.waitForResponse((value) => value.url() === origin + status);
      filteredSelection.release();
      const completed = await response;
      assert.equal(completed.status(), 204);
      await completed.finished();
      await reactivation.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.match(await assignment.textContent(), /YEG-D-1048/);
      assert.equal(await assignment.getByLabel("Handover note").inputValue(), "Synthetic draft for the latest selection");
    } finally { filteredSelection.release(); }
    await search.fill("");

    const accounts = await profileA.newPage();
    await accounts.goto(origin + "/access-control");
    await visible(accounts);
    const pendingAccounts = await holdReviewReply(accounts);
    try {
      await accounts.getByRole("button", { name: "User Accounts", exact: true }).click();
      assert.equal(await fixtureDeadline(pendingAccounts.captured, "opening User Accounts"), 204);
      await accounts.getByRole("button", { name: "View all rules" }).click();
      const rules = accounts.getByRole("heading", { name: "What Every Access Decision Must Follow." });
      await rules.waitFor();
      const olderResponse = accounts.waitForResponse((response) => response.url() === origin + status);
      pendingAccounts.release();
      await (await olderResponse).finished();
      await accounts.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.ok(await rules.isVisible());
      assert.equal(await accounts.locator(".ac-user-card").count(), 0);
    } finally { pendingAccounts.release(); }

    const approvalCases = [];
    for (const method of ["button", "row", "keyboard", "tab"]) {
      const page = await profileA.newPage();
      await page.goto(origin + "/approvals");
      await visible(page);
      const overview = page.getByRole("heading", { name: "Approval Overview", exact: true });
      const nav = page.getByRole("navigation", { name: "Approval types" });
      const row = page.locator(".ap-overview-table tbody tr").first();
      const open = method === "button" ? () => row.getByRole("button", { name: /Open Request/ }).click()
        : method === "row" ? () => row.locator("td").first().click()
        : method === "keyboard" ? () => row.press("Enter")
        : () => nav.getByRole("button", { name: /Price Approvals/ }).click();
      const detail = page.locator(".ap-price-approval");
      await open();
      await detail.getByText("CUSTOMER REQUESTED PRICE", { exact: true }).waitFor();
      await nav.getByRole("button", { name: /Approval Overview/ }).click();
      await overview.waitFor();
      approvalCases.push({ page, open, overview, detail });
    }

    const gpEditors = [];
    for (const [tab, action, title, titleCells] of [
      ["GP Price Build", "Edit Price", "edit-title", null],
      ["Inventory", "Edit", "edit-title", [1, 2]],
      ["Contractors", "Edit Rate", "contractor-rate-title", [0, 1]],
      ["Technicians", "Edit", "technician-edit-title", [0]],
      ["Technicians", "Edit Team Presets", "team-edit-title", []],
      ["Comms", "Edit Comms", "comms-edit-title", [1, 2]],
      ["STC / PRC", "Edit STC", "rebate-edit-title", [1, 2]],
    ]) {
      const page = await profileA.newPage();
      await page.goto(origin + protectedPage);
      await visible(page);
      const nav = page.getByRole("navigation", { name: "GP control sections" });
      if (tab !== "GP Price Build") await nav.getByRole("button", { name: tab, exact: true }).click();
      const section = page.getByRole("heading", { name: tab, exact: true });
      await section.waitFor();
      const exactBattery = {
        title: "Pylontech · 20 kWh",
        configuration: "10 - 3P inverter · 4 × 5 kWh modules",
        source: "Battery Prices row 4",
      };
      const button = tab === "GP Price Build"
        ? page.getByRole("button", {
          name: "Edit Price for " + [exactBattery.title, exactBattery.configuration, exactBattery.source].join(" · "),
          exact: true,
        })
        : page.getByRole("button", { name: action, exact: true }).first();
      const open = () => button.click();
      const dialog = page.locator('[role="dialog"][aria-labelledby="' + title + '"]');
      const heading = dialog.locator("h2");
      if (titleCells?.length === 0) {
        await open();
        await dialog.getByRole("heading", { name: "Edit Team Presets", exact: true }).waitFor();
        await dialog.getByText("Team 1", { exact: true }).waitFor();
        await dialog.getByText("Team 2", { exact: true }).waitFor();
      } else {
        const row = button.locator("xpath=ancestor::tr");
        await row.waitFor();
        const cells = row.getByRole("cell");
        const labels = titleCells ? await Promise.all(titleCells.map((index) => {
          const cell = cells.nth(index);
          return tab === "Technicians" ? cell.locator("b").textContent() : cell.textContent();
        })) : null;

        const olderSection = tab === "Contractors" ? "Technicians" : tab === "Technicians" ? "Contractors" : null;
        const pendingSection = olderSection && await holdReviewReply(page);
        try {
          if (pendingSection) {
            await nav.getByRole("button", { name: olderSection, exact: true }).click();
            assert.equal(await fixtureDeadline(pendingSection.captured, "switching away from " + tab), 204);
          }
          await open();
          await heading.waitFor();
          if (labels) assert.equal((await heading.textContent()).trim(), labels.map((label) => label.trim()).join(" · "));
          else {
            assert.equal((await heading.textContent()).trim(), exactBattery.title);
            const selected = dialog.getByText(["Battery", exactBattery.configuration, exactBattery.source].join(" · "), { exact: true });
            await selected.waitFor();
          }
          if (pendingSection) {
            const draft = dialog.getByRole("spinbutton").last();
            const value = tab === "Technicians" ? "13" : "123.45";
            await draft.fill(value);
            const olderResponse = page.waitForResponse((response) => response.url() === origin + status);
            pendingSection.release();
            const older = await olderResponse;
            assert.equal(older.status(), 204);
            await older.finished();
            await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            assert.ok(await section.isVisible());
            assert.equal(await draft.inputValue(), value);
          }
        } finally {
          if (pendingSection) pendingSection.release();
        }
      }
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      await dialog.waitFor({ state: "detached" });
      gpEditors.push({ page, open, dialog, label: tab + " " + action });
    }

    for (const [action, name, field] of [
      ["+ Add New Expense", "Add New Expense", "Approved Rate"],
      ["+ Add New Contractor", "Add Contractor", "Contractor Name"],
    ]) {
      const page = await profileA.newPage();
      await page.goto(origin + protectedPage);
      await visible(page);
      await page.getByRole("navigation", { name: "GP control sections" })
        .getByRole("button", { name: "Contractors", exact: true }).click();
      const open = () => page.getByRole("button", { name: action, exact: true }).click();
      const dialog = page.getByRole("dialog", { name, exact: true });
      await open();
      await dialog.getByLabel(field, { exact: true }).waitFor();
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      await dialog.waitFor({ state: "detached" });
      gpEditors.push({ page, open, dialog, label: action });
    }

    const gpSections = [];
    for (const tab of ["Inventory", "Contractors", "Technicians", "Comms", "STC / PRC", "Cabinet Rules", "Activity Logs", "GP Price Build"]) {
      const page = await profileA.newPage();
      await page.goto(origin + protectedPage);
      await visible(page);
      const nav = page.getByRole("navigation", { name: "GP control sections" });
      const open = () => nav.getByRole("button", { name: tab, exact: true }).click();
      const startTab = tab === "GP Price Build" ? "Inventory" : "GP Price Build";
      const openStart = () => nav.getByRole("button", { name: startTab, exact: true }).click();
      const initial = page.getByRole("heading", { name: startTab, exact: true });
      if (tab === "GP Price Build") {
        await openStart();
        await initial.waitFor();
      }
      const detail = page.getByRole("heading", { name: tab, exact: true });
      const content = tab === "Cabinet Rules" ? page.getByText("FAIL-SAFE CONTROL", { exact: true })
        : tab === "Activity Logs" ? page.getByRole("table")
          .filter({ has: page.getByRole("columnheader", { name: "Area", exact: true }) })
          .getByRole("cell", { name: "No confirmed changes have been recorded yet.", exact: true }) : null;
      await open();
      await detail.waitFor();
      if (content) await content.waitFor();
      await openStart();
      await initial.waitFor();
      if (content) await content.waitFor({ state: "detached" });
      gpSections.push({ page, open, initial, detail, tab, startTab, content });
    }

    const booking = await profileA.newPage();
    await booking.goto(origin + "/rep-leads?view=book&rep=Jack");
    await visible(booking);
    const clientChoice = booking.getByRole("combobox", { name: "Client", exact: true });
    const confirm = booking.getByRole("button", { name: "Confirm Meeting" });
    const backToLead = booking.getByRole("button", { name: /Back to Lead/ });
    const slots = booking.getByRole("region", { name: "Available meeting times" });
    await slots.getByRole("button", { name: /Available/ }).first().click();
    assert.ok(await confirm.isEnabled());
    const priorClient = await clientChoice.inputValue();
    const choices = await clientChoice.locator("option").evaluateAll((options) => options.map((option) => option.value));
    const newClient = choices.find((id) => id && id !== priorClient);
    assert.ok(priorClient && newClient);
    const pendingBooking = await holdReviewReply(booking);
    try {
      await clientChoice.selectOption(newClient);
      assert.equal(await fixtureDeadline(pendingBooking.captured, "changing the booking client"), 204);
      assert.ok(await confirm.isDisabled());
      assert.ok(await backToLead.isDisabled());
      assert.equal(await clientChoice.inputValue(), priorClient);
    } finally { pendingBooking.release(); }
    await booking.waitForFunction((id) => Array.from(document.querySelectorAll("select")).some((select) =>
      select.value === id && Array.from(select.options).some((option) => option.value === id)), newClient);
    await confirm.click();
    const bookingEntry = await booking.evaluate(() => JSON.parse(localStorage.getItem("yello-rep-lead-work-entries-v1") ?? "[]")[0]);
    assert.deepEqual([bookingEntry.kind, bookingEntry.leadId], ["Meeting", newClient]);

    const retainedReturns = [];
    async function checkRetainedReturn(page, hide, reopen, detail, label, checkRestored) {
      await detail.waitFor();
      await hide();
      await detail.waitFor({ state: "detached" });
      await reopen();
      await detail.waitFor();
      if (checkRestored) await checkRestored();
      await hide();
      await detail.waitFor({ state: "detached" });
      retainedReturns.push({ page, reopen, detail, label });
    }

    async function typeDuringRestore(page, filter, hiddenQuery, detail, label) {
      await filter.fill(hiddenQuery);
      await detail.waitFor({ state: "detached" });
      await filter.press("End");
      const held = await holdReviewReply(page);
      try {
        await filter.press("Backspace");
        assert.equal(await fixtureDeadline(held.captured, label), 204);
        assert.equal(await filter.inputValue(), hiddenQuery.slice(0, -1));
        assert.equal(await detail.count(), 0);
        await filter.press("Backspace");
        assert.equal(await filter.inputValue(), hiddenQuery.slice(0, -2));
      } finally {
        held.release();
      }
      await detail.waitFor();
      await filter.fill("");
    }

    const inventory = await profileA.newPage();
    await inventory.goto(origin + "/inventory");
    await visible(inventory);
    await inventory.getByRole("navigation", { name: "Inventory workspace tabs" }).getByRole("button", { name: /Sale Direct Cost Check/ }).click();
    await inventory.getByRole("heading", { name: "Submitted Sale Direct Cost Reference" }).waitFor();
    const inventorySale = inventory.getByLabel("Select Submitted Sale");
    await inventorySale.selectOption("YEG-001219");
    const inventoryDetail = inventory.getByRole("complementary").filter({ has: inventory.getByText("SALE DIRECT COST", { exact: true }) });
    await inventoryDetail.getByRole("heading", { name: "YEG-001219" }).waitFor();

    const timelinePage = await profileA.newPage();
    await timelinePage.goto(origin + "/inventory");
    await visible(timelinePage);
    const inventoryTabs = timelinePage.getByRole("navigation", { name: "Inventory workspace tabs" });
    const meterName = "Smart Meter";
    await timelinePage.getByRole("table").getByText(meterName, { exact: true }).click();
    const inventoryEditor = timelinePage.getByRole("dialog", { name: "Edit inventory product" });
    await inventoryEditor.getByRole("heading", { name: meterName, exact: true }).waitFor();
    await inventoryEditor.getByRole("button", { name: "Close", exact: true }).click();
    const timeline = timelinePage.getByText("PRODUCT TIMELINE", { exact: true }).locator("xpath=ancestor::section[1]");
    const entry = timeline.locator("article").filter({
      has: timelinePage.getByText("Listed in the controlled source; approved cost is still required.", { exact: true }),
    }).filter({ has: timelinePage.getByText("System", { exact: true }) });
    await checkRetainedReturn(timelinePage,
      () => inventoryTabs.getByRole("button", { name: /Extras & Add-ons/ }).click(),
      () => inventoryTabs.getByRole("button", { name: /^1.*Inventory/ }).click(),
      entry, "returning to the Smart Meter timeline",
      async () => {
        await timeline.getByRole("heading", { name: meterName, exact: true }).waitFor();
        await entry.getByText("Listed", { exact: true }).waitFor();
      });

    const inventoryEditorPage = await profileA.newPage();
    await inventoryEditorPage.goto(origin + "/inventory");
    await visible(inventoryEditorPage);
    const editMeter = () => inventoryEditorPage.getByRole("table").getByText(meterName, { exact: true }).click();
    const meterEditor = inventoryEditorPage.getByRole("dialog", { name: "Edit inventory product" });
    await editMeter();
    await meterEditor.getByRole("heading", { name: meterName, exact: true }).waitFor();
    await meterEditor.getByRole("button", { name: "Close", exact: true }).click();
    await meterEditor.waitFor({ state: "detached" });
    retainedReturns.push({ page: inventoryEditorPage, reopen: editMeter, detail: meterEditor, label: "opening the Smart Meter editor" });

    const commissions = await profileA.newPage();
    await commissions.goto(origin + "/commissions");
    await visible(commissions);
    const defaultSaleDetail = commissions.getByText("Signed sale received. Review included extra.", { exact: true });
    const defaultDetailWasOpen = await defaultSaleDetail.isVisible();
    await commissions.getByRole("button", { name: "Clear", exact: true }).first().click();
    if (!defaultDetailWasOpen) assert.equal(await defaultSaleDetail.count(), 0, "Clearing filters must not open an initially hidden commission.");
    const commissionSale = (id) => commissions.getByRole("button", { name: new RegExp("Sale ID " + id) });
    await commissionSale("YEG-001219").click();
    const commissionDetail = commissions.getByText("EV charger excluded from commission criteria.", { exact: true });
    await commissionDetail.waitFor();

    const commissionReturns = [];
    for (const label of ["Comms Approval tab", "Needs Review status group"]) {
      const page = await profileA.newPage();
      await page.goto(origin + "/commissions");
      await visible(page);
      await page.getByRole("button", { name: "Clear", exact: true }).click();
      await page.getByRole("button", { name: /Sale ID YEG-001219/ }).click();
      const detail = page.getByText("EV charger excluded from commission criteria.", { exact: true });
      await detail.waitFor();
      const group = page.getByRole("button", { name: /Needs Review/ });
      const hide = label === "Comms Approval tab" ? page.getByRole("button", { name: "Comms Criteria", exact: true }) : group;
      const reopen = label === "Comms Approval tab" ? page.getByRole("button", { name: "Comms Approval", exact: true }) : group;
      await hide.click();
      await detail.waitFor({ state: "detached" });
      await reopen.click();
      await detail.waitFor();
      await hide.click();
      await detail.waitFor({ state: "detached" });
      commissionReturns.push({ page, reopen, detail, label });
    }

    const approvedComms = await profileA.newPage();
    await approvedComms.goto(origin + "/commissions");
    await visible(approvedComms);
    const commsTabs = approvedComms.getByRole("navigation", { name: "Comms workspace" });
    const openApproved = () => commsTabs.getByRole("button", { name: /^Comms Approved/ }).click();
    await openApproved();
    await approvedComms.getByRole("heading", { name: "Approved Comms Details", exact: true }).waitFor();
    await approvedComms.getByRole("button", { name: "Clear", exact: true }).click();
    await checkRetainedReturn(approvedComms,
      () => commsTabs.getByRole("button", { name: "Comms Approval", exact: true }).click(),
      openApproved, approvedComms.getByText("All signed figures verified.", { exact: true }),
      "returning to approved commissions");

    for (const name of ["User Accounts", "Board Permissions", "Access Requests"]) {
      const page = await profileA.newPage();
      await page.goto(origin + "/access-control");
      await visible(page);
      const navigation = page.getByRole("navigation", { name: "Access control areas" });
      const reopen = () => navigation.getByRole("button", { name, exact: name !== "Board Permissions" }).click();
      const overview = () => navigation.getByRole("button", { name: "Overview", exact: true }).click();
      const defaultAccount = page.locator(".ac-user-card").filter({
        has: page.getByText("USR-001", { exact: true }),
      });
      const detail = name === "User Accounts" ? defaultAccount.getByText("All Company Records", { exact: true })
        : name === "Board Permissions" ? page.getByRole("row")
          .filter({ has: page.getByRole("cell", { name: "Management Dashboard", exact: true }) })
          .getByRole("cell", { name: "Management company records", exact: true })
          : page.getByText("Connection diagnosis", { exact: true });
      await reopen();
      await checkRetainedReturn(page, overview, reopen, detail, "opening " + name + " records");
    }

    for (const [section, mode] of [
      ["Role Views", "role button"],
      ["Board Permissions", "role selector"],
      ["Board Permissions", "section filter"],
      ["User Accounts", "new account request"],
      ["User Accounts", "request an account change"],
      ["Access Requests", "new request"],
    ]) {
      const page = await profileA.newPage();
      await page.goto(origin + "/access-control");
      await visible(page);
      await page.getByRole("navigation", { name: "Access control areas" })
        .getByRole("button", { name: section, exact: section !== "Board Permissions" }).click();
      if (mode === "role button") {
        const roles = page.locator(".ac-role-strip");
        const open = () => roles.getByRole("button", { name: /Finance.*accounts/ }).click();
        const admin = () => roles.getByRole("button", { name: /Administrator.*accounts/ }).click();
        const finance = page.locator(".ac-role-summary");
        const dashboardGroup = finance.locator("article").filter({
          has: page.getByText("Dashboards", { exact: true }),
        });
        const permittedBoard = dashboardGroup.getByText("Finance Dashboard", { exact: true });
        const permission = finance.getByText("Sees permitted financial records and finance approvals only.", { exact: true });
        const protectedDetails = permittedBoard.or(permission).first();
        await open();
        await checkRetainedReturn(page, admin, open, protectedDetails, "selecting the Finance role view", async () => {
          await permittedBoard.waitFor();
          await permission.waitFor();
        });
      } else if (mode === "role selector") {
        const roles = page.getByLabel("ROLE TO REVIEW", { exact: true });
        const open = () => roles.selectOption("Manager");
        const admin = () => roles.selectOption("Administrator");
        const detail = page.getByRole("row")
          .filter({ has: page.getByRole("cell", { name: "Management Dashboard", exact: true }) })
          .getByRole("cell", { name: "View Access", exact: true });
        await open();
        await checkRetainedReturn(page, admin, open, detail, "selecting the Manager board permissions");
      } else if (mode === "section filter") {
        const sections = page.getByLabel("SECTION", { exact: true });
        const open = () => sections.selectOption("All Sections");
        const leads = () => sections.selectOption("Lead Management");
        const detail = page.getByRole("cell", { name: "Management Dashboard", exact: true });
        await checkRetainedReturn(page, leads, open, detail, "restoring the complete board permissions list");
      } else {
        const isChange = mode === "request an account change";
        const open = () => page.getByRole("button", { name: isChange ? "Request Access Change" : "+ New Access Request", exact: true }).click();
        const dialog = page.getByRole("dialog", { name: "New access request", exact: true });
        const close = () => dialog.getByRole("button", { name: "Cancel", exact: true }).click();
        const checkRequest = async () => {
          assert.equal(await dialog.locator("option").filter({ hasText: /^Create 1$/ }).count(), 1);
          const requestedUser = await dialog.getByLabel("USER", { exact: true }).inputValue();
          assert.equal(requestedUser, isChange ? await page.locator(".ac-user-card h2").textContent() : "");
        };
        await open();
        await checkRetainedReturn(page, close, open, dialog, "opening " + mode, checkRequest);
      }
    }

    const myAccess = await profileA.newPage();
    await myAccess.goto(origin + "/my-access");
    await visible(myAccess);
    const myRole = myAccess.getByLabel("PROTOTYPE ROLE PREVIEW", { exact: true });
    const selectFinance = () => myRole.selectOption("Finance");
    const financeScope = myAccess.locator(".ma-kpis").getByText("Financial Records Only", { exact: true });
    await selectFinance();
    await checkRetainedReturn(myAccess, () => myRole.selectOption("Sales Rep"), selectFinance, financeScope,
      "selecting a different My Access role", async () => {
        await myAccess.locator(".ma-table").getByText("Finance Dashboard", { exact: true }).waitFor();
      });

    const commsFilters = await profileA.newPage();
    await commsFilters.goto(origin + "/commissions");
    await visible(commsFilters);
    await commsFilters.getByRole("navigation", { name: "Comms workspace" })
      .getByRole("button", { name: /^Comms Approved/ }).click();
    await commsFilters.getByRole("heading", { name: "Approved Comms Details", exact: true }).waitFor();
    const showComms = () => commsFilters.getByRole("button", { name: "Clear", exact: true }).click();
    const hideComms = () => commsFilters.getByPlaceholder("Sale ID, client, rep or system").fill("no synthetic commissions match");
    const protectedCommsNote = commsFilters.getByText("All signed figures verified.", { exact: true });
    await showComms();
    await checkRetainedReturn(commsFilters, hideComms, showComms, protectedCommsNote,
      "restoring approved commission records through Clear");

    const gallery = await profileA.newPage();
    await gallery.goto(origin + "/deals/report-gallery");
    await visible(gallery);
    await gallery.getByRole("button", { name: /Current Energy Position/ }).click();
    const reportGuide = gallery.getByRole("complementary").filter({ has: gallery.getByRole("heading", { name: "Carry the conversation" }) });
    await reportGuide.getByText(/The site imports 926.614 kWh/).waitFor();
    await gallery.getByRole("button", { name: /Next Report Page/ }).click();
    await reportGuide.getByText(/Export is 2.20 times/).waitFor();
    await gallery.getByRole("button", { name: /Current Energy Position/ }).click();
    await reportGuide.getByText(/The site imports 926.614 kWh/).waitFor();

    const galleryThumbnail = await profileA.newPage();
    await galleryThumbnail.goto(origin + "/deals/report-gallery");
    await visible(galleryThumbnail);
    await galleryThumbnail.getByRole("button", { name: /Current Energy Position/ }).click();
    const thumbnailGuide = galleryThumbnail.getByRole("complementary").filter({
      has: galleryThumbnail.getByRole("heading", { name: "Carry the conversation" }),
    });
    await thumbnailGuide.getByText(/The site imports 926.614 kWh/).waitFor();

    const activity = await profileA.newPage();
    await activity.goto(origin + "/client-activity");
    await visible(activity);
    const activityEvidence = activity.locator("aside").filter({ has: activity.getByRole("heading", { name: "Event Details" }) });
    await activity.getByRole("button", { name: /^Open evidence for Call/ }).first().click();
    await activityEvidence.getByText("EVT-007", { exact: true }).waitFor();
    const activitySource = activity.locator('section[aria-label="Activity filters"] select')
      .filter({ has: activity.locator("option").filter({ hasText: /^Email$/ }) });
    await activitySource.selectOption("Email");
    await activityEvidence.getByText("Choose an event to inspect its protected evidence.").waitFor();
    await activitySource.selectOption("All");
    await activityEvidence.getByText("EVT-007", { exact: true }).waitFor();

    const hiddenActivity = await profileA.newPage();
    await hiddenActivity.goto(origin + "/client-activity");
    await visible(hiddenActivity);
    await hiddenActivity.getByRole("button", { name: /^Open evidence for Call/ }).first().click();
    const hiddenActivitySource = hiddenActivity.locator('section[aria-label="Activity filters"] select')
      .filter({ has: hiddenActivity.locator("option").filter({ hasText: /^Email$/ }) });
    const callEvidence = hiddenActivity.locator("aside").filter({ has: hiddenActivity.getByRole("heading", { name: "Event Details" }) })
      .getByText("EVT-007", { exact: true });
    await callEvidence.waitFor();
    await typeDuringRestore(hiddenActivity, hiddenActivity.getByPlaceholder("Search what happened or reference"),
      "EVT-008", callEvidence, "the Client Activity search reveal");
    await checkRetainedReturn(hiddenActivity,
      () => hiddenActivitySource.selectOption("Email"), () => hiddenActivitySource.selectOption("All"),
      callEvidence, "clearing the filter that hid Client Activity evidence");

    const hiddenAssignment = await profileA.newPage();
    await hiddenAssignment.goto(origin + "/reactivation");
    await visible(hiddenAssignment);
    await hiddenAssignment.getByRole("button", { name: "Review Aarav Sharma YEG-D-1048" }).click();
    const assignmentSearch = hiddenAssignment.getByPlaceholder("Client name or reference");
    const assignmentDetails = hiddenAssignment.locator('section[aria-labelledby="assignment-heading"]').getByLabel("Handover note");
    const retainedNote = "Synthetic handover draft";
    await assignmentDetails.fill(retainedNote);
    await typeDuringRestore(hiddenAssignment, assignmentSearch, "YEG-D-1049", assignmentDetails,
      "the Reactivation search reveal");
    assert.equal(await assignmentDetails.inputValue(), retainedNote);
    await checkRetainedReturn(hiddenAssignment,
      () => assignmentSearch.fill("YEG-D-1051"), () => assignmentSearch.fill(""),
      assignmentDetails, "clearing the filter that hid a Reactivation assignment",
      async () => assert.equal(await assignmentDetails.inputValue(), retainedNote));

    const storageAssignment = await profileA.newPage();
    await storageAssignment.goto(origin + "/reactivation");
    await visible(storageAssignment);
    const storageLead = {
      id: "YEG-L-STORAGE-FIXTURE",
      clientName: "Synthetic refresh lead",
      leadOwner: "Jack",
      leadStatus: "New Lead",
      leadCreationDate: "2025-01-10T00:00:00.000Z",
      contact: "0491570006",
      email: "synthetic-refresh@example.test",
      location: "Synthetic test site",
      leadSource: "Test",
      leadType: "Residential",
      siteType: "Residential",
      leadCost: 0,
      leadNotes: "",
      month: "January",
      year: 2025,
      lastActivity: "",
      nextAction: "",
    };
    async function writeSyntheticOwner(leadOwner, lead = storageLead, writer = a) {
      await writer.evaluate((lead) => {
        const key = "yello-created-rep-leads-v1";
        const leads = JSON.parse(localStorage.getItem(key) ?? "[]").filter((other) => other.id !== lead.id);
        localStorage.setItem(key, JSON.stringify([...leads, lead]));
      }, { ...lead, leadOwner });
    }
    await writeSyntheticOwner("Jack");
    const owner = storageAssignment.getByLabel("Current rep", { exact: true });
    const storageRow = storageAssignment.getByRole("button", { name: "Review " + storageLead.clientName + " " + storageLead.id, exact: true });
    const storageDetail = storageAssignment.locator('section[aria-labelledby="assignment-heading"]').getByLabel("Handover note");
    const storageDraft = "Synthetic lead draft kept after reassignment";
    const revealStorage = () => owner.selectOption("All");
    await owner.selectOption("Jack");
    await storageRow.click();
    await storageDetail.fill(storageDraft);

    const otherLead = { ...storageLead, id: "YEG-L-PENDING-FIXTURE", clientName: "Synthetic pending lead" };
    await writeSyntheticOwner("Jack", otherLead);
    const pendingRow = storageAssignment.getByRole("button", { name: "Review " + otherLead.clientName + " " + otherLead.id, exact: true });
    const pendingSwitch = await holdReviewReply(storageAssignment);
    try {
      await pendingRow.click();
      assert.equal(await fixtureDeadline(pendingSwitch.captured, "selecting another synthetic lead"), 204);
      await writeSyntheticOwner("Jay", otherLead);
      await pendingRow.waitFor({ state: "detached" });

      const previousResponse = storageAssignment.waitForResponse((response) => response.url() === origin + status);
      pendingSwitch.release();
      const outdatedDecision = await previousResponse;
      assert.equal(outdatedDecision.status(), 204);
      await outdatedDecision.finished();
      await storageAssignment.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await storageDetail.inputValue(), storageDraft);
    } finally {
      pendingSwitch.release();
    }

    await owner.selectOption("All");
    await writeSyntheticOwner("Jack", otherLead);
    const newOwner = (name) => pendingRow.locator("xpath=ancestor::tr").getByRole("cell", { name, exact: true });
    await newOwner("Jack").waitFor();
    const changedTarget = await holdReviewReply(storageAssignment);
    try {
      await pendingRow.click();
      assert.equal(await fixtureDeadline(changedTarget.captured, "selecting a synthetic lead before its owner changes"), 204);
      // The writing document does not receive a storage event. Deliver its refresh after the held reply.
      await writeSyntheticOwner("Jay", otherLead, storageAssignment);
      assert.ok(await newOwner("Jack").isVisible());

      const previousResponse = storageAssignment.waitForResponse((response) => response.url() === origin + status);
      changedTarget.release();
      const outdatedDecision = await previousResponse;
      assert.equal(outdatedDecision.status(), 204);
      await outdatedDecision.finished();
      await storageAssignment.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const selectedAssignment = await storageAssignment.locator('section[aria-labelledby="assignment-heading"]').textContent();
      assert.ok(selectedAssignment.includes(storageLead.id));
      assert.ok(!selectedAssignment.includes(otherLead.id));
      assert.equal(await storageDetail.inputValue(), storageDraft);
    } finally {
      changedTarget.release();
      await storageAssignment.evaluate(() => {
        window.dispatchEvent(new StorageEvent("storage", { key: "yello-created-rep-leads-v1" }));
      });
    }
    await newOwner("Jay").waitFor();

    const completedDealId = "DEAL-98820";
    const completedDealClient = "Synthetic completed deal";
    await a.evaluate(({ lead, deal }) => {
      const key = "yello-qualified-leads-v1";
      const qualified = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem("yeg-deal-outcome:" + deal.dealId, JSON.stringify(deal));
      localStorage.setItem(key, JSON.stringify({ ...qualified, [lead.id]: lead }));
    }, {
      lead: { ...storageLead, id: "YEG-L-98820", clientName: completedDealClient, leadStatus: "Qualified" },
      deal: { dealId: completedDealId, repName: "Jack", dealStage: "Sale Won", outcome: "Won", updatedAt: "2025-01-10T00:00:00.000Z" },
    });
    const completedDeal = storageAssignment.getByRole("button", {
      name: "Review " + completedDealClient + " " + completedDealId, exact: true,
    });
    const followUpNote = "Synthetic follow-up created in the other tab";
    const followUpChange = await holdReviewReply(storageAssignment);
    try {
      await completedDeal.click();
      assert.equal(await fixtureDeadline(followUpChange.captured, "selecting a won deal before follow-up is created"), 204);
      await a.evaluate((event) => {
        const key = "yeg-reactivation-v1";
        const events = JSON.parse(localStorage.getItem(key) ?? "[]");
        localStorage.setItem(key, JSON.stringify([event, ...events]));
      }, {
        record: { kind: "Deal", id: completedDealId, client: completedDealClient, owner: "Jack", stage: "Sale Won" },
        assignedTo: "Jay", note: followUpNote, at: "2025-01-10T01:00:00.000Z",
        action: "New Deal", resultId: "DEAL-LOCAL-QA98820", notifyOwner: true,
      });
      await storageAssignment.locator('section[aria-labelledby="history-heading"]')
        .getByText(followUpNote, { exact: true }).waitFor();
      assert.ok(await completedDeal.isVisible());

      const previousResponse = storageAssignment.waitForResponse((response) => response.url() === origin + status);
      followUpChange.release();
      const outdatedDecision = await previousResponse;
      assert.equal(outdatedDecision.status(), 204);
      await outdatedDecision.finished();
      await storageAssignment.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await storageDetail.inputValue(), storageDraft);
    } finally {
      followUpChange.release();
    }

    await owner.selectOption("Jack");
    await writeSyntheticOwner("Jay");
    await storageRow.waitFor({ state: "detached" });
    await storageDetail.waitFor({ state: "detached" });
    const interruptedRestore = await holdReviewReply(storageAssignment);
    try {
      await owner.selectOption("Jay");
      assert.equal(await fixtureDeadline(interruptedRestore.captured, "requesting the reassigned lead"), 204);
      await storageRow.waitFor();
      assert.equal(await storageDetail.count(), 0);

      await writeSyntheticOwner("Jack");
      await storageRow.waitFor({ state: "detached" });
      await writeSyntheticOwner("Jay");
      await storageRow.waitFor();

      const previousResponse = storageAssignment.waitForResponse((response) => response.url() === origin + status);
      interruptedRestore.release();
      const outdatedDecision = await previousResponse;
      assert.equal(outdatedDecision.status(), 204);
      await outdatedDecision.finished();
      await storageAssignment.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await storageDetail.count(), 0, "an older admission must not reopen an assignment that was hidden by storage");
    } finally {
      interruptedRestore.release();
    }

    const restoreAfterStorage = await holdReviewReply(storageAssignment);
    try {
      await revealStorage();
      assert.equal(await fixtureDeadline(restoreAfterStorage.captured, "restoring reassigned lead details"), 204);
      assert.equal(await storageDetail.count(), 0);
    } finally {
      restoreAfterStorage.release();
    }
    await storageDetail.waitFor();
    assert.equal(await storageDetail.inputValue(), storageDraft);
    await owner.selectOption("Jay");
    await writeSyntheticOwner("Jack");
    await storageRow.waitFor({ state: "detached" });
    await storageDetail.waitFor({ state: "detached" });
    retainedReturns.push({
      page: storageAssignment, reopen: revealStorage, detail: storageDetail,
      label: "restoring an owner-filtered Reactivation assignment after a storage refresh",
    });

    // Run the saved-profile regression before later tests seed storage on every navigation.
    const identityPage = await profileA.newPage();
    try {
      await checkProfileIdentityAndDocuments(identityPage, origin);
    } finally {
      await identityPage.close();
    }
    await profileA.addInitScript(({ key, record }) => {
      localStorage.setItem(key, JSON.stringify([record]));
    }, { key: "yeg-client-profile-register-review-v1", record: initialProfile });
    for (const name of ["Ava Morgan", initialProfile.preferredName]) {
      const page = await profilePage(profileA);
      await rowButton(page, name).click();
      await page.locator(".cp-topbar").getByText(name, { exact: false }).waitFor();
      await page.close();
    }
    const organizerLead = {
      ...storageLead, id: "YEG-L-ORGANIZER-FIXTURE", clientName: "Synthetic organizer appointment",
      leadNotes: "Synthetic notes visible in the lead organizer", billAmount: 4321, documentsGiven: 2,
    };
    const calendarLead = {
      ...storageLead, id: "YEG-L-CALENDAR-FIXTURE", clientName: "Synthetic calendar appointment",
    };
    const laterMeeting = {
      ...storageLead, id: "YEG-L-LATER-MEETING-FIXTURE", clientName: "Synthetic future appointment",
      leadNotes: "Synthetic notes for the wider meeting timeframe",
    };
    const archivedLead = {
      ...storageLead, id: "YEG-L-ARCHIVE-FIXTURE", clientName: "Synthetic archived lead",
      leadNotes: "Synthetic notes for an archived Kanban card", leadStatus: "Nurture",
      statusChangedAt: "2020-01-10T00:00:00.000Z",
    };
    const laterMeetingDate = await a.evaluate(({ meeting, calendar, future, archived }) => {
      const key = "yello-created-rep-leads-v1";
      const leads = JSON.parse(localStorage.getItem(key) ?? "[]");
      const [year, month] = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Australia/Sydney", year: "numeric", month: "2-digit",
      }).format(new Date()).split("-").map(Number);
      const later = new Date();
      later.setDate(later.getDate() + 3);
      later.setHours(11, 0, 0, 0);
      localStorage.setItem(key, JSON.stringify([
        ...leads,
        { ...meeting, bookDateTime: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
        { ...calendar, bookDateTime: new Date(Date.UTC(year, month - 1, 14, 3)).toISOString() },
        { ...future, bookDateTime: later.toISOString() },
        archived,
      ]));
      return [later.getFullYear(), String(later.getMonth() + 1).padStart(2, "0"), String(later.getDate()).padStart(2, "0")].join("-");
    }, { meeting: organizerLead, calendar: calendarLead, future: laterMeeting, archived: archivedLead });
    for (const view of ["Kanban View", "Upcoming Meetings", "Calendar"]) {
      const page = await profileA.newPage();
      await page.goto(origin + "/rep-leads");
      await visible(page);
      const organizer = page.getByRole("tablist", { name: "Lead organizer view" });
      const open = () => organizer.getByRole("tab", { name: view === "Calendar" ? /Calendar/ : view, exact: view !== "Calendar" }).click();
      const list = () => organizer.getByRole("tab", { name: "List View", exact: true }).click();
      const records = view === "Kanban View" ? page.locator('[aria-label="Lead approval Kanban"]') : page;
      const detail = view === "Calendar"
        ? page.getByRole("button", { name: calendarLead.clientName, exact: true })
        : records.getByText(organizerLead.leadNotes, { exact: true });
      await open();
      await checkRetainedReturn(page, list, open, detail, "opening the Rep Leads " + view, async () => {
        if (view === "Kanban View") {
          const card = records.locator("article").filter({ has: page.getByText(organizerLead.leadNotes, { exact: true }) });
          await card.getByText("$4,321", { exact: true }).waitFor();
        }
      });
    }

    const meetingFilters = await profileA.newPage();
    await meetingFilters.goto(origin + "/rep-leads?view=meetings&rep=Jack");
    await visible(meetingFilters);
    const timeframe = meetingFilters.getByRole("tablist", { name: "Meeting timeframe" });
    const widen = () => timeframe.getByRole("tab", { name: "Next 7 Days", exact: true }).click();
    const narrow = () => timeframe.getByRole("tab", { name: "Next Day", exact: true }).click();
    const futureNotes = meetingFilters.getByText(laterMeeting.leadNotes, { exact: true });
    await widen();
    await checkRetainedReturn(meetingFilters, narrow, widen, futureNotes, "widening the Rep Leads meeting timeframe");

    const historyFilters = await profileA.newPage();
    await historyFilters.goto(origin + "/rep-leads?view=kanban&rep=Jack");
    await visible(historyFilters);
    const archive = historyFilters.getByRole("combobox", { name: "Bring back stage", exact: true });
    await archive.waitFor();
    const retainedOrganizer = historyFilters.getByRole("tablist", { name: "Lead organizer view" });
    const pendingCalendar = await holdReviewReply(historyFilters);
    try {
      await retainedOrganizer.getByRole("tab", { name: /Calendar/ }).click();
      assert.equal(await fixtureDeadline(pendingCalendar.captured, "requesting Calendar from Kanban"), 204);
      await retainedOrganizer.getByRole("tab", { name: "Kanban View", exact: true }).click();
      const response = historyFilters.waitForResponse((reply) => reply.url() === origin + status);
      pendingCalendar.release();
      await (await response).finished();
      await historyFilters.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await retainedOrganizer.getByRole("tab", { name: "Kanban View", exact: true }).getAttribute("aria-selected"), "true");
      assert.ok(await archive.isVisible());
      assert.equal(await historyFilters.getByText("Grid Calendar", { exact: true }).count(), 0);
    } finally {
      pendingCalendar.release();
    }
    const openArchive = () => archive.selectOption("Nurture");
    const closeArchive = () => archive.selectOption("current");
    await openArchive();
    await checkRetainedReturn(historyFilters, closeArchive, openArchive,
      historyFilters.getByText(archivedLead.leadNotes, { exact: true }), "restoring archived Rep Leads Kanban cards");

    const searchFilters = await profileA.newPage();
    await searchFilters.goto(origin + "/rep-leads?view=meetings&rep=Jack");
    await visible(searchFilters);
    const excludeMeeting = async () => {
      await searchFilters.getByPlaceholder("Name, date, phone or location").fill("nonexistent synthetic fixture");
      await searchFilters.getByRole("button", { name: /Search Leads/ }).click();
    };
    const clearMeetingSearch = () => searchFilters.getByRole("button", { name: /Clear/ }).click();
    await checkRetainedReturn(searchFilters, excludeMeeting, clearMeetingSearch,
      searchFilters.getByText(organizerLead.leadNotes, { exact: true }), "clearing the filter on protected meeting notes");

    const bookingFilters = await profileA.newPage();
    await bookingFilters.goto(origin + "/rep-leads?view=book&rep=Jack");
    await visible(bookingFilters);
    const appointmentDate = bookingFilters.getByLabel("Meeting Date", { exact: true });
    const originalDate = await appointmentDate.inputValue();
    const futureAppointment = () => appointmentDate.fill(laterMeetingDate);
    const restoreAppointment = () => appointmentDate.fill(originalDate);
    const bookingClients = bookingFilters.getByRole("combobox", { name: "Client", exact: true });
    const beforeBooking = await bookingClients.inputValue();
    const nextBooking = await bookingClients.locator("option").evaluateAll((choices, current) =>
      choices.find((option) => option.value && option.value !== current)?.value, beforeBooking);
    assert.ok(nextBooking);
    const dateSlot = bookingFilters.getByRole("region", { name: "Available meeting times" });
    const confirmNewBooking = bookingFilters.getByRole("button", { name: "Confirm Meeting", exact: true });
    const futureReservation = bookingFilters.getByRole("button", { name: new RegExp("Booked.*" + laterMeeting.clientName) });
    await dateSlot.getByRole("button", { name: /Available/ }).first().click();
    assert.ok(await confirmNewBooking.isEnabled());

    const pendingDate = await holdReviewReply(bookingFilters);
    try {
      await futureAppointment();
      assert.equal(await fixtureDeadline(pendingDate.captured, "changing the booking date"), 204);
      assert.ok(await confirmNewBooking.isDisabled());
      const clientReply = bookingFilters.waitForResponse((response) => response.url() === origin + status);
      await bookingClients.selectOption(nextBooking);
      assert.equal((await clientReply).status(), 204);
      assert.ok(await confirmNewBooking.isDisabled());
      await futureReservation.waitFor();
      assert.equal(await appointmentDate.inputValue(), laterMeetingDate);
      assert.equal(await bookingClients.inputValue(), nextBooking);
      pendingDate.release();
      assert.deepEqual(await fixtureDeadline(pendingDate.delivered, "delivering the older booking date check"), { status: 204 });
      await bookingFilters.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await appointmentDate.inputValue(), laterMeetingDate);
      assert.equal(await bookingClients.inputValue(), nextBooking);
      assert.ok(await confirmNewBooking.isDisabled());
    } finally {
      pendingDate.release();
    }

    await dateSlot.getByRole("button", { name: /Available/ }).first().click();
    await confirmNewBooking.click();
    await bookingFilters.waitForFunction(({ id, expected }) => {
      const saved = JSON.parse(localStorage.getItem("yello-rep-lead-workspace-v1") ?? "{}")[id];
      if (!saved?.bookDateTime) return false;
      const date = new Date(saved.bookDateTime);
      return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-") === expected;
    }, { id: nextBooking, expected: laterMeetingDate });
    const savedMeeting = await bookingFilters.evaluate((leadId) => {
      const record = JSON.parse(localStorage.getItem("yello-rep-lead-workspace-v1") ?? "{}")[leadId];
      const latest = JSON.parse(localStorage.getItem("yello-rep-lead-work-entries-v1") ?? "[]")[0];
      const date = new Date(record?.bookDateTime);
      const booked = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
      return [latest.kind, latest.leadId, booked];
    }, nextBooking);
    assert.deepEqual(savedMeeting, ["Meeting", nextBooking, laterMeetingDate]);
    await checkRetainedReturn(bookingFilters, restoreAppointment, futureAppointment, futureReservation,
      "changing the booking date to see a protected reservation");

    const dealPipeline = await profileA.newPage();
    await dealPipeline.goto(origin + "/deals?view=rep&rep=Jack");
    await visible(dealPipeline);
    const dealPages = dealPipeline.getByRole("navigation", { name: "Deal workspace pages" });
    const openPipeline = () => dealPages.getByRole("button", { name: /Kanban/ }).click();
    const openSummary = () => dealPages.getByRole("button", { name: /My Deals/ }).click();
    const syntheticDealCard = dealPipeline.getByRole("region", { name: "Deal Kanban", exact: true })
      .locator("article").filter({ has: dealPipeline.getByRole("heading", { name: completedDealClient, exact: true }) });
    await openPipeline();
    await checkRetainedReturn(dealPipeline, openSummary, openPipeline,
      syntheticDealCard.getByText("Est. $0", { exact: true }), "opening protected deal Kanban details");

    const dealSearch = await profileA.newPage();
    await dealSearch.goto(origin + "/deals?view=rep&rep=Jack");
    await visible(dealSearch);
    await dealSearch.getByRole("navigation", { name: "Deal workspace pages" }).getByRole("button", { name: /Kanban/ }).click();
    const pipelineSearch = dealSearch.getByPlaceholder("Client, address, deal, rep or system");
    const searchCommission = dealSearch.getByRole("region", { name: "Deal Kanban", exact: true })
      .locator("article").filter({ has: dealSearch.getByRole("heading", { name: completedDealClient, exact: true }) })
      .getByText("Est. $0", { exact: true });
    await checkRetainedReturn(dealSearch, () => pipelineSearch.fill("no synthetic deals match"),
      () => pipelineSearch.fill(""), searchCommission, "clearing Deals search to reveal a protected Kanban card");

    const managementDeals = await profileA.newPage();
    await managementDeals.goto(origin + "/deals?view=rep&rep=Jay");
    await visible(managementDeals);
    const managerDeals = () => managementDeals.getByRole("button", { name: "Management", exact: true }).click();
    const repDeals = () => managementDeals.getByRole("button", { name: "Rep view", exact: true }).click();
    await managerDeals();
    await checkRetainedReturn(managementDeals, repDeals, managerDeals,
      managementDeals.getByText(completedDealId, { exact: true }), "opening the management deal register from a rep view");

    const reviewClient = "Synthetic notification review";
    await a.evaluate((clientName) => {
      const key = "yello-missed-contact-reviews-v1";
      const reviews = JSON.parse(localStorage.getItem(key) ?? "[]");
      const detectedAt = new Date().toISOString();
      localStorage.setItem(key, JSON.stringify([...reviews, {
        id: "SYNTHETIC-NOTIFICATION-REVIEW", leadId: "YEG-L-ORGANIZER-FIXTURE",
        clientName, leadOwner: "Jack", dueAt: detectedAt, detectedAt, submittedAt: detectedAt,
        reason: "Synthetic QA reason", status: "Pending management review",
      }]));
    }, reviewClient);
    const inbox = await profileA.newPage();
    await inbox.goto(origin + "/rep-notifications?view=management&role=admin");
    await visible(inbox);
    const previewInbox = inbox.getByRole("combobox", { name: "Preview as", exact: true });
    const managerInbox = () => previewInbox.selectOption("Manager");
    const adminInbox = () => previewInbox.selectOption("Administrator");
    await managerInbox();
    await checkRetainedReturn(inbox, adminInbox, managerInbox,
      inbox.getByText(new RegExp("Review missed contact.*" + reviewClient)), "opening manager-only notification records");

    const managerUnread = await profileA.newPage();
    await managerUnread.goto(origin + "/rep-notifications?view=management");
    await visible(managerUnread);
    const reviewedNotice = managerUnread.locator("article").filter({ hasText: reviewClient });
    await reviewedNotice.getByRole("button", { name: /^Mark read/ }).click();
    await reviewedNotice.getByText("Read", { exact: true }).waitFor();
    const toggleUnread = () => managerUnread.getByRole("checkbox", { name: "Unread only", exact: true }).click();
    await checkRetainedReturn(managerUnread, toggleUnread, toggleUnread,
      reviewedNotice.getByText(new RegExp("Review missed contact.*" + reviewClient)),
      "clearing the unread filter to reopen a manager review");

    const registerProfile = await profileA.newPage();
    try {
      for (const [leadId, name] of [["PL-009001", "Demo Residential 01"], ["PL-009002", "Demo Residential 02"]]) {
        await registerProfile.goto(origin + "/lead-management");
        await registerProfile.getByRole("link", { name, exact: true }).click();
        await registerProfile.getByRole("heading", { name, exact: true }).waitFor();
        assert.equal(new URL(registerProfile.url()).searchParams.get("leadId"), leadId);
        await registerProfile.reload();
        await registerProfile.getByRole("heading", { name, exact: true }).waitFor();
      }
      await registerProfile.goto(origin + "/client-profile?leadId=MISSING-DEMO-LEAD");
      await registerProfile.getByRole("heading", { name: "Lead not found" }).waitFor();
      assert.equal(await registerProfile.getByRole("button", { name: "Save", exact: true }).count(), 0);
    } finally {
      await registerProfile.close();
    }

    const profileActivityNote = "Synthetic profile history awaiting reviewer admission";
    await a.evaluate(({ leadId, detail }) => {
      const key = "yello-rep-lead-work-entries-v1";
      const entries = JSON.parse(localStorage.getItem(key) ?? "[]");
      localStorage.setItem(key, JSON.stringify([{
        id: "SYNTHETIC-PROFILE-HISTORY", leadId, detail, kind: "Note", createdAt: new Date().toISOString(),
      }, ...entries]));
    }, { leadId: organizerLead.id, detail: profileActivityNote });
    const profileActivity = await profileA.newPage();
    await profileActivity.goto(origin + "/client-profile?leadId=" + organizerLead.id);
    await visible(profileActivity);
    const profileSections = profileActivity.getByRole("navigation", { name: "Client profile sections" });
    const openHistory = () => profileSections.getByRole("button", { name: /^Activity Log/ }).click();
    const closeHistory = () => profileSections.getByRole("button", { name: "Client", exact: true }).click();
    await openHistory();
    await checkRetainedReturn(profileActivity, closeHistory, openHistory,
      profileActivity.getByText(profileActivityNote, { exact: true }), "opening saved Client Profile activity evidence");

    const profileSave = await profileA.newPage();
    await profileSave.goto(origin + "/client-profile?leadId=" + organizerLead.id);
    await visible(profileSave);
    const preferredName = profileSave.getByRole("textbox", { name: /Preferred Name/ }).first();
    const olderName = "Synthetic name before the pending lookup";
    const newerName = "Synthetic name after the pending lookup";
    await preferredName.fill(olderName);
    const registerAdmission = await holdReviewReply(profileSave);
    try {
      await profileSave.getByRole("button", { name: /All Clients/ }).click();
      assert.equal(await fixtureDeadline(registerAdmission.captured, "returning to the register after a local save"), 204);
      await preferredName.fill(newerName);
      await profileSave.getByRole("button", { name: "Save", exact: true }).click();
      registerAdmission.release();
      assert.deepEqual(await fixtureDeadline(registerAdmission.delivered, "delivering the older register decision"), { status: 204 });
      await profileSave.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await preferredName.inputValue(), newerName);
      assert.equal(await profileSave.locator(".cp-register-app").count(), 0);
      const savedName = await profileSave.evaluate((leadId) => {
        const register = JSON.parse(localStorage.getItem("yeg-client-profile-register-review-v1") ?? "[]");
        const profiles = Array.isArray(register) ? register : [...register.revisions].reverse().map(entry => entry.profile).concat(register.profiles);
        return profiles.find((profile) => profile.leadId === leadId)?.preferredName;
      }, organizerLead.id);
      assert.equal(savedName, newerName);
    } finally {
      registerAdmission.release();
      await profileSave.close();
    }

    for (const closeAction of [/Back to Client Profile/, /^Book a Meeting/]) {
      const page = await profileA.newPage();
      await page.goto(origin + "/client-profile?leadId=" + organizerLead.id);
      await visible(page);
      const navigation = page.getByRole("navigation", { name: "Client profile sections" });
      await navigation.getByRole("button", { name: /^Activity Log/ }).click();
      const openBooking = () => page.getByRole("button", { name: /^Book a Meeting/ }).click();
      const returnToProfile = () => page.getByRole("button", { name: closeAction }).click();
      await checkRetainedReturn(page, openBooking, returnToProfile,
        page.getByText(profileActivityNote, { exact: true }), "returning from a Client Profile booking to protected evidence");
    }

    const listAfterLogout = await profileA.newPage();
    await listAfterLogout.goto(origin + "/rep-leads");
    await listAfterLogout.getByRole("table", { name: "My lead register" }).locator(".crm-record-name").first().waitFor();
    const sampleAfterLogout = await profilePage(profileA);
    const savedAfterLogout = await profilePage(profileA);
    const history = await profileA.newPage();
    await history.goto(origin + protectedPage);
    await visible(history);
    await history.goto(origin + signOut);

    await checkNativeSignOut(a, profileA, sessionA);
    await history.goBack();
    await reportSignIn(history);
    await listAfterLogout.getByRole("table", { name: "My lead register" }).locator(".crm-record-name").first().click();
    await reportSignIn(listAfterLogout);
    for (const [page, name] of [[sampleAfterLogout, "Ava Morgan"], [savedAfterLogout, initialProfile.preferredName]]) {
      await denyStaleSelection(page, () => rowButton(page, name).click(), async () => {
        assert.ok(await page.getByRole("heading", { name: "Every Client. One Clear Record." }).isVisible());
        assert.equal(await page.locator(".cp-topbar").getByText(name, { exact: false }).count(), 0);
      });
      await page.close();
    }
    for (const { page, open, overview, detail } of approvalCases) {
      await denyStaleSelection(page, open, async () => {
        assert.ok(await overview.isVisible());
        assert.equal(await detail.count(), 0);
      });
      await page.close();
    }
    for (const { page, open, dialog, label } of gpEditors) {
      await denyStaleSelection(page, open, async () => assert.equal(await dialog.count(), 0), label);
      await page.close();
    }
    for (const { page, reopen, detail, label } of retainedReturns) {
      await denyStaleSelection(page, reopen, async () => assert.equal(await detail.count(), 0), label);
      await page.close();
    }
    for (const { page, open, initial, detail, tab, startTab, content } of gpSections) {
      await denyStaleSelection(page, open, async () => {
        assert.ok(await initial.isVisible());
        assert.equal(await detail.count(), 0);
        if (content) assert.equal(await content.count(), 0);
      }, startTab + " to " + tab);
      await page.close();
    }
    await slots.getByRole("button", { name: /Available/ }).first().click();
    await denyStaleSelection(booking, () => clientChoice.selectOption(priorClient), async () => {
      assert.equal(await clientChoice.inputValue(), newClient);
      assert.ok(await confirm.isDisabled());
      assert.ok(await backToLead.isDisabled());
    });
    console.log("Approvals, GP sections and editors, the latest editor draft, Client Profile masking and the intended booking record passed.");
    await denyStaleSelection(deals, () => dealClient.selectOption("YEG-D-1054"), async () => {
      const addresses = await dealAddress();
      assert.ok(addresses.includes("8 King Road, Blacktown NSW"));
      assert.ok(!addresses.includes("14 Market Lane, Sydney NSW"));
    });
    await denyStaleSelection(reactivation, () => reactivation.getByRole("button", { name: "Review Olivia Martin YEG-D-1051" }).click(), async () => {
      const detail = await assignment.textContent();
      assert.match(detail, /YEG-D-1048/);
      assert.doesNotMatch(detail, /YEG-D-1051/);
    });
    await denyStaleSelection(activity, () => activity.getByRole("button", { name: /^Open evidence for Email/ }).click(), async () => {
      const detail = await activityEvidence.textContent();
      assert.match(detail, /EVT-007/);
      assert.doesNotMatch(detail, /EVT-008/);
    });
    await denyStaleSelection(inventory, () => inventorySale.selectOption("YEG-001226"), async () => {
      assert.match(await inventoryDetail.textContent(), /YEG-001219/);
      assert.doesNotMatch(await inventoryDetail.textContent(), /YEG-001226/);
    });
    await denyStaleSelection(commissions, () => commissionSale("YEG-001244").click(), async () => {
      assert.ok(await commissionDetail.isVisible());
      assert.equal(await commissions.getByText("Contract attached for management review.", { exact: true }).count(), 0);
    });
    for (const { page, reopen, detail, label } of commissionReturns) {
      await denyStaleSelection(page, () => reopen.click(), async () => assert.equal(await detail.count(), 0), label);
      await page.close();
    }
    await denyStaleSelection(gallery, () => gallery.getByRole("button", { name: /Next Report Page/ }).click(), async () => {
      const guide = await reportGuide.textContent();
      assert.match(guide, /The site imports 926.614 kWh/);
      assert.doesNotMatch(guide, /Export is 2.20 times/);
    });
    await denyStaleSelection(galleryThumbnail,
      () => galleryThumbnail.getByRole("button", { name: /Usage & Export Analysis/ }).click(), async () => {
        const guide = await thumbnailGuide.textContent();
        assert.match(guide, /The site imports 926.614 kWh/);
        assert.doesNotMatch(guide, /Export is 2.20 times/);
      }, "opening the report gallery thumbnail");
    await galleryThumbnail.close();
    const cookieA = provider.browserCookie(sessionA);
    for (const path of [protectedPage, status, pricing[0], pricing[1], script, publicImage, proposalImage]) {
      code(await request(path, { headers: { cookie: cookieA } }), 401, "inactive");
    }
    assert.equal((await request(status, { headers: { cookie: provider.browserCookie(sessionB) } })).status, 204);

    // A retained pricing tab must report the server's expiry, then recover through native sign-in.
    const fillPricing = async () => {
      const client = b.locator('input[list="preview-deals"]');
      try {
        await client.fill("Preview Residential Client", { timeout: 5000 });
      } catch (cause) {
        const page = await b.evaluate(() => ({
          path: location.pathname,
          title: document.title,
          masked: document.documentElement.hasAttribute("data-review-pending"),
          pricingForm: !!document.querySelector(".prerequisite-shell"),
          pricingInputs: document.querySelectorAll(".prerequisite-shell input").length,
          visibleHeadings: [...document.querySelectorAll("h1,h2")].slice(0, 4).map((item) => item.textContent),
        }));
        throw new Error("Pricing form missing from the admitted synthetic browser page: " + JSON.stringify(page), { cause });
      }
      for (const [label, option] of [["System Type", "PV"], ["Client Type", "Residential"], ["Building Type", "Torrens Title"],
        ["Phase Type", "Single Phase"], ["Roof Type", "Tile"], ["Height", "Single"]]) {
        await b.getByLabel(label, { exact: false }).first().selectOption(option);
      }
    };
    const approvedPrices = b.getByRole("button", { name: /Show my approved prices/ });
    await b.goto(origin + "/");
    await visible(b);
    await fillPricing();
    sessionB.cutoff = new Date(Date.now() - 100).toISOString();
    await approvedPrices.click();
    await b.getByText("Your Sales CRM session expired.").waitFor();
    await b.getByRole("link", { name: "Sign in again" }).click();
    await submitLogin(b, reviewerB.email);
    await visible(b);
    await fillPricing();
    await approvedPrices.click();
    await b.getByRole("button", { name: "Compare", exact: true }).first().waitFor();
    const builder = b.getByRole("dialog", { name: "Build deal", exact: true });
    const generateProposal = builder.getByRole("button", { name: "Generate proposal", exact: true });
    const quotePath = "/api/deal-quote";
    const openBuilder = async () => {
      await b.getByRole("button", { name: "Upgrade", exact: true }).first().click();
      await builder.locator(".configuration-strip").waitFor();
      assert.ok(await generateProposal.isEnabled());
    };
    const checkLowerPrice = async () => {
      await builder.locator(".price-check input").fill("10000");
      await builder.locator(".lower-price-fields select").selectOption("Price Match");
      await builder.getByRole("button", { name: "Check price", exact: true }).click();
    };

    const renewedSession = await activeSession(profileB);
    await openBuilder();
    const earlierQuote = await holdReviewReply(b, quotePath);
    try {
      await checkLowerPrice();
      assert.equal(await fixtureDeadline(earlierQuote.captured, "an admitted lower-price check"), 200);

      renewedSession.cutoff = new Date(Date.now() - 100).toISOString();
      const deniedQuote = b.waitForResponse((response) => response.url() === origin + quotePath);
      await builder.getByRole("spinbutton", { name: "Custom system size", exact: true }).fill("11.2");
      assert.equal((await deniedQuote).status(), 401);
      const expiry = builder.locator(".grand-total em").filter({ hasText: "Your Sales CRM session expired." });
      await expiry.waitFor();
      assert.ok(await generateProposal.isDisabled());

      const previousResponse = b.waitForResponse((response) => response.url() === origin + quotePath);
      earlierQuote.release();
      const outdatedQuote = await previousResponse;
      assert.equal(outdatedQuote.status(), 200);
      await outdatedQuote.finished();
      await b.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.ok(await expiry.isVisible());
      assert.ok(await generateProposal.isDisabled());
      assert.equal(await builder.locator(".configuration-strip").count(), 0);
    } finally {
      earlierQuote.release();
    }
    await builder.getByRole("link", { name: "Sign in again" }).click();
    await submitLogin(b, reviewerB.email);
    await visible(b);
    await fillPricing();
    await approvedPrices.click();
    await openBuilder();
    const acceptedCheck = await holdReviewReply(b, quotePath);
    let protectionMessage;
    try {
      await checkLowerPrice();
      assert.equal(await fixtureDeadline(acceptedCheck.captured, "a price check completed while closing the builder"), 200);
      assert.ok(await generateProposal.isDisabled());
      await builder.getByRole("button", { name: "Close deal builder", exact: true }).click();
      await builder.waitFor({ state: "detached" });
      const previousResponse = b.waitForResponse((response) => response.url() === origin + quotePath);
      acceptedCheck.release();
      const currentQuote = await previousResponse;
      assert.equal(currentQuote.status(), 200);
      protectionMessage = (await currentQuote.json()).priceProtection?.message;
      assert.ok(protectionMessage);
    } finally {
      acceptedCheck.release();
    }
    const settledProposal = b.locator(".deal-bar").getByRole("button", { name: "Generate proposal", exact: true });
    await settledProposal.waitFor();
    await b.waitForFunction(() => {
      const action = document.querySelector(".deal-bar button.proposal-button");
      return action && !action.disabled;
    });
    await b.locator(".deal-bar").getByRole("button", { name: "Edit deal", exact: true }).click();
    await builder.locator(".protection-result").getByText(protectionMessage, { exact: true }).waitFor();

    const changedLowerPrice = await holdReviewReply(b, quotePath);
    try {
      await checkLowerPrice();
      assert.equal(await fixtureDeadline(changedLowerPrice.captured, "a lower-price decision before changing the request"), 200);
      await builder.getByRole("button", { name: "Close deal builder", exact: true }).click();
      await b.locator(".deal-bar").getByRole("button", { name: "Edit deal", exact: true }).click();
      await builder.locator(".price-check input").fill("9000");
      assert.equal(await builder.locator(".protection-result").count(), 0);
      const response = b.waitForResponse((reply) => reply.url() === origin + quotePath);
      changedLowerPrice.release();
      await (await response).finished();
      await b.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await builder.locator(".price-check input").inputValue(), "9000");
      assert.equal(await builder.locator(".protection-result").count(), 0);
    } finally {
      changedLowerPrice.release();
    }

    const reasonChoice = builder.locator(".lower-price-fields select");
    const reasonText = builder.getByPlaceholder("Give the reason");
    for (const mode of ["reason", "other"]) {
      await builder.locator(".price-check input").fill("10000");
      await reasonChoice.selectOption(mode === "reason" ? "Price Match" : "Other");
      if (mode === "other") await reasonText.fill("Initial synthetic comparison");
      const heldReason = await holdReviewReply(b, quotePath);
      try {
        await builder.getByRole("button", { name: "Check price", exact: true }).click();
        assert.equal(await fixtureDeadline(heldReason.captured, "a lower-price decision before editing the " + mode), 200);
        if (mode === "reason") await reasonChoice.selectOption("Repeat Client");
        else await reasonText.fill("Updated synthetic comparison");
        const response = b.waitForResponse((reply) => reply.url() === origin + quotePath);
        heldReason.release();
        const oldDecision = await response;
        const request = oldDecision.request().postDataJSON();
        assert.equal(request.requestedPrice, 10000);
        assert.equal(request.lowerPriceReason, mode === "reason" ? "Price Match" : "Other");
        if (mode === "other") assert.equal(request.lowerPriceOtherReason, "Initial synthetic comparison");
        const result = await oldDecision.json();
        assert.deepEqual(result.priceProtection, {
          status: "approved", requestedPrice: 10000, approvedPrice: 10000, message: "Price approved by GP Protection.",
        });
        await b.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.equal(await builder.locator(".price-check input").inputValue(), "10000");
        assert.equal(await builder.locator(".protection-result").count(), 0);
      } finally {
        heldReason.release();
      }
    }
    await checkLowerPrice();
    await builder.locator(".protection-result").waitFor();

    const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
    const previousTotal = await builder.locator(".grand-total strong").textContent();
    const approvedPackages = builder.locator(".builder-section.hot select");
    const originalPackage = await approvedPackages.inputValue();
    const differentPackage = await approvedPackages.evaluate((select) => {
      const shownPrice = (option) => option.textContent.match(/\$[\d,]+$/)?.[0];
      const shownSize = (option) => option.textContent.match(/^[\d.]+ kW/)?.[0];
      const currentPrice = shownPrice(select.selectedOptions[0]);
      const currentSize = shownSize(select.selectedOptions[0]);
      const different = Array.from(select.options).find((option) =>
        option.value && shownPrice(option) && shownPrice(option) !== currentPrice &&
        shownSize(option) && shownSize(option) !== currentSize);
      return different && { packageId: different.value, sizeLabel: shownSize(different) + " package size" };
    });
    assert.ok(differentPackage, "The fixture must offer another approved package with a different size and price.");
    await b.evaluate((target) => {
      window.salesQaPackageCommit = { ...target, observed: false };
    }, differentPackage);
    const changedQuote = await holdReviewReply(b, quotePath);
    let updatedTotal;
    try {
      await approvedPackages.selectOption(differentPackage.packageId);
      await b.waitForFunction(() => window.salesQaPackageCommit?.observed, null, { timeout: 5000 });
      const showedPreviousDecision = await b.evaluate(() => {
        const result = window.salesQaPackageCommit.showedPreviousDecision;
        delete window.salesQaPackageCommit;
        return result;
      });
      assert.equal(showedPreviousDecision, false, "The first commit showing the new package must omit the old decision.");
      assert.equal(await builder.locator(".protection-result").count(), 0);
      assert.equal(await fixtureDeadline(changedQuote.captured, "pricing a different approved package before close"), 200);
      assert.ok(await generateProposal.isDisabled());
      assert.equal(await builder.locator(".protection-result").count(), 0);
      await builder.getByRole("button", { name: "Close deal builder", exact: true }).click();
      await builder.waitFor({ state: "detached" });
      await b.locator(".deal-bar").getByRole("button", { name: "Edit deal", exact: true }).click();
      await builder.waitFor();
      assert.equal(await builder.locator(".protection-result").count(), 0);
      await builder.getByRole("button", { name: "Close deal builder", exact: true }).click();
      await builder.waitFor({ state: "detached" });
      const responseAfterClose = b.waitForResponse((response) => response.url() === origin + quotePath);
      changedQuote.release();
      const currentQuote = await responseAfterClose;
      assert.equal(currentQuote.status(), 200);
      updatedTotal = money.format((await currentQuote.json()).totalPrice);
      assert.notEqual(updatedTotal, previousTotal);
    } finally {
      changedQuote.release();
    }
    await b.waitForFunction((expected) =>
      document.querySelector(".deal-bar strong")?.textContent?.trim().match(/\$[\d,]+$/)?.[0] === expected,
    updatedTotal);
    await settledProposal.click();
    const proposal = b.locator(".proposal-workflow");
    await proposal.locator(".proposal-summary").getByText(updatedTotal, { exact: true }).waitFor();
    await proposal.locator(".modal-heading button").click();
    await b.locator(".deal-bar").getByRole("button", { name: "Edit deal", exact: true }).click();
    await builder.locator(".configuration-strip").waitFor();
    assert.equal(await builder.locator(".protection-result").count(), 0);

    const closedBuilderSession = await activeSession(profileB);
    closedBuilderSession.unavailable = true;
    const ordinaryFailure = await holdReviewReply(b, quotePath);
    try {
      await approvedPackages.selectOption(originalPackage);
      assert.equal(await fixtureDeadline(ordinaryFailure.captured, "an unavailable pricing response before close"), 503);
      await builder.getByRole("button", { name: "Close deal builder", exact: true }).click();
      await builder.waitFor({ state: "detached" });
    } finally {
      ordinaryFailure.release();
    }
    const closedFailure = b.getByRole("alert").filter({ hasText: "Approved pricing is temporarily unavailable. Please contact management." });
    await closedFailure.waitFor();
    assert.equal(await b.locator(".deal-bar").count(), 0);
    await closedFailure.getByRole("button", { name: "Edit deal", exact: true }).click();
    assert.equal(await approvedPackages.inputValue(), originalPackage);
    closedBuilderSession.unavailable = false;
    const retryResponse = b.waitForResponse((response) => response.url() === origin + quotePath);
    await builder.getByRole("button", { name: "Retry quote", exact: true }).click();
    const retried = await retryResponse;
    assert.equal(retried.status(), 200);
    assert.equal(retried.request().postDataJSON().basePackageId, originalPackage);
    const recoveredQuote = await retried.json();
    assert.equal(recoveredQuote.packageId, originalPackage);
    await builder.locator(".grand-total").getByText(money.format(recoveredQuote.totalPrice), { exact: true }).waitFor();
    await builder.locator(".configuration-strip").waitFor();
    assert.equal(await approvedPackages.inputValue(), originalPackage);
    assert.ok(await generateProposal.isEnabled());
    closedBuilderSession.cutoff = new Date(Date.now() - 100).toISOString();
    const closedBuilderDenial = await holdReviewReply(b, quotePath);
    try {
      await checkLowerPrice();
      assert.equal(await fixtureDeadline(closedBuilderDenial.captured, "pricing denial before closing the builder"), 401);
      assert.ok(await generateProposal.isDisabled());
      await builder.getByRole("button", { name: "Close deal builder", exact: true }).click();
      await builder.waitFor({ state: "detached" });
      const externalProposal = b.locator(".deal-bar").getByRole("button", { name: "Generate proposal", exact: true });
      await externalProposal.waitFor();
      assert.ok(await externalProposal.isDisabled());
    } finally {
      closedBuilderDenial.release();
    }
    const closedExpiry = b.getByRole("alert").filter({ hasText: "Your Sales CRM session expired." });
    await closedExpiry.getByRole("link", { name: "Sign in again" }).waitFor();
    assert.equal(await b.locator(".deal-bar").count(), 0);
    assert.equal(await b.getByRole("button", { name: "Generate proposal", exact: true }).count(), 0);
    console.log("A current successful price check settled after close, and a held pricing denial cleared the pending deal.");
    console.log("Edge native sign-in, independent profiles, stale form, proposal/logo, restored navigation, retained record selection and pricing re-admission passed.");
    console.log("A held successful price check did not overwrite a later pricing denial or re-enable proposal generation.");
  } finally {
    await browser.close();
  }
}
