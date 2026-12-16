import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { del, get, put } from "@vercel/blob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const valid = /^[A-Za-z0-9_-]{3,40}$/;

function safeEqualHex(actual, expected) {
  const a = Buffer.from(String(actual || ""), "hex");
  const b = Buffer.from(String(expected || ""), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request) {
  try {
    const body = await request.json();
    const currentRoom = body?.currentRoom;
    const newRoom = body?.newRoom;
    const ownerToken = body?.ownerToken;
    if (typeof currentRoom !== "string" || !valid.test(currentRoom) ||
        typeof newRoom !== "string" || !/^[a-z0-9_-]{3,40}$/.test(newRoom)) {
      return Response.json({ error: "Use 3–40 lowercase letters, numbers, hyphens or underscores for the new room URL." }, { status: 400, headers });
    }
    if (currentRoom === newRoom) return Response.json({ error: "Choose a different room URL." }, { status: 400, headers });
    if (typeof ownerToken !== "string" || ownerToken.length < 32 || ownerToken.length > 128) {
      return Response.json({ error: "Only the room creator can change this URL. Create a new room if you no longer have its owner access." }, { status: 403, headers });
    }
    const oldBlob = await get("snaptalk-rooms/" + currentRoom + ".json", { access: "private", useCache: false });
    if (!oldBlob || oldBlob.statusCode !== 200) return Response.json({ error: "The current room could not be found." }, { status: 404, headers });
    const record = JSON.parse(await new Response(oldBlob.stream).text());
    if (record.expiresAt && Number(record.expiresAt) <= Date.now()) {
      await del("snaptalk-rooms/" + currentRoom + ".json", { access: "private" });
      return Response.json({ error: "This SnapTalk room has expired and can no longer be renamed." }, { status: 410, headers });
    }
    const suppliedHash = createHash("sha256").update(ownerToken).digest("hex");
    if (!record.ownerTokenHash || !safeEqualHex(suppliedHash, record.ownerTokenHash)) {
      return Response.json({ error: "You don't have permission to change this room URL. Only its creator can rename it." }, { status: 403, headers });
    }
    const collision = await get("snaptalk-rooms/" + newRoom + ".json", { access: "private", useCache: false });
    if (collision?.statusCode === 200) return Response.json({ error: "That room URL is already taken. Try another one." }, { status: 409, headers });
    const updated = { ...record, room: newRoom, updatedAt: Date.now() };
    await put("snaptalk-rooms/" + newRoom + ".json", JSON.stringify(updated), {
      access: "private", addRandomSuffix: false, allowOverwrite: false, contentType: "application/json"
    });
    try {
      await del("snaptalk-rooms/" + currentRoom + ".json", { access: "private" });
    } catch (error) {
      console.error("SnapTalk old room cleanup failed after rename", error);
      await del("snaptalk-rooms/" + newRoom + ".json", { access: "private" }).catch(() => {});
      return Response.json({ error: "The room URL could not be changed safely. Your original URL is still active." }, { status: 503, headers });
    }
    const expiry = Date.now() + 3600000;
    const proof = updated.passcodeHash && process.env.ABLY_API_KEY
      ? newRoom + "." + expiry + "." + createHmac("sha256", process.env.ABLY_API_KEY).update(newRoom + ":" + expiry).digest("hex")
      : null;
    return Response.json({ ok: true, room: newRoom, proof, expiresAt: updated.expiresAt ?? null }, { headers });
  } catch (error) {
    console.error("SnapTalk room rename failed", error);
    return Response.json({ error: "Could not change this room URL right now." }, { status: 503, headers });
  }
}
