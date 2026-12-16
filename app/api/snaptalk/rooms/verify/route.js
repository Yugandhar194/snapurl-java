import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";
import { del, get } from "@vercel/blob";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const valid = /^[A-Za-z0-9_-]{3,40}$/;
const hashPass = p => scryptSync(p, process.env.ABLY_API_KEY, 32);
const makeProof = (room, exp) => createHmac("sha256", process.env.ABLY_API_KEY).update(room + ":" + exp).digest("hex");
export async function POST(request) {
  try {
    const body = await request.json();
    const room = body?.room, passcode = body?.passcode ?? "";
    if (typeof room !== "string" || !valid.test(room)) return Response.json({ error: "Invalid room code. Use 3–40 letters, numbers, hyphens or underscores." }, { status: 400, headers });
    if (typeof passcode !== "string" || passcode.length > 128) return Response.json({ error: "Invalid passcode." }, { status: 400, headers });
    if (!process.env.ABLY_API_KEY) return Response.json({ error: "Room verification is temporarily unavailable." }, { status: 503, headers });
    const path = "snaptalk-rooms/" + room + ".json";
    const blob = await get(path, { access: "private", useCache: false });
    if (!blob || blob.statusCode !== 200) return Response.json({ error: "This SnapTalk room does not exist or is no longer available." }, { status: 404, headers });
    const record = JSON.parse(await new Response(blob.stream).text());
    if (!record || record.room !== room) return Response.json({ error: "Room record is invalid." }, { status: 404, headers });
    if (record.expiresAt && Number(record.expiresAt) <= Date.now()) {
      await del(path, { access: "private" });
      return Response.json({ error: "This SnapTalk room has expired. Its invite link is no longer accessible." }, { status: 410, headers });
    }
    if (record.expiresAt && !Number.isFinite(Number(record.expiresAt))) return Response.json({ error: "Room expiry information is invalid." }, { status: 404, headers });
    if (!record.passcodeHash) return Response.json({ ok: true, requiresPasscode: false, proof: null, expiresAt: record.expiresAt ?? null }, { headers });
    if (!passcode) return Response.json({ error: "This room requires a passcode.", requiresPasscode: true }, { status: 401, headers });
    const actual = hashPass(passcode), expected = Buffer.from(record.passcodeHash, "hex");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return Response.json({ error: "Incorrect passcode. Please check it and try again.", requiresPasscode: true }, { status: 401, headers });
    const exp = Date.now() + 3600000;
    return Response.json({ ok: true, requiresPasscode: true, proof: room + "." + exp + "." + makeProof(room, exp), expiresAt: record.expiresAt ?? null }, { headers });
  } catch (e) {
    console.error("SnapTalk passcode verification failed", e);
    return Response.json({ error: "Could not verify this room passcode right now." }, { status: 503, headers });
  }
}
