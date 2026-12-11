import { createHash } from "node:crypto";
import { del, get } from "@vercel/blob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const validId = /^[A-Za-z0-9_-]{20,40}$/;

async function readMetadata(id) {
  const result = await get(`image-host-meta/${id}.json`, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200) return null;
  return JSON.parse(await new Response(result.stream).text());
}

export async function GET(_request, { params }) {
  const { id } = await params;
  if (!validId.test(id)) return Response.json({ error: "Invalid share." }, { status: 404, headers: noStore });
  try {
    const metadata = await readMetadata(id);
    if (!metadata) return Response.json({ error: "Share not found." }, { status: 404, headers: noStore });
    if (metadata.expiresAt && metadata.expiresAt <= Date.now()) { await del(metadata.pathname, { access: "private" }); await del(`image-host-meta/${id}.json`, { access: "private" }); return Response.json({ error: "This share has expired." }, { status: 410, headers: noStore }); }
    return Response.json({ id: metadata.id, filename: metadata.filename, contentType: metadata.contentType, size: metadata.size, kind: metadata.kind }, { headers: noStore });
  } catch (error) {
    console.error("Image share lookup failed", error);
    return Response.json({ error: "Could not load this share." }, { status: 503, headers: noStore });
  }
}

export async function DELETE(request, { params }) {
  const { id } = await params;
  if (!validId.test(id)) return Response.json({ error: "Invalid share." }, { status: 404, headers: noStore });
  try {
    const metadata = await readMetadata(id);
    if (!metadata) return Response.json({ error: "Share not found." }, { status: 404, headers: noStore });
    const token = request.headers.get("x-delete-token") || "";
    const supplied = createHash("sha256").update(token).digest("hex");
    if (!token || supplied !== metadata.deleteTokenHash) return Response.json({ error: "Delete permission was not provided." }, { status: 403, headers: noStore });
    await del(metadata.pathname, { access: "private" });
    await del(`image-host-meta/${id}.json`, { access: "private" });
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    console.error("Image delete failed", error);
    return Response.json({ error: "Could not delete this share." }, { status: 503, headers: noStore });
  }
}