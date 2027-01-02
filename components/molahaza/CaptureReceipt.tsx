"use client";

import React, { useState } from "react";
import { t } from "@/lib/i18n";
import { speakNice } from "@/lib/speech";
import type { CaptureResponse, Lang } from "./types";

interface CaptureReceiptProps {
  lang: Lang;
  data: CaptureResponse;
  onDismiss: () => void;
  onMarkDone: (id: string) => Promise<void>;
  onOpenPerson: (id: string) => void;
}

function formatDubaiTime(iso: string, lang: Lang): string {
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

export function CaptureReceipt({
  lang,
  data,
  onDismiss,
  onMarkDone,
  onOpenPerson,
}: CaptureReceiptProps) {
  const [showRaw, setShowRaw] = useState(false);
  const [closingId, setClosingId] = useState<string | null>(null);

  const firstReplyLine = data.reply.split("\n")[0] ?? "";
  const { items, done, recall, openLeft, lifeItems, rawTranscript, text } =
    data.result;
  const rawDiffers = Boolean(
    rawTranscript && rawTranscript.trim() !== text.trim()
  );

  async function handleCloseTask(id: string) {
    setClosingId(id);
    try {
      await onMarkDone(id);
    } finally {
      setClosingId(null);
    }
  }

  return (
    <section className="card space-y-2">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-navy">
          {firstReplyLine || t(lang, "receiptSavedFallback")}
        </p>
        <div className="flex shrink-0 items-center gap-3 text-xs">
          {firstReplyLine ? (
            <button
              type="button"
              onClick={() => speakNice(firstReplyLine, lang)}
              className="font-medium text-turquoise hover:underline"
            >
              {t(lang, "listen")}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onDismiss}
            className="text-stone-400 hover:text-navy"
          >
            {t(lang, "hide")}
          </button>
        </div>
      </div>

      <div className="divide-y divide-stone-200/80">
        {items.map((item) => {
          const isMoney = item.type === "transaction";
          const isTask = item.type === "entry" && item.kind === "task";
          return (
            <div
              key={item.id}
              className="flex items-baseline justify-between gap-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-navy">
                  {isMoney
                    ? `${item.amount ?? ""} ${item.currency || "AED"}`
                    : isTask
                      ? t(lang, "receiptTask")
                      : t(lang, "receiptNote")}
                  {item.remindAt ? (
                    <span className="font-normal text-turquoise">
                      {" · "}
                      {formatDubaiTime(item.remindAt, lang)}
                    </span>
                  ) : item.timing ? (
                    <span className="font-normal text-turquoise">
                      {" · "}
                      {item.timing}
                    </span>
                  ) : null}
                </p>
                {item.text ? (
                  <p className="mt-0.5 text-sm leading-snug text-stone-600">
                    {item.text}
                  </p>
                ) : null}
              </div>
              <span
                aria-hidden="true"
                className={`h-2 w-2 shrink-0 rounded-full ${
                  isMoney
                    ? "bg-amber"
                    : isTask
                      ? "bg-turquoise"
                      : "bg-stone-300"
                }`}
              />
            </div>
          );
        })}

        {done.length > 0 ? (
          <div className="py-2.5 text-sm text-sage-700">
            {t(lang, "receiptClosed")}
            {done.join(lang === "ar" ? "، " : ", ")}
          </div>
        ) : null}

        {lifeItems.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
            {lifeItems.map((person) => (
              <button
                key={person.id}
                type="button"
                onClick={() => onOpenPerson(person.id)}
                className="inline-flex items-center gap-1.5 text-sm text-violet hover:underline"
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-violet"
                />
                <span>{person.name}</span>
                {person.saidBy ? (
                  <span className="text-xs text-stone-500">
                    ({t(lang, "receiptVia")}
                    {person.saidBy})
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        ) : null}

        {recall.length > 0 ? (
          <div className="space-y-1 py-2.5">
            {recall.map((line, i) => (
              <p key={i} className="text-xs leading-relaxed text-violet/90">
                {line}
              </p>
            ))}
          </div>
        ) : null}

        {openLeft && openLeft.length > 0 ? (
          <div className="space-y-2 py-3">
            <p className="text-xs text-stone-600">
              {t(lang, "receiptWhichTask")}
            </p>
            <div className="flex flex-wrap gap-2">
              {openLeft.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  disabled={closingId === task.id}
                  onClick={() => handleCloseTask(task.id)}
                  className="rounded-full border border-stone-300 px-3 py-1.5 text-xs text-navy hover:bg-stone-100 disabled:opacity-50"
                >
                  {task.text}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {rawDiffers && rawTranscript ? (
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowRaw((v) => !v)}
            className="text-xs text-stone-400 hover:text-navy"
          >
            {t(lang, "receiptWhatIHeard")} {showRaw ? "▴" : "▾"}
          </button>
          {showRaw ? (
            <p className="mt-1 text-xs leading-relaxed text-stone-500">
              {rawTranscript}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
