import { redirect } from "next/navigation";
import { isConfigured, repSession, sessionCredential } from "../lib/session";
import { accessExpiry } from "../lib/supabase";
import { Brand, SignOut } from "./sales-shell";

const expiredMessage = "Session expired. Sign in again.";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ session?: string | string[] }> }) {
  const { session: notice } = await searchParams;
  const retryToken = notice === "sign-out-unavailable" ? await sessionCredential() : undefined;
  const canRetry = Boolean(retryToken && (accessExpiry(retryToken) ?? 0) > Date.now());
  const session = canRetry ? null : await repSession();
  if (session?.kind === "ok") redirect("/rep-leads");

  const configured = isConfigured();
  const unavailable = !configured || notice === "unavailable" || session?.kind === "unavailable";
  const canSignOut = canRetry || (session?.kind === "unavailable" && session.canSignOut);
  let message;
  if (canRetry) message = "Sign-out could not be confirmed. Try again.";
  else if (canSignOut) message = "Your Sales Rep details are temporarily unavailable.";
  else if (notice === "expired" || notice === "sign-out-unavailable" || session?.kind === "expired") message = expiredMessage;
  else if (unavailable) message = "Sign-in is temporarily unavailable.";
  else if (notice === "denied") message = "Unable to sign in with those details.";

  return (
    <main className="auth-page">
      <Brand />
      <section className="auth-card">
        <h1>{canSignOut ? "Yello Sales session" : "Sign in to Yello Sales"}</h1>
        {!message && <p>Use your Yello Sales account to view your leads.</p>}
        {message && <p className="notice" role="alert">{message}</p>}
        {canSignOut ? <SignOut retry={canRetry} /> : (
          <form className="sign-in" method="post" action="/api/session/sign-in">
            <label>Email<input name="email" type="email" autoComplete="username" maxLength={254} required disabled={!configured} /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" maxLength={1024} required disabled={!configured} /></label>
            <button className="button primary" type="submit" disabled={!configured}>Sign in</button>
          </form>
        )}
      </section>
    </main>
  );
}
