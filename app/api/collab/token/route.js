import { NextResponse } from "next/server";
import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { del, get } from "@vercel/blob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const key = process.env.ABLY_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "Live rooms are not configured yet. Add ABLY_API_KEY to the Vercel project environment." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const url = new URL(request.url);
  const room = url.searchParams.get("room") || "";
  const clientId = url.searchParams.get("clientId") || "guest";
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(room)) return NextResponse.json({ error: "A valid room ID is required." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(clientId)) return NextResponse.json({ error: "Invalid client identity." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const proof = url.searchParams.get("proof") || "";
  let tokenTtl = 3600000;
  try {
    const roomPath = "snaptalk-rooms/" + room + ".json";
    const roomBlob = await get(roomPath, { access: "private", useCache: false });
    if (!roomBlob || roomBlob.statusCode !== 200) return NextResponse.json({ error: "This SnapTalk room does not exist or is no longer available." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    if (roomBlob?.statusCode === 200) {
      const roomRecord = JSON.parse(await new Response(roomBlob.stream).text());
      if (roomRecord.expiresAt) {
        const expiresAt = Number(roomRecord.expiresAt);
        if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
          await del(roomPath, { access: "private" });
          return NextResponse.json({ error: "This SnapTalk room has expired. Its invite link is no longer accessible." }, { status: 410, headers: { "Cache-Control": "no-store" } });
        }
        tokenTtl = Math.min(tokenTtl, expiresAt - Date.now());
      }
      if (roomRecord.passcodeHash) {
        const [proofRoom, expiryText, signature] = proof.split(".");
        const expiry = Number(expiryText);
        const expected = createHmac("sha256", key).update(room + ":" + expiry).digest("hex");
        const a = Buffer.from(signature || "");
        const b = Buffer.from(expected);
        if (proofRoom !== room || !Number.isFinite(expiry) || expiry < Date.now() || expiry > Date.now() + 3600000 || a.length !== b.length || !timingSafeEqual(a, b)) {
          return NextResponse.json({ error: "This room requires a valid passcode before joining." }, { status: 403, headers: { "Cache-Control": "no-store" } });
        }
      }
    }
  } catch (error) {
    console.error("SnapTalk room access check failed", error);
    return NextResponse.json({ error: "Could not verify room access." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }


  try {
    const capability = JSON.stringify({ ["snapurl-room:" + room]: ["publish", "subscribe", "presence"] });
    const response = await fetch("https://rest.ably.io/keys/" + key.split(":")[0] + "/requestToken", {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(key).toString("base64"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ keyName: key.split(":")[0], clientId, capability, ttl: tokenTtl, timestamp: Date.now(), nonce: randomBytes(16).toString("hex") }),
      cache: "no-store",
    });
    const responseText = await response.text();
    let payload;
    try { payload = JSON.parse(responseText); }
    catch { payload = { message: responseText.slice(0, 500) }; }
    if (!response.ok) {
      console.error("Ably token request failed", response.status, JSON.stringify(payload));
      return NextResponse.json(
        { error: "The live-room service could not authorize this connection.", upstreamStatus: response.status },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (!payload?.token) {
      console.error("Ably token response did not contain a token", JSON.stringify(payload));
      return NextResponse.json({ error: "The live-room service returned an invalid token response." }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }
    return new Response(payload.token, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Ably token request failed", error);
    return NextResponse.json({ error: "The live-room service is temporarily unavailable." }, { status: 503 });
  }
}
