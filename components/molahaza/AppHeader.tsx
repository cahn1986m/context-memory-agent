"use client";

import React from "react";
import { daysLeftText, t } from "@/lib/i18n";
import type { Lang } from "./types";

interface AppHeaderProps {
  lang: Lang;
  daysLeft: number;
  onToggleLang: () => void;
  onSignOut: () => void;
}

export function AppHeader({
  lang,
  daysLeft,
  onToggleLang,
  onSignOut,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-stone-200/70 bg-ivory/90 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-md items-center justify-between px-5 py-3">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-lg font-bold tracking-tight text-navy">
            {t(lang, "appName")}
          </h1>
          {daysLeft >= 0 ? (
            <span className="text-xs font-medium text-stone-500">
              {daysLeftText(lang, daysLeft)}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onToggleLang}
            className="rounded-full border border-stone-300 bg-white/70 px-2.5 py-1 font-medium text-navy transition-colors hover:bg-stone-100"
          >
            {t(lang, "langToggleShort")}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="rounded-full px-2.5 py-1 text-stone-500 transition-colors hover:bg-stone-100 hover:text-navy"
          >
            {t(lang, "signOut")}
          </button>
        </div>
      </div>
    </header>
  );
}
