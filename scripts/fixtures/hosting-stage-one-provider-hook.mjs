const fixture = new URL(process.env.QA_SUPABASE_FIXTURE);
if (fixture.protocol !== "http:" || fixture.hostname !== "127.0.0.1") throw new Error("Expected loopback provider fixture.");
const nativeFetch = globalThis.fetch;
globalThis.fetch = (input, options) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.origin === "https://bbkgwqoigmznxirztkii.supabase.co") {
    return nativeFetch(new URL(url.pathname + url.search, fixture), options);
  }
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") return nativeFetch(input, options);
  throw new Error("This synthetic test process permits loopback network requests only.");
};
