import { randomBytes, createHash } from "node:crypto";
import { put } from "@vercel/blob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const idPattern = /^[A-Za-z0-9_-]{20,40}$/;
const maxImageBytes = 12 * 1024 * 1024;
const maxZipBytes = 50 * 1024 * 1024;

const safeName = (name) => String(name || "image").split("/").pop().split(String.fromCharCode(92)).pop().replace(/[^A-Za-z0-9._ -]/g, "_").slice(0, 140);
const tokenHash = (token) => createHash("sha256").update(token).digest("hex");

export async function POST(request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    const isZip = form.get("kind") === "zip";
    if (!(file instanceof File)) return Response.json({ error: "Choose an image first." }, { status: 400, headers: noStore });
    const type = isZip ? "application/zip" : file.type;
    if (isZip ? type !== "application/zip" : !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(type)) {
      return Response.json({ error: "Only PNG, JPG, JPEG, WEBP, GIF images or a generated ZIP are supported." }, { status: 415, headers: noStore });
    }
    const limit = isZip ? maxZipBytes : maxImageBytes;
    if (!file.size || file.size > limit) return Response.json({ error: isZip ? "ZIP files must be 50 MB or smaller." : "Each image must be 12 MB or smaller." }, { status: 413, headers: noStore });
    const id = randomBytes(18).toString("base64url");
    const deleteToken = randomBytes(32).toString("base64url");
    const filename = safeName(file.name || (isZip ? "images.zip" : "image"));\n    const expiryDays = Number(form.get("expiry") || 0);\n    if (![0, 1, 7, 30].includes(expiryDays)) return Response.json({ error: "Invalid link lifetime." }, { status: 400, headers: noStore });\n    const expiresAt = expiryDays ? Date.now() + expiryDays * 86400000 : null;
    const blob = await put(`image-host/${id}/${filename}`, file, {
      access: "public",
      addRandomSuffix: false,
      contentType: type,
      cacheControlMaxAge: 31536000,
    });
    const metadata = {
      id, url: blob.url, pathname: blob.pathname, filename, contentType: type,
      size: file.size, createdAt: Date.now(), expiresAt, deleteTokenHash: tokenHash(deleteToken),
      kind: isZip ? "zip" : "image",
    };
    await put(`image-host-meta/${id}.json`, JSON.stringify(metadata), {
      access: "private", addRandomSuffix: false, allowOverwrite: false, contentType: "application/json",
    });
    return Response.json({ id, url: blob.url, filename, size: file.size, deleteToken, kind: metadata.kind }, { headers: noStore });
  } catch (error) {
    console.error("Image hosting upload failed", error);
    return Response.json({ error: "Upload failed. Check that Vercel Blob is connected and try again." }, { status: 503, headers: noStore });
  }
}

export { idPattern, noStore, tokenHash };