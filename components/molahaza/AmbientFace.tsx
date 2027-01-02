"use client";

import React from "react";
import { t, type Key, type Lang } from "@/lib/i18n";

export type CompanionMood =
  | "idle"
  | "listening"
  | "transcribing"
  | "saving"
  | "done"
  | "error";

interface AmbientFaceProps {
  mood: CompanionMood;
  lang: Lang;
  caption?: string;
}

const MOOD_I18N_KEY: Record<CompanionMood, Key> = {
  idle: "companionIdle",
  listening: "companionListening",
  transcribing: "companionTranscribing",
  saving: "companionSaving",
  done: "companionDone",
  error: "companionError",
};

export function AmbientFace({ mood, lang, caption }: AmbientFaceProps) {
  if (mood === "idle") {
    return null;
  }

  const isListening = mood === "listening";
  const isBusy = mood === "transcribing" || mood === "saving";
  const isDone = mood === "done";
  const isError = mood === "error";

  const resolvedCaption = caption ?? t(lang, MOOD_I18N_KEY[mood]);

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <div
        className={`relative flex h-24 w-24 items-center justify-center transition-transform duration-300 ${
          isListening ? "scale-105" : isBusy ? "scale-95" : "scale-100"
        }`}
        aria-hidden="true"
      >
        <div
          className={`absolute inset-2 rounded-full blur-2xl transition-opacity duration-500 ${
            isListening
              ? "bg-turquoise/25 opacity-100 motion-safe:animate-pulse"
              : isDone
                ? "bg-turquoise/20 opacity-90"
                : isBusy
                  ? "bg-violet/20 opacity-85 motion-safe:animate-pulse"
                  : isError
                    ? "bg-amber/20 opacity-85"
                    : "opacity-0"
          }`}
        />

        <svg
          viewBox="0 0 120 120"
          className="relative h-full w-full overflow-visible"
        >
          <g
            className={isBusy ? "motion-safe:animate-spin" : ""}
            style={{ transformOrigin: "60px 60px", animationDuration: "8s" }}
          >
            <circle cx="60" cy="14" r="2.5" className="fill-turquoise/70" />
            <circle cx="92" cy="28" r="2" className="fill-violet/60" />
            <circle cx="106" cy="60" r="2.5" className="fill-violet/65" />
            <circle cx="92" cy="92" r="2" className="fill-turquoise/55" />
            <circle cx="60" cy="106" r="2.5" className="fill-violet/60" />
            <circle cx="28" cy="92" r="2" className="fill-turquoise/60" />
            <circle cx="14" cy="60" r="2.5" className="fill-turquoise/70" />
            <circle cx="28" cy="28" r="2" className="fill-violet/55" />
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
                <circle
                  cx="44"
                  cy="60"
                  r="3.5"
                  className="fill-turquoise motion-safe:animate-bounce"
                  style={{ animationDelay: "0ms" }}
                />
                <circle
                  cx="60"
                  cy="60"
                  r="3.5"
                  className="fill-violet motion-safe:animate-bounce"
                  style={{ animationDelay: "120ms" }}
                />
                <circle
                  cx="76"
                  cy="60"
                  r="3.5"
                  className="fill-turquoise motion-safe:animate-bounce"
                  style={{ animationDelay: "240ms" }}
                />
              </>
            ) : isListening ? (
              <>
                <circle
                  cx="40"
                  cy="60"
                  r="3.5"
                  className="fill-turquoise/75 motion-safe:animate-pulse"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="5.5"
                  className="fill-turquoise motion-safe:animate-pulse"
                />
                <circle
                  cx="80"
                  cy="60"
                  r="3.5"
                  className="fill-violet/75 motion-safe:animate-pulse"
                />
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

      <p
        aria-live="polite"
        className="mt-1 text-center text-sm font-medium text-navy/75"
      >
        {resolvedCaption}
      </p>
    </div>
  );
}
