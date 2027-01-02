import { NextRequest, NextResponse } from "next/server";
import { cycleFromRequest } from "@/lib/session";
import { loadLife } from "@/lib/lifeStore";

// ناسي وأماكني: ملفات المستخدم نفسه فقط. ما بتنبعت لحدا، والمختص ما بيشوفها
export async function GET(req: NextRequest) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const items = await loadLife(cycle.id, 300);
  return NextResponse.json({
    items: items.map((it) => ({
      id: it.id,
      kind: it.kind,
      name: it.name,
      role: it.role,
      sentiment: it.sentiment,
      wish: it.wish,
      lastAt: it.lastAt.toISOString(),
      mentions: it.mentions.map((m) => ({
        what: m.what,
        saidBy: m.saidBy,
        sentiment: m.sentiment,
        createdAt: m.createdAt.toISOString(),
        // الملاحظة الأصلية يلي انذكر فيها (إن وُجدت)
        entryId: m.entryId ?? null,
      })),
    })),
  });
}
