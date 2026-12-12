import { NextResponse } from "next/server";
import { resetDemo } from "@/lib/demo";

// يمسح بيانات الديمو ويولّد حالة تجريبية نظيفة بكود جديد
export async function POST() {
  const code = await resetDemo();
  return NextResponse.json({ ok: true, code });
}
