import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { accessFrom, type DoctorAccess } from "./doctorAuth";

/** صلاحية الطبيب من طلب API */
export function accessFromRequest(req: NextRequest): DoctorAccess {
  return accessFrom((n) => req.cookies.get(n)?.value);
}

/** صلاحية الطبيب داخل صفحة خادم */
export async function accessFromCookies(): Promise<DoctorAccess> {
  const jar = await cookies();
  return accessFrom((n) => jar.get(n)?.value);
}
