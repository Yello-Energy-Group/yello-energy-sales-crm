// Loaded only by the synthetic browser test process, never by the Sales app.
const original = globalThis.fetch;
const local = new URL(process.env.YELLO_QA_PROVIDER);
if (local.hostname !== "127.0.0.1")
  throw Error("Expected loopback QA provider");
globalThis.fetch = (input, init) => {
  const url = new URL(
    typeof input === "string" || input instanceof URL ? input : input.url,
  );
  if (url.origin === "https://bbkgwqoigmznxirztkii.supabase.co")
    return original(new URL(url.pathname + url.search, local), init);
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost")
    return original(input, init);
  throw Error("Unexpected non-local request in QA");
};
