export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

function splitParagraphs(text) {
  return String(text || "").replace(/\r\n?/g, "\n").split(/\n\s*\n+/).map((part) => part.trim()).filter(Boolean);
}
function fixedChunks(text, size, overlap) {
  const words = String(text || "").split(/\s+/).filter(Boolean), chunks = [];
  let start = 0;
  while (start < words.length) {
    const end = Math.min(words.length, start + size);
    chunks.push(words.slice(start, end).join(" "));
    if (end === words.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}
function paragraphChunks(text, size, overlap) {
  const paragraphs = splitParagraphs(text), chunks = [];
  let current = [], count = 0;
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).length;
    if (current.length && count + words > size) {
      chunks.push(current.join("\n\n"));
      const carry = [];
      let carried = 0;
      for (let i = current.length - 1; i >= 0 && carried < overlap; i--) {
        carry.unshift(current[i]); carried += current[i].split(/\s+/).length;
      }
      current = carry; count = carried;
    }
    if (words > size) {
      if (current.length) { chunks.push(current.join("\n\n")); current = []; count = 0; }
      chunks.push(...fixedChunks(paragraph, size, overlap));
    } else { current.push(paragraph); count += words; }
  }
  if (current.length) chunks.push(current.join("\n\n"));
  return chunks;
}

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: "Send valid JSON." }, { status: 400, headers: noStore }); }
  const text = typeof body?.text === "string" ? body.text : "";
  if (!text.trim()) return Response.json({ error: "There is no extracted text to chunk." }, { status: 400, headers: noStore });
  if (text.length > 8_000_000) return Response.json({ error: "Chunking input exceeds 8 MB of text." }, { status: 413, headers: noStore });
  const strategy = body.strategy === "paragraph" ? "paragraph" : body.strategy === "fixed" ? "fixed" : null;
  if (!strategy) return Response.json({ error: "Semantic chunking is not enabled; choose fixed or paragraph chunking." }, { status: 422, headers: noStore });
  const size = Number(body.chunkSize || 500), overlap = Number(body.overlap ?? 60);
  if (!Number.isInteger(size) || size < 50 || size > 4000 || !Number.isInteger(overlap) || overlap < 0 || overlap >= size) {
    return Response.json({ error: "Chunk size must be 50–4000 words and overlap must be smaller than chunk size." }, { status: 400, headers: noStore });
  }
  const metadata = body.metadata && typeof body.metadata === "object" ? body.metadata : {};
  const documentId = String(body.documentId || "doc_unknown").slice(0, 100);
  const source = String(metadata.fileName || "document").slice(0, 180);
  const pageSegments = Array.isArray(body.pages) && body.pages.length
    ? body.pages.filter((page) => typeof page?.text === "string" && page.text.trim())
        .map((page) => ({ page: Number(page.page) || null, text: page.text }))
    : [{ page: null, text }];
  const pieces = pageSegments.flatMap((segment) => {
    const contents = strategy === "fixed"
      ? fixedChunks(segment.text, size, overlap)
      : paragraphChunks(segment.text, size, overlap);
    return contents.map((content) => ({ content, page: segment.page }));
  });
  const chunks = pieces.map(({ content, page }, index) => ({
    document_id: documentId,
    chunk_id: documentId + "_chunk_" + String(index + 1).padStart(4, "0"),
    source, content,
    metadata: {
      page, author: metadata.author || null,
      file_type: metadata.mimeType || null,
      extension: metadata.extension || null,
      estimated_tokens: Math.ceil(content.length / 4),
    },
  }));
  return Response.json({ strategy, chunkSize: size, overlap, chunks }, { headers: noStore });
}
