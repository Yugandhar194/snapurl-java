import { createHash, createHmac, randomBytes, scryptSync } from "node:crypto";
import { get, put } from "@vercel/blob";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const valid = /^[A-Za-z0-9_-]{3,40}$/;
const hashPass = p => scryptSync(p, process.env.ABLY_API_KEY || "snaptalk-room-passcode", 32).toString("hex");
const proof = (room, exp) => createHmac("sha256", process.env.ABLY_API_KEY).update(room + ":" + exp).digest("hex");
export async function POST(request) {
  try {
    const { room, passcode = "" } = await request.json();
    if (!valid.test(String(room || ""))) return Response.json({ error: "Invalid room ID." }, { status: 400, headers });
    if (typeof passcode !== "string" || passcode.length > 128) return Response.json({ error: "Passcodes must be 128 characters or fewer." }, { status: 400, headers });
    const existing = await get("snaptalk-rooms/" + room + ".json", { access: "private", useCache: false });
    if (existing?.statusCode === 200) return Response.json({ error: "This room is already registered." }, { status: 409, headers });
    const ownerToken = randomBytes(32).toString("base64url");
    const record = {
      room,
      passcodeHash: passcode ? hashPass(passcode) : null,
      ownerTokenHash: createHash("sha256").update(ownerToken).digest("hex"),
      createdAt: Date.now()
    };
    await put("snaptalk-rooms/" + room + ".json", JSON.stringify(record), {
      access: "private", addRandomSuffix: false, allowOverwrite: false, contentType: "application/json"
    });
    const exp = Date.now() + 3600000;
    return Response.json({
      ok: true,
      ownerToken,
      proof: record.passcodeHash ? room + "." + exp + "." + proof(room, exp) : null
    }, { headers });
  } catch (e) {
    console.error("SnapTalk room creation failed", e);
    return Response.json({ error: "Could not create the protected room. Check Vercel Blob configuration." }, { status: 503, headers });
  }
}
