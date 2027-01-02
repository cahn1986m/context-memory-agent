"use client";

import React from "react";
import { t } from "@/lib/i18n";
import { speakNice } from "@/lib/speech";
import { TaskRow } from "./TaskRow";
import type { EntryPatch, Lang, MeEntry } from "./types";

interface DayPlanCardProps {
  lang: Lang;
  tasks: MeEntry[];
  spentTodayAed: number;
  onPatch: (id: string, patch: EntryPatch) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function DayPlanCard({
  lang,
  tasks,
  spentTodayAed,
  onPatch,
  onDelete,
}: DayPlanCardProps) {
  function handleListen() {
    const lines = tasks.slice(0, 6).map((tk) => tk.text);
    const summary =
      lines.length > 0
        ? `${t(lang, "dayPlanTitle")}: ${lines.join(". ")}`
        : t(lang, "dayPlanEmpty");
    speakNice(summary, lang);
  }

  return (
    <section className="card space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-semibold text-navy">
            {t(lang, "dayPlanTitle")}
          </h2>
          {spentTodayAed > 0 ? (
            <span className="text-xs text-amber">
              {t(lang, "dayPlanSpentToday")}: {spentTodayAed} AED
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={handleListen}
          className="text-xs font-medium text-turquoise hover:underline"
        >
          {t(lang, "dayPlanListen")}
        </button>
      </div>

      {tasks.length === 0 ? (
        <p className="py-2 text-sm text-stone-500">{t(lang, "dayPlanEmpty")}</p>
      ) : (
        <div className="divide-y divide-stone-200/70">
          {tasks.map((task) => (
            <TaskRow
              key={task.id}
              lang={lang}
              entry={task}
              onPatch={onPatch}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </section>
  );
}
