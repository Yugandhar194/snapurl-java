import { createHmac, timingSafeEqual } from "node:crypto";
import { syncKnowledgeBase } from "../knowledge";
import { noStore } from "../knowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "GitHub webhook syncing is not configured." }, { status: 503, headers: noStore });
  const raw = await request.text();
  const signature = request.headers.get("x-hub-signature-256") || "";
  const expected = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
  const signatureBytes = Buffer.from(signature);
  const expectedBytes = Buffer.from(expected);
  if (signatureBytes.length !== expectedBytes.length || !timingSafeEqual(signatureBytes, expectedBytes)) {
    return Response.json({ error: "Invalid webhook signature." }, { status: 401, headers: noStore });
  }

  try {
    const event = JSON.parse(raw);
    if (event?.ref && event.ref !== "refs/heads/main" && event.ref !== "refs/heads/master") {
      return Response.json({ ok: true, ignored: true }, { headers: noStore });
    }
    const index = await syncKnowledgeBase();
    return Response.json({ ok: true, syncedAt: index.syncedAt, fileCount: index.fileCount }, { headers: noStore });
  } catch (error) {
    console.error("AI Guide GitHub webhook sync failed", error);
    return Response.json({ error: "The repository index could not be refreshed." }, { status: 503, headers: noStore });
  }
}
