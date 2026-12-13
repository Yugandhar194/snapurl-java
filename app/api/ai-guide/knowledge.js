import { readKnowledgeIndex, writeKnowledgeIndex, readUnansweredQuestions, writeUnansweredQuestions } from "./storage";

export const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export const faqs = [
  {
    patterns: ["what can snapurl", "snapurl features", "website do", "what is snapurl", "how use snapurl"],
    answer: "SnapURL combines short links, encrypted file sharing, public image links, SnapTalk rooms, QR creation, document conversion, image editing, calculators, text comparison, and media tools. The homepage carousel is the quickest way to discover them.",
  },
  {
    patterns: ["secure", "file share", "encrypt", "passcode", "send file"],
    answer: "Open Secure File Share, choose a file, set a passcode, and select an expiry. SnapURL encrypts the file in your browser with AES-GCM; the passcode is not stored. Share the resulting link and passcode through separate channels.",
  },
  {
    patterns: ["snaptalk", "live room", "chat room", "real time"],
    answer: "Open SnapTalk, create or join a room, and share the invite URL. Optional passcodes protect room access. Messages are live and are not kept as a permanent chat history.",
  },
  {
    patterns: ["image link", "image2link", "image host", "share image"],
    answer: "Use Image2Link/Image Host to upload and share an image as a public link. It also provides crop, annotation, batch ZIP sharing, viewing, deletion, and reporting options.",
  },
  {
    patterns: ["qr", "qr code", "barcode"],
    answer: "Open QR Generator and choose the content type: URL, contact, map, SMS, Gmail, app, social handle, or supported text. Configure the design if needed, then download or copy the QR code.",
  },
  {
    patterns: ["short link", "short url", "alias", "click", "analytics"],
    answer: "Enter a destination URL on the homepage. You can choose a custom alias and expiry, then copy or share the short link. Basic link management and browser-stored click counts are shown below the form.",
  },
];

function normalize(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9\u0080-\uffff]+/g, " ").trim();
}

export function findFaq(message) {
  const query = normalize(message);
  let best = null;
  for (const faq of faqs) {
    const score = faq.patterns.reduce((total, pattern) => {
      const normalizedPattern = normalize(pattern);
      return total + (query.includes(normalizedPattern) ? normalizedPattern.length : 0);
    }, 0);
    if (!best || score > best.score) best = { ...faq, score };
  }
  return best && best.score >= 4 ? best : null;
}

function chunkText(text, file) {
  const clean = String(text || "").replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").trim();
  const chunks = [];
  for (let start = 0; start < clean.length; start += 1100) {
    const chunk = clean.slice(start, start + 1800).trim();
    if (chunk.length >= 40) chunks.push({ text: chunk, file, title: file });
  }
  return chunks;
}

function htmlToText(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function stripCodeNoise(text) {
  return String(text).replace(/[`{}[\]()<>]/g, " ").replace(/\s+/g, " ").trim();
}

export async function syncKnowledgeBase() {
  const repo = process.env.GITHUB_REPOSITORY || "Yugandhar194/snapurl-java";
  const branch = process.env.GITHUB_DEFAULT_BRANCH || "main";
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "SnapURL-AI-Guide" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  const treeResponse = await fetch(`https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, {
    headers,
    cache: "no-store",
  });
  if (!treeResponse.ok) throw new Error(`GitHub repository index failed (${treeResponse.status}).`);
  const tree = await treeResponse.json();
  const allowed = (file) =>
    (file.startsWith("app/") || file.startsWith("public/") || file === "README.md" || file === "package.json")
    && /\.(md|html|jsx|js|json)$/i.test(file)
    && !file.includes("/node_modules/")
    && !file.startsWith(".next/");

  const files = (tree.tree || []).filter((item) => item.type === "blob" && allowed(item.path)).slice(0, 120);
  const chunks = [];
  for (const file of files) {
    const rawResponse = await fetch(`https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/${file.path}`, {
      headers,
      cache: "no-store",
    });
    if (!rawResponse.ok) continue;
    let text = await rawResponse.text();
    if (file.path.endsWith(".html")) text = htmlToText(text);
    else if (!file.path.endsWith(".md") && file.path.endsWith(".js")) text = stripCodeNoise(text);
    chunks.push(...chunkText(text, file.path));
  }

  const index = {
    repository: repo,
    branch,
    syncedAt: new Date().toISOString(),
    commit: tree.sha || null,
    fileCount: files.length,
    chunks: chunks.slice(0, 5000),
  };
  await writeKnowledgeIndex(index);
  return index;
}

function tokenize(value) {
  return normalize(value).split(" ").filter((word) => word.length >= 3);
}

export function retrieveChunks(index, message, limit = 4) {
  if (!index?.chunks?.length) return [];
  const queryTerms = [...new Set(tokenize(message))];
  const scored = index.chunks.map((chunk) => {
    const terms = tokenize(chunk.text);
    const frequencies = new Map();
    terms.forEach((term) => frequencies.set(term, (frequencies.get(term) || 0) + 1));
    let score = 0;
    for (const term of queryTerms) {
      if (terms.includes(term)) score += 1 + Math.min(2, (frequencies.get(term) || 1) / 8);
    }
    const titleBonus = tokenize(chunk.title || "").filter((term) => queryTerms.includes(term)).length * 2;
    return { ...chunk, score: score + titleBonus };
  });
  return scored.filter((item) => item.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}

export async function callOpenAi(message, chunks) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const context = chunks.map((chunk, index) => `[Source ${index + 1}: ${chunk.file}]\n${chunk.text.slice(0, 2400)}`).join("\n\n");
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: "You are the SnapURL website guide. Answer only from the provided repository context. Be concise, practical, and honest. If the context is insufficient, say that you could not find a reliable answer. Provide step-by-step guidance when useful." },
        { role: "user", content: `Repository context:\n${context}\n\nQuestion: ${message}` },
      ],
    }),
  });
  if (!response.ok) return null;
  const payload = await response.json();
  return payload.choices?.[0]?.message?.content?.trim() || null;
}

export async function trackUnanswered(question) {
  const normalized = normalize(question).slice(0, 500);
  if (!normalized) return;
  const items = await readUnansweredQuestions();
  const key = normalized;
  const existing = items.find((item) => item.question === key);
  if (existing) {
    existing.count += 1;
    existing.lastAskedAt = new Date().toISOString();
  } else {
    items.push({ question: key, count: 1, firstAskedAt: new Date().toISOString(), lastAskedAt: new Date().toISOString() });
  }
  await writeUnansweredQuestions(items.sort((a, b) => b.count - a.count).slice(0, 200));
}
