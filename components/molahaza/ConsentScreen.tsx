"use client";

import React, { useState } from "react";
import { t } from "@/lib/i18n";
import type { Lang } from "./types";

interface ConsentScreenProps {
  lang: Lang;
  onAccept: () => Promise<void>;
  onToggleLang: () => void;
}

export function ConsentScreen({
  lang,
  onAccept,
  onToggleLang,
}: ConsentScreenProps) {
  const [busy, setBusy] = useState(false);

  async function handleAccept() {
    setBusy(true);
    try {
      await onAccept();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="min-h-screen bg-ivory px-5 py-10 text-navy"
    >
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">{t(lang, "appName")}</h1>
          <button
            type="button"
            onClick={onToggleLang}
            className="rounded-full border border-stone-300 bg-white/70 px-3 py-1 text-xs font-medium text-navy hover:bg-stone-100"
          >
            {t(lang, "langToggleShort")}
          </button>
        </div>

        <div className="space-y-4 border-t border-stone-200 pt-5">
          <h2 className="text-lg font-semibold">{t(lang, "consentTitle")}</h2>
          <p className="text-sm leading-relaxed text-stone-600">
            {t(lang, "consentBody")}
          </p>
        </div>

        <button
          type="button"
          onClick={handleAccept}
          disabled={busy}
          className="btn-primary w-full"
        >
          {busy ? t(lang, "consentMoment") : t(lang, "consentAccept")}
        </button>
      </div>
    </main>
  );
}
