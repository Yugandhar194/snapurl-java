import { timingSafeEqual } from "node:crypto";
import { readUnansweredQuestions } from "../storage";
import { noStore } from "../knowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(request) {
  const secret = process.env.AI_GUIDE_ADMIN_SECRET;
  if (!secret) return false;
  const supplied = request.headers.get("authorization") || "";
  const expected = "Bearer " + secret;
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(expected);
  return suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes);
}

export async function GET(request) {
  if (!isAuthorized(request)) {
    return Response.json({ error: "AI Guide analytics are not authorized." }, {
      status: process.env.AI_GUIDE_ADMIN_SECRET ? 401 : 503,
      headers: noStore,
    });
  }

  const items = await readUnansweredQuestions();
  return Response.json({
    total: items.reduce((sum, item) => sum + Number(item.count || 0), 0),
    questions: items.slice(0, 50),
  }, { headers: noStore });
}