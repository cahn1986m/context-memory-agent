import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";

// تعديل بلمسة: تحويل بين مهمة وملاحظة، أو وضع علامة "منجزة"
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const { id } = await params;

  const body = await req.json().catch(() => ({}));
  const data: { kind?: string; done?: boolean; text?: string; remindAt?: Date | null; remindedAt?: null } = {};
  if (body.kind === "task" || body.kind === "note") data.kind = body.kind;
  if (typeof body.done === "boolean") data.done = body.done;
  if (typeof body.text === "string" && body.text.trim()) data.text = body.text.trim().slice(0, 2000);
  // وقت التذكير: تاريخ ISO بالمستقبل (لحد سنة)، أو null لإلغائه. لما يتغيّر، التذكير بيرجع ينبعت بوقته الجديد
  if ("remindAt" in body) {
    if (body.remindAt === null) {
      data.remindAt = null;
    } else {
      const at = typeof body.remindAt === "string" ? new Date(body.remindAt) : null;
      const now = Date.now();
      if (!at || Number.isNaN(at.getTime()) || at.getTime() <= now || at.getTime() > now + 366 * 24 * 3600_000) {
        return NextResponse.json({ error: "errRemindAt" }, { status: 400 });
      }
      data.remindAt = at;
    }
    const cur = await prisma.entry.findFirst({ where: { id, cycleId: cycle.id }, select: { remindAt: true } });
    if (!cur) return NextResponse.json({ error: "errNotFound" }, { status: 404 });
    const before = cur.remindAt ? cur.remindAt.getTime() : null;
    const after = data.remindAt ? data.remindAt.getTime() : null;
    if (before !== after) data.remindedAt = null;
  }

  const res = await prisma.entry.updateMany({ where: { id, cycleId: cycle.id }, data });
  if (!res.count) return NextResponse.json({ error: "errNotFound" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const { id } = await params;
  await prisma.entry.deleteMany({ where: { id, cycleId: cycle.id } });
  return NextResponse.json({ ok: true });
}
