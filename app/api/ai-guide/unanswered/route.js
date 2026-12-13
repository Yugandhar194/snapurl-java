import { readUnansweredQuestions } from "../storage";
import { noStore } from "../knowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const items = await readUnansweredQuestions();
  return Response.json({
    total: items.reduce((sum, item) => sum + Number(item.count || 0), 0),
    questions: items.slice(0, 50),
  }, { headers: noStore });
}
