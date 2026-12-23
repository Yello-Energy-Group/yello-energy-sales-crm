import { sessionStatusPath, signInPath, signOutPath } from "@/lib/hosting/profile";

// Mask the document before paint. A restored page stays masked until its fresh admission check.
const guard = `(() => {
  const root = document.documentElement;
  function mask() { root.setAttribute("data-review-pending", ""); }
  let generation = 0;
  const leadPage = ["/rep-leads","/lead-creation","/client-profile/lead"].includes(location.pathname) && new URLSearchParams(location.search).get("mode")==="rep";
  const allocating = location.pathname==="/lead-creation" && location.search==="?mode=allocate";
  const endpoint = allocating ? "/api/allocator-session" : leadPage ? "/api/lead-session" :
    location.pathname === "/sales-submission" ? "/api/assigned-session" :
    location.pathname === "/approvals" ? "/api/approval-session" : "${sessionStatusPath}";
  const scoped = endpoint !== "${sessionStatusPath}";
  async function admit() {
    const current = ++generation;
    mask();
    let status = 0;
    try {
      const pending = fetch(endpoint, {
        cache: "no-store", credentials: "same-origin", redirect: "error", signal: AbortSignal.timeout(12000)
      });
      // Share only a live request on this document. Never cache a permission.
      if (scoped) window.__salesAdmission = { endpoint, pending };
      status = (await pending).status;
    } catch {}
    if (current !== generation) return;
    delete window.__salesAdmission;
    if (status === 204) root.removeAttribute("data-review-pending");
    else location.replace("${signInPath}");
  }
  window.addEventListener("pagehide", () => {
    ++generation;
    delete window.__salesAdmission;
    mask();
  });
  window.addEventListener("pageshow", event => {
    if ((allocating || leadPage) && event.persisted) { location.reload(); return; }
    if (!scoped || event.persisted) void admit();
  });
  if (scoped) void admit();
})();`;

export function ReviewShellHead() {
  return <>
    <style>{"html[data-review-pending] body { visibility: hidden; }"}</style>
    <script dangerouslySetInnerHTML={{ __html: guard }} />
  </>;
}

export function ReviewSignOut() {
  return <a href={signOutPath} style={{ position: "fixed", top: 4, right: 8, zIndex: 9999, background: "white", color: "#17202b", padding: "2px 6px", fontSize: 12 }}>Sign out</a>;
}
