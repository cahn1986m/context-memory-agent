"use client";

import { usePathname, useRouter } from "next/navigation";
import type { Lang } from "@/lib/i18n";

/** زر تبديل اللغة: يغيّر ?lang= في العنوان */
export function LangToggle({ lang }: { lang: Lang }) {
  const router = useRouter();
  const pathname = usePathname();
  const other: Lang = lang === "en" ? "ar" : "en";
  return (
    <button
      type="button"
      className="btn-ghost text-sm"
      onClick={() => router.replace(`${pathname}?lang=${other}`, { scroll: false })}
    >
      {other === "ar" ? "العربية" : "English"}
    </button>
  );
}
