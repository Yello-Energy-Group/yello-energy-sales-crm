import { salesSession } from "../../../../lib/session";
import { callRpc, isRepId } from "../../../../lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const cache = { "Cache-Control": "private, no-store" };
  const missing = () => new Response(null, { status: 404, headers: cache });
  if (!isRepId(id)) return missing();
  const session = await salesSession();
  if (session.kind === "unavailable")
    return new Response(null, { status: 503, headers: cache });
  if (session.kind !== "ok" || session.role === "allocator") return missing();
  const result = await callRpc("yello_sales_document_content", session.token, {
    p_id: id,
  });
  if (result.kind === "denied") return missing();
  if (result.kind !== "ok" || !Array.isArray(result.value))
    return new Response(null, { status: 503, headers: cache });
  if (!result.value.length) return missing();
  const doc = result.value[0];
  if (
    result.value.length !== 1 ||
    !doc ||
    typeof doc.body !== "string" ||
    typeof doc.filename !== "string"
  )
    return new Response(null, { status: 503, headers: cache });
  const filename = doc.filename.replace(/[\r\n/\\]/g, "_");
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16),
  );
  const types = ["application/pdf", "text/plain", "image/jpeg", "image/png"];
  return new Response(new Uint8Array(Buffer.from(doc.body, "base64")), {
    headers: {
      ...cache,
      "Content-Disposition": `attachment; filename*=UTF-8''${encoded}`,
      "Content-Type": types.includes(doc.mime_type)
        ? doc.mime_type
        : "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
