import { findFaq, retrieveChunks, callOpenAi, generateImage, syncKnowledgeBase, trackUnanswered, noStore } from "../knowledge";
import { readKnowledgeIndex } from "../storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const imageIntent = /\b(generate|create|draw|make|produce)\b.*\b(image|picture|photo|illustration|logo|poster|art)\b|\b(image|picture|photo|illustration|logo|poster|art)\b.*\b(of|showing|for)\b/i;

function cleanGreetingAnswer(message) {
  const normalized = String(message).toLowerCase().trim();
  if (/^(hi|hey|hello|good (morning|afternoon|evening))[!. ]*$/.test(normalized)) {
    return "Hello! What would you like to do? I can help with writing, analysis, code, data, explanations, or image generation.";
  }
  return null;
}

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

  if (imageIntent.test(message)) {
    const image = await generateImage(message);
    if (!image) {
      await trackUnanswered(message);
      return Response.json({
        answer: "Image generation is not available right now. Check that the AI provider is configured, or try again later.",
        sources: [],
        mode: "image-error",
      }, { headers: noStore });
    }
    return Response.json({
      answer: "Here is the generated image.",
      image,
      sources: [],
      mode: "image",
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
    const generalAnswer = await callOpenAi(message, [], pageContext);
    if (generalAnswer) {
      return Response.json({
        answer: generalAnswer,
        sources: [],
        mode: "assistant",
      }, { headers: noStore });
    }
    const greeting = cleanGreetingAnswer(message);
    if (greeting) {
      return Response.json({ answer: greeting, sources: [], mode: "greeting" }, { headers: noStore });
    }
    await trackUnanswered(message);
    return Response.json({
      answer: "The AI service is not configured yet. Add OPENAI_API_KEY to enable responses.",
      sources: [],
      mode: "unanswered",
    }, { headers: noStore });
  }

  const aiAnswer = await callOpenAi(message, chunks, pageContext);
  if (!aiAnswer) {
    await trackUnanswered(message);
    return Response.json({
      answer: "The AI response service is not configured yet. Add OPENAI_API_KEY to enable responses.",
      sources: [],
      mode: "retrieval",
    }, { headers: noStore });
  }

  return Response.json({
    answer: aiAnswer,
    sources: [{ title: "SnapURL Help", url: "/" }],
    mode: "rag",
  }, { headers: noStore });
}