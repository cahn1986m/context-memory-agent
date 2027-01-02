"use client";

import React, { useState } from "react";
import { t } from "@/lib/i18n";
import type { EntryPatch, Lang, MeEntry } from "./types";

interface TaskRowProps {
  lang: Lang;
  entry: MeEntry;
  onPatch: (id: string, patch: EntryPatch) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

function toDubaiInputValue(iso: string | null): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const local = new Date(d.getTime() + 4 * 60 * 60 * 1000);
    return local.toISOString().slice(0, 16);
  } catch {
    return "";
  }
}

function fromDubaiInputValue(val: string): string | null {
  if (!val) return null;
  const iso = `${val}:00+04:00`;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

function formatDubaiShort(iso: string, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(lang === "ar" ? "ar-AE" : "en-AE", {
      timeZone: "Asia/Dubai",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function TaskRow({ lang, entry, onPatch, onDelete }: TaskRowProps) {
  const [editingTime, setEditingTime] = useState(false);
  const [timeVal, setTimeVal] = useState(toDubaiInputValue(entry.remindAt));
  const [busy, setBusy] = useState(false);

  const isOverdue = Boolean(
    !entry.done &&
      entry.remindAt &&
      Date.now() - Date.parse(entry.remindAt) > 24 * 60 * 60 * 1000
  );

  async function handleToggleDone() {
    setBusy(true);
    try {
      await onPatch(entry.id, { done: !entry.done });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTime(e: React.FormEvent) {
    e.preventDefault();
    const iso = fromDubaiInputValue(timeVal);
    setBusy(true);
    try {
      await onPatch(entry.id, { remindAt: iso });
      setEditingTime(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleClearTime() {
    setBusy(true);
    try {
      await onPatch(entry.id, { remindAt: null });
      setTimeVal("");
      setEditingTime(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      await onDelete(entry.id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 py-2.5">
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={handleToggleDone}
          disabled={busy}
          aria-label={
            entry.done ? t(lang, "taskUndoLabel") : t(lang, "taskDoneLabel")
          }
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs transition-colors ${
            entry.done
              ? "border-turquoise bg-turquoise text-white"
              : "border-stone-300 bg-white hover:border-turquoise"
          }`}
        >
          {entry.done ? "✓" : ""}
        </button>

        <div className="min-w-0 flex-1">
          <p
            className={`text-sm leading-snug ${
              entry.done ? "text-stone-400 line-through" : "text-navy"
            }`}
          >
            {entry.text}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            {entry.remindAt ? (
              <span
                className={
                  isOverdue ? "font-medium text-amber" : "text-turquoise"
                }
              >
                {formatDubaiShort(entry.remindAt, lang)}
                {isOverdue ? ` · ${t(lang, "taskOverdue")}` : ""}
              </span>
            ) : entry.timing ? (
              <span className="text-stone-500">{entry.timing}</span>
            ) : null}

            <button
              type="button"
              onClick={() => {
                setTimeVal(toDubaiInputValue(entry.remindAt));
                setEditingTime((v) => !v);
              }}
              className="text-stone-400 hover:text-navy"
            >
              {t(lang, "taskEditTime")}
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={busy}
              className="text-stone-400 hover:text-amber"
            >
              {t(lang, "delete")}
            </button>
          </div>
        </div>
      </div>

      {editingTime ? (
        <form
          onSubmit={handleSaveTime}
          className="flex flex-wrap items-center gap-2 ps-7"
        >
          <input
            type="datetime-local"
            value={timeVal}
            onChange={(e) => setTimeVal(e.target.value)}
            className="input w-auto flex-1 py-1.5 text-xs"
          />
          <button
            type="submit"
            disabled={busy || !timeVal}
            className="btn-primary px-3 py-1.5 text-xs"
          >
            {t(lang, "taskSaveTime")}
          </button>
          {entry.remindAt ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleClearTime}
              className="btn-ghost px-2.5 py-1.5 text-xs"
            >
              {t(lang, "taskClearTime")}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setEditingTime(false)}
            className="text-xs text-stone-400 hover:text-navy"
          >
            {t(lang, "cancel")}
          </button>
        </form>
      ) : null}
    </div>
  );
}
