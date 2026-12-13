import { timingSafeEqual } from "node:crypto";
import { syncKnowledgeBase } from "../knowledge";
import { readKnowledgeIndex } from "../storage";
import { noStore } from "../knowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(request) {
  const secret = process.env.AI_GUIDE_SYNC_SECRET;
  if (!secret) return false;
  const supplied = request.headers.get("authorization") || "";
  const expected = "Bearer " + secret;
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(expected);
  return suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes);
}

export async function GET() {
  const index = await readKnowledgeIndex();
  return Response.json({
    indexed: Boolean(index),
    repository: index?.repository || process.env.GITHUB_REPOSITORY || "Yugandhar194/snapurl-java",
    branch: index?.branch || process.env.GITHUB_DEFAULT_BRANCH || "main",
    syncedAt: index?.syncedAt || null,
    fileCount: index?.fileCount || 0,
    chunkCount: index?.chunks?.length || 0,
  }, { headers: noStore });
}

export async function POST(request) {
  if (!isAuthorized(request)) {
    return Response.json({ error: "Manual knowledge sync is not authorized." }, {
      status: process.env.AI_GUIDE_SYNC_SECRET ? 401 : 503,
      headers: noStore,
    });
  }

  try {
    const index = await syncKnowledgeBase();
    return Response.json({
      ok: true,
      repository: index.repository,
      branch: index.branch,
      syncedAt: index.syncedAt,
      fileCount: index.fileCount,
      chunkCount: index.chunks.length,
    }, { headers: noStore });
  } catch (error) {
    console.error("AI Guide repository sync failed", error);
    return Response.json({ error: "Could not index the GitHub repository." }, { status: 503, headers: noStore });
  }
}