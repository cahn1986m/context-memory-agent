"use client";

import React, { useState } from "react";
import { errText, t } from "@/lib/i18n";
import { speakNice } from "@/lib/speech";
import { VoiceButton } from "@/components/VoiceButton";
import type { AskResponse, Lang, TranscribeOk } from "./types";

interface AskTabProps {
  lang: Lang;
  onUnauthorized: () => void;
  onOpenPerson: (id: string) => void;
}

export function AskTab({ lang, onUnauthorized, onOpenPerson }: AskTabProps) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AskResponse | null>(null);

  async function askQuestion(q: string) {
    const trimmed = q.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/patient/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, lang }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setError(errText(lang, json?.error, "errGeneric"));
        return;
      }
      setResult(json as AskResponse);
    } catch {
      setError(t(lang, "errNetwork"));
    } finally {
      setBusy(false);
    }
  }

  async function handleVoice(blob: Blob, mime: string) {
    setBusy(true);
    setError(null);
    const resolvedMime = mime || blob.type || "audio/webm";
    const ext = resolvedMime.includes("mp4") ? "mp4" : "webm";
    const file = new File([blob], `ask.${ext}`, { type: resolvedMime });
    try {
      const fd = new FormData();
      fd.append("audio", file);
      fd.append("lang", lang);
      const tRes = await fetch("/api/transcribe", { method: "POST", body: fd });
      if (tRes.status === 401) {
        onUnauthorized();
        return;
      }
      const tJson = await tRes.json();
      if (!tRes.ok) {
        setError(errText(lang, tJson?.error, "errTranscribe"));
        setBusy(false);
        return;
      }
      const ok = tJson as TranscribeOk;
      setQuestion(ok.text);
      await askQuestion(ok.text);
    } catch {
      setError(t(lang, "errTranscribe"));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <h2 className="text-sm font-semibold text-navy">
          {t(lang, "askTitle")}
        </h2>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion(question);
          }}
          className="flex items-center gap-2"
        >
          <VoiceButton lang={lang} busy={busy} onAudio={handleVoice} />
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t(lang, "askPlaceholder")}
            className="input flex-1"
            maxLength={500}
          />
          <button
            type="submit"
            disabled={busy || !question.trim()}
            className="btn-primary shrink-0 px-3.5"
          >
            {t(lang, "askSend")}
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {(["askChipWeek", "askChipPromises", "askChipTasks"] as const).map(
            (key) => {
              const label = t(lang, key);
              return (
                <button
                  key={key}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setQuestion(label);
                    askQuestion(label);
                  }}
                  className="rounded-full border border-stone-300 bg-white/70 px-3 py-1 text-xs text-navy hover:bg-stone-100"
                >
                  {label}
                </button>
              );
            }
          )}
        </div>

        {error ? (
          <p role="alert" className="text-xs text-amber">
            {error}
          </p>
        ) : null}
      </section>

      {result ? (
        <section className="card space-y-3">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm leading-relaxed text-navy">{result.answer}</p>
            <button
              type="button"
              onClick={() => speakNice(result.answer, lang)}
              className="shrink-0 text-xs font-medium text-turquoise hover:underline"
            >
              {t(lang, "listen")}
            </button>
          </div>

          {result.items.length > 0 ? (
            <div className="space-y-2 border-t border-stone-200/80 pt-2.5">
              <p className="text-xs font-medium text-stone-500">
                {t(lang, "askSourcesTitle")}
              </p>
              <div className="space-y-1.5">
                {result.items.map((item) => {
                  if (item.type === "life") {
                    return (
                      <button
                        key={`life-${item.id}`}
                        type="button"
                        onClick={() => onOpenPerson(item.id)}
                        className="block w-full rounded-xl bg-ivory/80 px-3 py-2 text-start text-xs hover:bg-stone-100"
                      >
                        <span className="font-semibold text-violet">
                          {t(lang, "askSourceLife")}: {item.label}
                        </span>
                        <span className="block text-stone-600">{item.text}</span>
                      </button>
                    );
                  }
                  return (
                    <div
                      key={`${item.type}-${item.id}`}
                      className="rounded-xl bg-ivory/80 px-3 py-2 text-xs"
                    >
                      <span
                        className={
                          item.type === "transaction"
                            ? "font-semibold text-amber"
                            : "font-semibold text-turquoise"
                        }
                      >
                        {item.type === "transaction"
                          ? t(lang, "askSourceMoney")
                          : t(lang, "askSourceEntry")}
                      </span>
                      <span className="ms-2 text-stone-700">{item.text}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
      ) : (
        <p className="text-center text-xs text-stone-400">
          {t(lang, "askEmpty")}
        </p>
      )}
    </div>
  );
}
