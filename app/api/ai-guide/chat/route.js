import { findFaq, retrieveChunks, callOpenAi, syncKnowledgeBase, trackUnanswered, noStore } from "../knowledge";
import { readKnowledgeIndex } from "../storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send a valid JSON request." }, { status: 400, headers: noStore });
  }

  const message = String(body?.message || "").trim().slice(0, 500);
  if (message.length < 3) {
    return Response.json({ error: "Ask a longer question." }, { status: 400, headers: noStore });
  }

  const pagePath = String(body?.pagePath || "/").trim().slice(0, 300);
  const pageTitle = String(body?.pageTitle || "SnapURL").trim().slice(0, 160);
  const pageContext = {
    path: pagePath.startsWith("/") && !pagePath.startsWith("//") ? pagePath : "/",
    title: pageTitle.replace(/[<>]/g, ""),
  };

  const faq = findFaq(message);
  if (faq) {
    return Response.json({
      answer: faq.answer,
      sources: [{ title: "SnapURL homepage", url: "/" }],
      mode: "faq",
    }, { headers: noStore });
  }

  let index = await readKnowledgeIndex();
  const syncedAt = index?.syncedAt ? Date.parse(index.syncedAt) : 0;
  const stale = !Number.isFinite(syncedAt) || !syncedAt || Date.now() - syncedAt > 6 * 60 * 60 * 1000;
  if (stale) {
    try {
      index = await syncKnowledgeBase();
    } catch (error) {
      console.error("Automatic AI Guide indexing failed", error);
    }
  }

  const chunks = retrieveChunks(index, message, 5);
  if (!chunks.length) {
    await trackUnanswered(message);
    return Response.json({
      answer: "I could not find a reliable answer in the indexed SnapURL information yet. Try asking about short links, secure file sharing, SnapTalk, Image2Link, QR codes, PDF tools, or image tools.",
      sources: [],
      mode: "unanswered",
    }, { headers: noStore });
  }

  const aiAnswer = await callOpenAi(message, chunks, pageContext);
  if (!aiAnswer) {
    const strongest = chunks[0];
    const excerpt = strongest.text.replace(/\s+/g, " ").slice(0, 650);
    await trackUnanswered(message);
    return Response.json({
      answer: "I found related information in the SnapURL repository, but the AI response service is not configured yet. Here is the closest reference:\n\n" +
        excerpt + (excerpt.length >= 650 ? "…" : ""),
      sources: [{
        title: strongest.file,
        url: strongest.file.startsWith("public/legacy/tools/")
          ? "/" + strongest.file.replace("public/legacy/", "").replace(/\.html$/, "")
          : strongest.file === "README.md"
            ? "https://github.com/" + (index?.repository || "Yugandhar194/snapurl-java")
            : "https://github.com/" + (index?.repository || "Yugandhar194/snapurl-java") +
              "/blob/" + (index?.branch || "main") + "/" + strongest.file,
      }],
      mode: "retrieval",
    }, { headers: noStore });
  }

  return Response.json({
    answer: aiAnswer,
    sources: chunks.map((chunk) => ({
      title: chunk.file,
      url: chunk.file === "README.md"
        ? "https://github.com/" + (index?.repository || "Yugandhar194/snapurl-java")
        : "https://github.com/" + (index?.repository || "Yugandhar194/snapurl-java") +
          "/blob/" + (index?.branch || "main") + "/" + chunk.file,
    })),
    mode: "rag",
  }, { headers: noStore });
}