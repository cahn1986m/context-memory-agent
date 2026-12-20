import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";

// "انسَ": المستخدم بيمسح ملف شخص أو مكان مع كل تجاربه
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });
  const { id } = await params;
  await prisma.lifeItem.deleteMany({ where: { id, cycleId: cycle.id } });
  return NextResponse.json({ ok: true });
}
