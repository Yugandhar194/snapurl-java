export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const maxBytes = 25 * 1024 * 1024;
const allowedExtensions = new Set([
  "pdf","doc","docx","rtf","txt","odt","epub","xls","xlsx","csv","ods",
  "ppt","pptx","odp","png","jpg","jpeg","tif","tiff","bmp","webp","gif",
  "html","htm","xml","json","yaml","yml","eml","msg",
]);
const rateWindow = 60_000;
const rateLimit = 8;
const requests = globalThis.__snapDocumentRequests || new Map();
globalThis.__snapDocumentRequests = requests;

function rateLimited(request) {
  const key = (request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim().slice(0, 80);
  const now = Date.now();
  const previous = (requests.get(key) || []).filter((time) => now - time < rateWindow);
  if (previous.length >= rateLimit) return true;
  previous.push(now);
  requests.set(key, previous);
  if (requests.size > 2000) {
    for (const [ip, times] of requests) if (!times.some((time) => now - time < rateWindow)) requests.delete(ip);
  }
  return false;
}

export async function POST(request) {
  if (rateLimited(request)) return Response.json({ error: "Too many extraction requests. Please wait a minute." }, { status: 429, headers: noStore });
  const workerUrl = process.env.DOCUMENT_WORKER_URL?.replace(/\/$/, "");
  const workerSecret = process.env.DOCUMENT_WORKER_SECRET;
  if (!workerUrl || !workerSecret) {
    return Response.json({ error: "Document processing is not configured yet. The private extraction worker must be connected." }, { status: 503, headers: noStore });
  }
  const length = Number(request.headers.get("content-length") || 0);
  if (length > maxBytes + 1024 * 1024) return Response.json({ error: "Files must be 25 MB or smaller." }, { status: 413, headers: noStore });
  let form;
  try { form = await request.formData(); } catch { return Response.json({ error: "Send a multipart file upload." }, { status: 400, headers: noStore }); }
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a document to extract." }, { status: 400, headers: noStore });
  if (!file.size || file.size > maxBytes) return Response.json({ error: "Files must be between 1 byte and 25 MB." }, { status: 413, headers: noStore });
  const extension = file.name.split(".").pop()?.toLowerCase() || "";
  if (!allowedExtensions.has(extension)) return Response.json({ error: "This file extension is not supported." }, { status: 415, headers: noStore });
  const forward = new FormData();
  forward.append("file", file, file.name);
  try {
    const response = await fetch(workerUrl + "/v1/extract", {
      method: "POST", headers: { Authorization: "Bearer " + workerSecret },
      body: forward, signal: AbortSignal.timeout(210_000), cache: "no-store",
    });
    const payload = await response.json().catch(() => ({ error: "The document worker returned an invalid response." }));
    if (!response.ok) return Response.json({ error: payload.detail || payload.error || "Document extraction failed." }, { status: response.status, headers: noStore });
    return Response.json(payload, { headers: noStore });
  } catch (error) {
    console.error("Document worker request failed", error);
    return Response.json({ error: "The document worker could not be reached. Check its deployment and health endpoint." }, { status: 503, headers: noStore });
  }
}
