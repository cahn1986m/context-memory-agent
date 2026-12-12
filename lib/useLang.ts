"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { parseLang, type Lang } from "./i18n";

/**
 * اللغة من عنوان الصفحة (?lang=ar). الافتراضي الإنجليزية.
 * يضبط اتجاه الصفحة (dir) تلقائياً، ويعيد دالة للتبديل تُحدّث العنوان.
 * ملاحظة: الصفحات التي تستخدم هذا الـ hook يجب أن تُلفّ بـ <Suspense>.
 */
export function useLang(): [Lang, (l: Lang) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const lang = parseLang(params.get("lang"));

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const setLang = (l: Lang) => router.replace(`${pathname}?lang=${l}`, { scroll: false });
  return [lang, setLang];
}
