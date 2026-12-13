import { syncKnowledgeBase } from "../knowledge";
import { readKnowledgeIndex } from "../storage";
import { noStore } from "../knowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

export async function POST() {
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
    return Response.json({ error: error.message || "Could not index the GitHub repository." }, { status: 503, headers: noStore });
  }
}
