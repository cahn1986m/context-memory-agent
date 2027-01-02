"use client";

import React, { useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import type { Lang } from "./types";

interface VoiceCapNoteProps {
  lang: Lang;
}

export function VoiceCapNote({ lang }: VoiceCapNoteProps) {
  const [capped, setCapped] = useState(false);

  useEffect(() => {
    function handleCapped() {
      setCapped(true);
    }
    window.addEventListener("voice-capped", handleCapped);
    return () => window.removeEventListener("voice-capped", handleCapped);
  }, []);

  if (!capped) return null;

  return (
    <p
      role="status"
      className="rounded-xl border border-amber/30 bg-amber/10 px-3 py-2 text-xs text-navy"
    >
      {t(lang, "voiceCapped")}
    </p>
  );
}
