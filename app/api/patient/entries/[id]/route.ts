import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";

// تعديل بلمسة: تحويل بين مهمة وملاحظة، أو وضع علامة "منجزة"
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const { id } = await params;

  const body = await req.json().catch(() => ({}));
  const data: { kind?: string; done?: boolean; text?: string } = {};
  if (body.kind === "task" || body.kind === "note") data.kind = body.kind;
  if (typeof body.done === "boolean") data.done = body.done;
  if (typeof body.text === "string" && body.text.trim()) data.text = body.text.trim().slice(0, 2000);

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
