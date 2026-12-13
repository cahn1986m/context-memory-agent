import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";

// تعديل بلمسة: النوع (مصروف/دخل) أو المبلغ أو البند
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const { id } = await params;

  const tx = await prisma.transaction.findFirst({ where: { id, cycleId: cycle.id } });
  if (!tx) return NextResponse.json({ error: "errNotFound" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const data: { kind?: string; amount?: number; category?: string; note?: string } = {};
  if (typeof body.note === "string" && body.note.trim()) data.note = body.note.trim().slice(0, 2000);
  if (body.kind === "expense" || body.kind === "income") data.kind = body.kind;
  if (body.amount !== undefined) {
    const n = Number(body.amount);
    if (!Number.isFinite(n) || n <= 0) return NextResponse.json({ error: "errBadAmount" }, { status: 400 });
    data.amount = n;
  }
  if (typeof body.category === "string" && body.category.trim()) data.category = body.category.trim().slice(0, 40);

  await prisma.transaction.update({ where: { id: tx.id }, data });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const { id } = await params;
  await prisma.transaction.deleteMany({ where: { id, cycleId: cycle.id } });
  return NextResponse.json({ ok: true });
}
