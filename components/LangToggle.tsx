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
      className="rounded-full border border-sage-300 bg-white px-4 py-1.5 text-sm font-medium text-sage-700 shadow-sm transition hover:bg-sage-50"
      onClick={() => router.replace(`${pathname}?lang=${other}`, { scroll: false })}
    >
      ⇄ {other === "ar" ? "العربية" : "English"}
    </button>
  );
}
