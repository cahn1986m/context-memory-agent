"use client";

import React from "react";
import { t, type Key } from "@/lib/i18n";
import type { Lang } from "./types";

export type AppTab = "today" | "log" | "people" | "ask";

interface TabBarProps {
  lang: Lang;
  active: AppTab;
  onChange: (tab: AppTab) => void;
}

const TAB_KEYS: { id: AppTab; key: Key }[] = [
  { id: "today", key: "tabToday" },
  { id: "log", key: "tabLog" },
  { id: "people", key: "tabPeople" },
  { id: "ask", key: "tabAsk" },
];

export function TabBar({ lang, active, onChange }: TabBarProps) {
  return (
    <nav
      aria-label={t(lang, "primaryNavLabel")}
      className="mx-auto w-full max-w-md px-5"
    >
      <div className="flex items-center justify-between border-b border-stone-200/80 text-sm">
        {TAB_KEYS.map((tab) => {
          const isCurrent = active === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              aria-current={isCurrent ? "page" : undefined}
              className={`-mb-px border-b-2 pb-2.5 pt-2 transition-colors ${
                isCurrent
                  ? "border-navy font-semibold text-navy"
                  : "border-transparent text-stone-500 hover:text-navy"
              }`}
            >
              {t(lang, tab.key)}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
