"use client";

import React, { useMemo, useState } from "react";
import { t } from "@/lib/i18n";
import { speakNice } from "@/lib/speech";
import { MoneyList } from "./MoneyList";
import { TaskRow } from "./TaskRow";
import type { EntryPatch, Lang, MeEntry, MeTransaction } from "./types";

interface LogTabProps {
  lang: Lang;
  entries: MeEntry[];
  transactions: MeTransaction[];
  onPatchEntry: (id: string, patch: EntryPatch) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onPatchTx: (
    id: string,
    patch: { kind?: "expense" | "income"; amount?: number; category?: string; note?: string | null }
  ) => Promise<void>;
  onDeleteTx: (id: string) => Promise<void>;
}

export function LogTab({
  lang,
  entries,
  transactions,
  onPatchEntry,
  onDeleteEntry,
  onPatchTx,
  onDeleteTx,
}: LogTabProps) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const filteredEntries = useMemo(() => {
    if (!q) return entries;
    return entries.filter((e) => e.text.toLowerCase().includes(q));
  }, [entries, q]);

  const filteredTx = useMemo(() => {
    if (!q) return transactions;
    return transactions.filter(
      (tx) =>
        (tx.note ?? "").toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        String(tx.amount).includes(q)
    );
  }, [transactions, q]);

  return (
    <div className="space-y-4">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t(lang, "logSearchPlaceholder")}
        className="input"
      />

      {filteredEntries.length === 0 && filteredTx.length === 0 ? (
        <p className="card text-sm text-stone-500">{t(lang, "logEmpty")}</p>
      ) : null}

      {filteredTx.length > 0 ? (
        <MoneyList
          lang={lang}
          items={filteredTx}
          onPatch={onPatchTx}
          onDelete={onDeleteTx}
        />
      ) : null}

      {filteredEntries.length > 0 ? (
        <section className="card space-y-2">
          <h2 className="text-sm font-semibold text-navy">
            {t(lang, "logEntriesTitle")}
          </h2>
          <div className="divide-y divide-stone-200/70">
            {filteredEntries.map((entry) =>
              entry.kind === "task" ? (
                <TaskRow
                  key={entry.id}
                  lang={lang}
                  entry={entry}
                  onPatch={onPatchEntry}
                  onDelete={onDeleteEntry}
                />
              ) : (
                <div key={entry.id} className="space-y-1 py-2.5">
                  <p className="text-sm leading-snug text-navy">{entry.text}</p>
                  <div className="flex items-center gap-3 text-xs text-stone-400">
                    <button
                      type="button"
                      onClick={() => speakNice(entry.text, lang)}
                      className="hover:text-turquoise"
                    >
                      {t(lang, "listen")}
                    </button>
                    {entry.hasAudio ? (
                      <a
                        href={`/api/patient/audio/${entry.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:text-navy"
                      >
                        {t(lang, "logPlayAudio")}
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      className="hover:text-amber"
                    >
                      {t(lang, "delete")}
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
