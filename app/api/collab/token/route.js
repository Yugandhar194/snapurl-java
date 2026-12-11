import { NextResponse } from "next/server";
import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { get } from "@vercel/blob";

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
  const room = (url.searchParams.get("room") || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  const clientId = (url.searchParams.get("clientId") || "guest").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 32);
  if (!room) return NextResponse.json({ error: "A room ID is required." }, { status: 400 });
  const proof = url.searchParams.get("proof") || "";
  try {
    const roomBlob = await get("snaptalk-rooms/" + room + ".json", { access: "private", useCache: false });
    if (roomBlob?.statusCode === 200) {
      const roomRecord = JSON.parse(await new Response(roomBlob.stream).text());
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
      body: JSON.stringify({ keyName: key.split(":")[0], clientId, capability, ttl: 3600000, timestamp: Date.now(), nonce: randomBytes(16).toString("hex") }),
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
