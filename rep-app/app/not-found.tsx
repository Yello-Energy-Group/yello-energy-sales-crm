import { Brand } from "./sales-shell";

export default function NotFound() {
  return (
    <main className="auth-page">
      <Brand />
      <section className="auth-card">
        <h1>Page unavailable</h1>
        <a className="button primary" href="/">Back to Yello Sales</a>
      </section>
    </main>
  );
}
