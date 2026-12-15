import { DoctorGate } from "@/components/DoctorGate";
import { accessFromCookies } from "@/lib/doctorSession";
import { hasAnyAccess } from "@/lib/doctorAuth";

export const dynamic = "force-dynamic";

// كل صفحات الطبيب خلف القفل: كلمة السر (كل المرضى) أو عرض الديمو (ديمو هذا المتصفح فقط)
export default async function DoctorLayout({ children }: { children: React.ReactNode }) {
  const access = await accessFromCookies();
  if (!hasAnyAccess(access)) return <DoctorGate />;
  return <>{children}</>;
}
