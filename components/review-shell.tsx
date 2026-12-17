import { sessionStatusPath, signInPath, signOutPath } from "@/lib/hosting/profile";

// Mask the document before paint. A restored page stays masked until its fresh admission check.
const guard = `(() => {
  const root = document.documentElement;
  function mask() { root.setAttribute("data-review-pending", ""); }
  let generation = 0;
  async function admit() {
    const current = ++generation;
    mask();
    let status = 0;
    try { status = (await fetch(location.pathname === "/sales-submission" ? "/api/assigned-session" : location.pathname === "/approvals" ? "/api/approval-session" : "${sessionStatusPath}", { cache: "no-store", credentials: "same-origin" })).status; }
    catch {}
    if (current !== generation) return;
    if (status === 204) root.removeAttribute("data-review-pending");
    else location.replace("${signInPath}");
  }
  window.addEventListener("pagehide", () => { ++generation; mask(); });
  window.addEventListener("pageshow", admit);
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
