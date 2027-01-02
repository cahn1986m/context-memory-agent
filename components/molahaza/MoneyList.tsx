"use client";

import React, { useState } from "react";
import { t, type Key } from "@/lib/i18n";
import type { Lang, MeTransaction } from "./types";

interface MoneyListProps {
  lang: Lang;
  items: MeTransaction[];
  onPatch: (
    id: string,
    patch: { kind?: "expense" | "income"; amount?: number; category?: string; note?: string | null }
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const CAT_KEYS: Record<string, Key> = {
  food: "catFood",
  transport: "catTransport",
  bills: "catBills",
  health: "catHealth",
  shopping: "catShopping",
  other: "catOther",
};

export function MoneyList({ lang, items, onPatch, onDelete }: MoneyListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [amountVal, setAmountVal] = useState("");
  const [catVal, setCatVal] = useState("other");
  const [noteVal, setNoteVal] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  function startEdit(tx: MeTransaction) {
    setEditingId(tx.id);
    setAmountVal(String(tx.amount));
    setCatVal(tx.category || "other");
    setNoteVal(tx.note ?? "");
  }

  async function saveEdit(tx: MeTransaction) {
    const parsed = Number(amountVal);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setBusyId(tx.id);
    try {
      await onPatch(tx.id, {
        amount: parsed,
        category: catVal,
        note: noteVal.trim() || null,
      });
      setEditingId(null);
    } finally {
      setBusyId(null);
    }
  }

  if (items.length === 0) {
    return (
      <section className="card">
        <h2 className="text-sm font-semibold text-navy">
          {t(lang, "moneyTitle")}
        </h2>
        <p className="mt-2 text-sm text-stone-500">{t(lang, "moneyEmpty")}</p>
      </section>
    );
  }

  return (
    <section className="card space-y-2">
      <h2 className="text-sm font-semibold text-navy">
        {t(lang, "moneyTitle")}
      </h2>
      <div className="divide-y divide-stone-200/70">
        {items.map((tx) => {
          const isEditing = editingId === tx.id;
          const catKey = CAT_KEYS[tx.category] ?? "catOther";
          const isBusy = busyId === tx.id;
          return (
            <div key={tx.id} className="space-y-2 py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-navy">
                    <span
                      className={
                        tx.kind === "income" ? "text-sage-700" : "text-amber"
                      }
                    >
                      {tx.kind === "income" ? "+" : "-"}
                      {tx.amount} {tx.currency || "AED"}
                    </span>
                    <span className="ms-2 text-xs font-normal text-stone-500">
                      {t(lang, catKey)}
                    </span>
                  </p>
                  {tx.note ? (
                    <p className="mt-0.5 text-xs text-stone-600">{tx.note}</p>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => (isEditing ? setEditingId(null) : startEdit(tx))}
                    className="text-stone-400 hover:text-navy"
                  >
                    {t(lang, isEditing ? "cancel" : "edit")}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      setBusyId(tx.id);
                      try {
                        await onPatch(tx.id, {
                          kind: tx.kind === "expense" ? "income" : "expense",
                        });
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="text-stone-400 hover:text-navy"
                  >
                    {t(lang, "moneySwitchKind")}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      setBusyId(tx.id);
                      try {
                        await onDelete(tx.id);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="text-stone-400 hover:text-amber"
                  >
                    {t(lang, "delete")}
                  </button>
                </div>
              </div>

              {isEditing ? (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <input
                    type="number"
                    step="0.01"
                    value={amountVal}
                    onChange={(e) => setAmountVal(e.target.value)}
                    placeholder={t(lang, "moneyAmountLabel")}
                    className="input py-1.5 text-xs"
                  />
                  <select
                    value={catVal}
                    onChange={(e) => setCatVal(e.target.value)}
                    className="input py-1.5 text-xs"
                  >
                    {Object.entries(CAT_KEYS).map(([val, k]) => (
                      <option key={val} value={val}>
                        {t(lang, k)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={noteVal}
                    onChange={(e) => setNoteVal(e.target.value)}
                    placeholder={t(lang, "moneyNoteLabel")}
                    className="input col-span-2 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => saveEdit(tx)}
                    className="btn-primary col-span-2 py-1.5 text-xs"
                  >
                    {t(lang, "save")}
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
