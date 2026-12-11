import { del, get } from "@vercel/blob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const validId = /^[A-Za-z0-9_-]{20,40}$/;

export async function GET(_request, { params }) {
  const { id } = await params;
  if (!validId.test(id)) return Response.json({ error: "Invalid share." }, { status: 404, headers: noStore });
  try {
    const metaBlob = await get(`image-host-meta/${id}.json`, { access: "private", useCache: false });
    if (!metaBlob || metaBlob.statusCode !== 200) return Response.json({ error: "Share not found." }, { status: 404, headers: noStore });
    const metadata = JSON.parse(await new Response(metaBlob.stream).text());
    if (metadata.expiresAt && metadata.expiresAt <= Date.now()) {
      await del(metadata.pathname, { access: "private" });
      await del(`image-host-meta/${id}.json`, { access: "private" });
      return Response.json({ error: "This share has expired." }, { status: 410, headers: noStore });
    }
    const blob = await get(metadata.pathname, { access: "private", useCache: false });
    if (!blob || blob.statusCode !== 200) return Response.json({ error: "Shared file is unavailable." }, { status: 404, headers: noStore });
    const filename = String(metadata.filename || "shared-file").replace(/[^A-Za-z0-9._ -]/g, "_");
    return new Response(blob.stream, { headers: {
      ...noStore,
      "Content-Type": metadata.contentType || "application/octet-stream",
      "Content-Disposition": metadata.kind === "zip" ? `attachment; filename="${filename}"` : "inline",
      "Content-Length": String(metadata.size || ""),
    }});
  } catch (error) {
    console.error("Image share content failed", error);
    return Response.json({ error: "Could not load this shared file." }, { status: 503, headers: noStore });
  }
}