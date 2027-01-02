"use client";

import React from "react";

export type CompanionMood =
  | "idle"
  | "listening"
  | "transcribing"
  | "saving"
  | "done"
  | "error";

interface AmbientFaceProps {
  mood: CompanionMood;
}

/**
 * دوائر الوجه: هي نفسها زر الحكي.
 * ثابتة وهادية وهي ناطرة، وبتتحرّك بس وقت الاستماع أو الكتابة أو الحفظ.
 * الشكل بس، الزر الحقيقي والنص تحته بـ CaptureCard / VoiceButton.
 */
export function AmbientFace({ mood }: AmbientFaceProps) {
  const isListening = mood === "listening";
  const isBusy = mood === "transcribing" || mood === "saving";
  const isDone = mood === "done";
  const isError = mood === "error";

  return (
    <div
      className={`relative flex h-40 w-40 items-center justify-center transition-transform duration-300 ${
        isListening ? "scale-105" : isBusy ? "scale-95" : "scale-100"
      }`}
      aria-hidden="true"
    >
      <div
        className={`absolute inset-0 rounded-full border transition-colors duration-500 ${
          isError
            ? "border-amber/50 bg-amber/5"
            : isListening
              ? "border-turquoise/50 bg-turquoise/10"
              : isBusy
                ? "border-violet/40 bg-violet/5"
                : "border-navy/10 bg-white/60"
        }`}
      />
      <div
        className={`absolute inset-3 rounded-full blur-2xl transition-opacity duration-500 ${
          isListening
            ? "bg-turquoise/25 opacity-100 motion-safe:animate-pulse"
            : isDone
              ? "bg-turquoise/20 opacity-90"
              : isBusy
                ? "bg-violet/20 opacity-85 motion-safe:animate-pulse"
                : isError
                  ? "bg-amber/20 opacity-85"
                  : "bg-turquoise/10 opacity-60"
        }`}
      />

      <svg viewBox="0 0 120 120" className="relative h-full w-full overflow-visible">
        <g
          className={isBusy ? "motion-safe:animate-spin" : ""}
          style={{ transformOrigin: "60px 60px", animationDuration: "8s" }}
        >
          <circle cx="60" cy="14" r="2.5" className={isError ? "fill-amber/60" : "fill-turquoise/70"} />
          <circle cx="92" cy="28" r="2" className={isError ? "fill-amber/50" : "fill-violet/60"} />
          <circle cx="106" cy="60" r="2.5" className={isError ? "fill-amber/60" : "fill-violet/65"} />
          <circle cx="92" cy="92" r="2" className={isError ? "fill-amber/50" : "fill-turquoise/55"} />
          <circle cx="60" cy="106" r="2.5" className={isError ? "fill-amber/60" : "fill-violet/60"} />
          <circle cx="28" cy="92" r="2" className={isError ? "fill-amber/50" : "fill-turquoise/60"} />
          <circle cx="14" cy="60" r="2.5" className={isError ? "fill-amber/60" : "fill-turquoise/70"} />
          <circle cx="28" cy="28" r="2" className={isError ? "fill-amber/50" : "fill-violet/55"} />
        </g>

        <g>
          {isError ? (
            <>
              <circle cx="46" cy="60" r="3.5" className="fill-amber" />
              <circle cx="60" cy="60" r="3.5" className="fill-amber/80" />
              <circle cx="74" cy="60" r="3.5" className="fill-amber" />
            </>
          ) : isBusy ? (
            <>
              <circle cx="44" cy="60" r="3.5" className="fill-turquoise motion-safe:animate-bounce" style={{ animationDelay: "0ms" }} />
              <circle cx="60" cy="60" r="3.5" className="fill-violet motion-safe:animate-bounce" style={{ animationDelay: "120ms" }} />
              <circle cx="76" cy="60" r="3.5" className="fill-turquoise motion-safe:animate-bounce" style={{ animationDelay: "240ms" }} />
            </>
          ) : isListening ? (
            <>
              <circle cx="40" cy="60" r="3.5" className="fill-turquoise/75 motion-safe:animate-pulse" />
              <circle cx="60" cy="60" r="6" className="fill-turquoise motion-safe:animate-pulse" />
              <circle cx="80" cy="60" r="3.5" className="fill-violet/75 motion-safe:animate-pulse" />
            </>
          ) : isDone ? (
            <>
              <circle cx="48" cy="60" r="3" className="fill-turquoise" />
              <circle cx="60" cy="60" r="5" className="fill-turquoise" />
              <circle cx="72" cy="60" r="3" className="fill-turquoise" />
            </>
          ) : (
            <>
              <circle cx="48" cy="60" r="3" className="fill-turquoise/80" />
              <circle cx="60" cy="60" r="4.5" className="fill-turquoise" />
              <circle cx="72" cy="60" r="3" className="fill-violet/80" />
            </>
          )}
        </g>
      </svg>
    </div>
  );
}
