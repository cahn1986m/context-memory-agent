import { NextResponse } from "next/server";
import { purgeExpiredClips } from "@/lib/audioPurge";

export const dynamic = "force-dynamic";

// يعمل مرة يومياً (vercel.json): يحذف التسجيلات التي فشل قياسها ومرّ عليها 24 ساعة.
// لا يعيد أي بيانات، ولا يحذف إلا ما انتهت مهلته، فلا ضرر إن استدعاه أي أحد.
export async function GET() {
  const deleted = await purgeExpiredClips();
  return NextResponse.json({ ok: true, deleted });
}
