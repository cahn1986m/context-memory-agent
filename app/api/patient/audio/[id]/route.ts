import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cycleFromRequest } from "@/lib/session";

// يبث التسجيل الصوتي المخزّن في قاعدة البيانات لصاحب الدورة فقط
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const cycle = await cycleFromRequest(req);
  if (!cycle) return NextResponse.json({ error: "errNotRegistered" }, { status: 401 });

  const { id } = await params;
  const clip = await prisma.audioClip.findFirst({
    where: { entryId: id, entry: { cycleId: cycle.id } },
  });
  if (!clip) return NextResponse.json({ error: "errNoRecording" }, { status: 404 });

  const bytes = Buffer.from(clip.data);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": clip.mime,
      "Content-Length": String(bytes.length),
      "Cache-Control": "private, no-store",
    },
  });
}
