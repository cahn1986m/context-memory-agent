"use client";

import Link from "next/link";
import React from "react";
import { t } from "@/lib/i18n";
import type { Lang } from "./types";

interface MonthlyLinkCardProps {
  lang: Lang;
  sharedAt: string | null;
}

export function MonthlyLinkCard({ lang, sharedAt }: MonthlyLinkCardProps) {
  return (
    <Link
      href={`/patient/report?lang=${lang}`}
      className="card flex items-center justify-between gap-3 transition-colors hover:bg-white"
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-navy">
          {t(lang, "monthlySummaryTitle")}
        </p>
        <p className="mt-0.5 text-xs text-stone-500">
          {sharedAt
            ? t(lang, "monthlySummarySent")
            : t(lang, "monthlySummarySub")}
        </p>
      </div>
      <span aria-hidden="true" className="text-lg text-stone-400">
        {lang === "ar" ? "←" : "→"}
      </span>
    </Link>
  );
}
