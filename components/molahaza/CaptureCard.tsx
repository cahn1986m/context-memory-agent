"use client";

import React, { useRef, useState } from "react";
import { errText, t, type Key } from "@/lib/i18n";
import { VoiceButton } from "@/components/VoiceButton";
import { AmbientFace, type CompanionMood } from "./AmbientFace";
import type { CaptureResponse, Lang, TranscribeOk } from "./types";

interface CaptureCardProps {
  lang: Lang;
  planTomorrow: boolean;
  onCaptured: (res: CaptureResponse) => void;
  onUnauthorized: () => void;
}

export function CaptureCard({
  lang,
  planTomorrow,
  onCaptured,
  onUnauthorized,
}: CaptureCardProps) {
  const [text, setText] = useState("");
  const [mood, setMood] = useState<CompanionMood>("idle");
  const [error, setError] = useState<string | null>(null);
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showDoneBriefly() {
    setMood("done");
    if (doneTimerRef.current) clearTimeout(doneTimerRef.current);
    doneTimerRef.current = setTimeout(() => {
      setMood("idle");
    }, 1800);
  }

  async function submitCapture(payload: {
    text: string;
    source: "voice" | "text";
    raw?: string;
    voiceId?: string | null;
    voice?: "ok" | "fewWords";
    audio?: File;
  }) {
    setMood("saving");
    setError(null);
    try {
      let res: Response;
      if (payload.source === "voice") {
        const fd = new FormData();
        fd.append("text", payload.text);
        fd.append("source", "voice");
        fd.append("lang", lang);
        if (payload.raw) fd.append("raw", payload.raw);
        if (payload.voiceId) fd.append("voiceId", payload.voiceId);
        if (payload.voice) fd.append("voice", payload.voice);
        if (planTomorrow) fd.append("plan", "tomorrow");
        if (payload.audio) fd.append("audio", payload.audio);
        res = await fetch("/api/patient/capture", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/patient/capture", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: payload.text,
            source: "text",
            lang,
            ...(planTomorrow ? { plan: "tomorrow" } : {}),
          }),
        });
      }

      if (res.status === 401) {
        onUnauthorized();
        return;
      }

      const json = await res.json();
      if (!res.ok) {
        setMood("error");
        setError(errText(lang, json?.error, "errGeneric"));
        return;
      }

      if (payload.source === "text") {
        setText("");
      }
      onCaptured(json as CaptureResponse);
      showDoneBriefly();
    } catch {
      setMood("error");
      setError(t(lang, "errNetwork"));
    }
  }

  async function handleVoiceAudio(blob: Blob, mime: string) {
    setMood("transcribing");
    setError(null);
    const resolvedMime = mime || blob.type || "audio/webm";
    const ext = resolvedMime.includes("mp4") ? "mp4" : "webm";
    const file = new File([blob], `note.${ext}`, { type: resolvedMime });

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
        setMood("error");
        setError(errText(lang, tJson?.error, "errTranscribe"));
        return;
      }

      const ok = tJson as TranscribeOk;
      await submitCapture({
        text: ok.text,
        source: "voice",
        raw: ok.text,
        voiceId: ok.voiceId,
        voice: ok.voice,
        audio: file,
      });
    } catch {
      setMood("error");
      setError(t(lang, "errTranscribe"));
    }
  }

  async function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (trimmed.length < 2) return;
    await submitCapture({ text: trimmed, source: "text" });
  }

  const isBusy = mood === "saving" || mood === "transcribing";

  const captionKey: Key =
    mood === "listening"
      ? "faceListeningHint"
      : mood === "transcribing"
        ? "companionTranscribing"
        : mood === "saving"
          ? "companionSaving"
          : mood === "done"
            ? "companionDone"
            : mood === "error"
              ? "companionError"
              : "tapToRecord";

  return (
    <section className="card space-y-3">
      {planTomorrow ? (
        <p className="text-center text-sm font-semibold text-violet">
          {t(lang, "capturePlanTomorrowTitle")}
        </p>
      ) : null}

      <div className="flex flex-col items-center pt-1">
        <VoiceButton
          lang={lang}
          busy={isBusy}
          onStart={() => {
            setError(null);
            setMood("listening");
          }}
          onFail={() => setMood("error")}
          onAudio={handleVoiceAudio}
          face={() => <AmbientFace mood={mood} />}
        />
        <p
          aria-live="polite"
          className={`mt-1 text-center text-sm font-medium ${
            mood === "error" ? "text-amber" : "text-navy/75"
          }`}
        >
          {t(lang, captionKey)}
        </p>
      </div>

      <form onSubmit={handleTextSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            planTomorrow
              ? t(lang, "capturePlaceholderTomorrow")
              : t(lang, "capturePlaceholderToday")
          }
          className="input flex-1 py-2 text-sm"
          maxLength={2000}
        />

        <button
          type="submit"
          disabled={text.trim().length < 2 || isBusy}
          className="btn-primary shrink-0 px-3 py-2 text-sm"
        >
          {t(lang, "save")}
        </button>
      </form>

      {error ? (
        <p role="alert" className="text-center text-xs text-amber">
          {error}
        </p>
      ) : null}
    </section>
  );
}
