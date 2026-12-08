import { createHash } from "node:crypto";

const reviewStyles = `body.review-document {
  box-sizing: border-box;
  min-height: 100vh;
  margin: 0;
  display: grid;
  place-items: center;
  padding: clamp(16px, 4vw, 48px);
  background: #f3f6fa;
  color: #142033;
  font: 1rem/1.5 "Segoe UI", Arial, sans-serif;
}
.review-document *, .review-document *::before {
  box-sizing: inherit;
}
.review-card {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  width: min(100%, 760px);
  border: 1px solid #dbe3ed;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 18px 44px rgba(18, 39, 64, .11);
}
.review-brand {
  position: relative;
  display: flex;
  align-items: center;
  overflow: hidden;
  isolation: isolate;
  padding: clamp(24px, 4.5vw, 44px);
  border-radius: 15px 0 0 15px;
  background: linear-gradient(145deg, #08111e, #0d1929 65%, #17314d);
  color: #f2f6fb;
}
.review-brand::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: auto -48px -85px auto;
  width: 218px;
  aspect-ratio: 1;
  transform: rotate(36deg);
  border: 1px solid rgba(137, 169, 200, .24);
  box-shadow: 0 0 0 24px rgba(47, 111, 168, .11);
}
.review-brand p {
  margin: 0;
  font: 600 clamp(1.2rem, 2.3vw, 1.5rem)/1.25 "Aptos Display", "Segoe UI", Arial, sans-serif;
}
.review-brand span {
  display: block;
  font-size: 2.45em;
  font-weight: 750;
  letter-spacing: -.055em;
}
.review-panel {
  min-width: 0;
  align-self: center;
  padding: clamp(24px, 5vw, 48px);
}
.review-panel h1 {
  margin: 0 0 24px;
  color: #0d1929;
  font: 700 clamp(1.5rem, 4vw, 2rem)/1.16 "Aptos Display", "Segoe UI", Arial, sans-serif;
  letter-spacing: -.025em;
}
.review-panel form {
  display: grid;
  gap: 16px;
}
.review-panel form p {
  margin: 0;
}
.review-panel label {
  display: grid;
  gap: 6px;
  font-weight: 600;
}
.review-panel input, .review-panel button {
  min-height: 44px;
  border: 1px solid #8295aa;
  border-radius: 7px;
  font: inherit;
}
.review-panel input {
  width: 100%;
  min-width: 0;
  padding: 8px 12px;
  background: #fff;
  color: #142033;
  font-weight: 400;
}
.review-panel button {
  margin-top: 4px;
  padding: 8px 16px;
  border-color: #1f5f99;
  background: linear-gradient(#2f6fa8, #1f5f99);
  color: #fff;
  font-weight: 700;
  cursor: pointer;
}
.review-panel button:hover {
  background: #1f5f99;
}
.review-panel :is(input, button):focus-visible {
  outline: 2px solid #1f5f99;
  outline-offset: 3px;
}
.review-panel [role="alert"] {
  margin: 0 0 20px;
  padding: 10px 12px;
  border-left: 3px solid #a13f4b;
  border-radius: 4px;
  background: #fff2f3;
  color: #782c37;
}
@media (max-width: 620px) {
  .review-card {
    grid-template-columns: minmax(0, 1fr);
    max-width: 450px;
  }
  .review-brand {
    padding: 18px 24px;
    border-radius: 15px 15px 0 0;
  }
  .review-brand span {
    display: inline;
    font-size: 1.25em;
    letter-spacing: -.03em;
  }
}
`;

const styleHash = createHash("sha256").update(reviewStyles).digest("base64");

export const plainReviewDocumentCsp = "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
export const reviewDocumentCsp = `${plainReviewDocumentCsp}; style-src 'sha256-${styleHash}'`;

export function renderSignInDocument(action: string, message = "") {
  const title = "Sales CRM sign-in";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${reviewStyles}</style></head>
<body class="review-document">
<main class="review-card">
  <div class="review-brand"><p><span>Yello</span> Energy Group</p></div>
  <div class="review-panel"><h1>${title}</h1>${message ? `<p role="alert">${message}</p>` : ""}
    <form method="post" action="${action}">
      <p><label>Email <input type="email" name="email" autocomplete="username" maxlength="254" required></label></p>
      <p><label>Password <input type="password" name="password" autocomplete="current-password" maxlength="1024" required></label></p>
      <button type="submit">Sign in</button>
    </form>
  </div>
</main></body></html>`;
}
