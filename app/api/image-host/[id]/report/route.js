import { randomBytes } from "node:crypto";
import { get, put } from "@vercel/blob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const validId = /^[A-Za-z0-9_-]{20,40}$/;

export async function POST(request, { params }) {
  const { id } = await params;
  if (!validId.test(id)) return Response.json({ error: "Invalid share." }, { status: 404, headers: noStore });
  try {
    const metadataBlob = await get(`image-host-meta/${id}.json`, { access: "private", useCache: false });
    if (!metadataBlob || metadataBlob.statusCode !== 200) return Response.json({ error: "Share not found." }, { status: 404, headers: noStore });
    const body = await request.json().catch(() => ({}));
    const reason = String(body.reason || "").trim().slice(0, 500);
    if (reason.length < 5) return Response.json({ error: "Please provide a short reason (at least 5 characters)." }, { status: 400, headers: noStore });
    const reportId = randomBytes(12).toString("hex");
    await put(`image-host-reports/${reportId}.json`, JSON.stringify({
      id, reason, createdAt: Date.now(), userAgent: request.headers.get("user-agent") || "unknown",
    }), { access: "private", addRandomSuffix: false, allowOverwrite: false, contentType: "application/json" });
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    console.error("Image report failed", error);
    return Response.json({ error: "Could not submit this report right now." }, { status: 503, headers: noStore });
  }
}