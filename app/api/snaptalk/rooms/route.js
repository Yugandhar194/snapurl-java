import { createHash, createHmac, randomBytes, scryptSync } from "node:crypto";
import { del, get, put } from "@vercel/blob";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const valid = /^[A-Za-z0-9_-]{3,40}$/;
const hashPass = p => scryptSync(p, process.env.ABLY_API_KEY || "snaptalk-room-passcode", 32).toString("hex");
const proof = (room, exp) => createHmac("sha256", process.env.ABLY_API_KEY).update(room + ":" + exp).digest("hex");
export async function POST(request) {
  try {
    const body = await request.json();
    const { room, passcode = "" } = body || {};
    const expiresInDays = body?.expiresInDays == null ? 7 : Number(body.expiresInDays);
    if (!valid.test(String(room || ""))) return Response.json({ error: "Invalid room ID." }, { status: 400, headers });
    if (typeof passcode !== "string" || passcode.length > 128) return Response.json({ error: "Passcodes must be 128 characters or fewer." }, { status: 400, headers });
    if (![0, 1, 7, 30].includes(expiresInDays)) return Response.json({ error: "Choose a room expiry of never, 1, 7 or 30 days." }, { status: 400, headers });
    const path = "snaptalk-rooms/" + room + ".json";
    const existing = await get(path, { access: "private", useCache: false });
    if (existing?.statusCode === 200) {
      const oldRecord = JSON.parse(await new Response(existing.stream).text());
      if (oldRecord?.expiresAt && Number(oldRecord.expiresAt) <= Date.now()) {
        await del(path, { access: "private" });
      } else {
        return Response.json({ error: "This room is already registered." }, { status: 409, headers });
      }
    }
    const ownerToken = randomBytes(32).toString("base64url");
    const expiresAt = expiresInDays ? Date.now() + expiresInDays * 86400000 : null;
    const record = {
      room,
      passcodeHash: passcode ? hashPass(passcode) : null,
      ownerTokenHash: createHash("sha256").update(ownerToken).digest("hex"),
      createdAt: Date.now(),
      expiresAt
    };
    await put(path, JSON.stringify(record), {
      access: "private", addRandomSuffix: false, allowOverwrite: false, contentType: "application/json"
    });
    const exp = Date.now() + 3600000;
    return Response.json({ ok: true, ownerToken, expiresAt, proof: record.passcodeHash ? room + "." + exp + "." + proof(room, exp) : null }, { headers });
  } catch (e) {
    console.error("SnapTalk room creation failed", e);
    return Response.json({ error: "Could not create the protected room. Check Vercel Blob configuration." }, { status: 503, headers });
  }
}
