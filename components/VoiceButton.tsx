"use client";

import React, { useEffect, useRef, useState } from "react";
import { t, type Lang } from "@/lib/i18n";

type Props = {
  lang: Lang;
  /** التسجيل الصوتي الفعلي عند الإيقاف، يُرسل إلى /api/transcribe (ElevenLabs) */
  onAudio?: (blob: Blob, mime: string) => void;
  /** يُستدعى عند بدء التسجيل */
  onStart?: () => void;
  /** زر دائري كبير في وسط الشاشة (شاشة المستخدم على الهاتف) */
  big?: boolean;
  /** أثناء التفريغ: الزر الكبير يعرض أنه يعمل ولا يُضغط */
  busy?: boolean;
  /** يُستدعى إذا فشل فتح الميكروفون */
  onFail?: () => void;
  /** شكل مخصّص للزر الكبير (مثلاً دوائر الوجه). يأخذ حالة الاستماع */
  face?: (listening: boolean) => React.ReactNode;
};

function canRecordAudio(): boolean {
  return typeof window !== "undefined" && "MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia;
}

/**
 * زر التسجيل: يلتقط الصوت الفعلي فقط (MediaRecorder).
 * التفريغ يتم حصرياً عبر ElevenLabs من جهة الخادم، ولا يُستخدم أي تعرف صوتي في المتصفح.
 */
export function VoiceButton({ lang, onAudio, onStart, big, busy, onFail, face }: Props) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    setSupported(canRecordAudio());
    return () => {
      if (mediaRef.current && mediaRef.current.state !== "inactive") mediaRef.current.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function start() {
    setError(null);
    chunksRef.current = [];
    onStart?.();

    if (!canRecordAudio() || !onAudio) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const mime = (rec.mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(chunksRef.current, { type: mime });
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (blob.size > 0) onAudio(blob, mime);
      };
      rec.start();
      mediaRef.current = rec;
      setListening(true);
    } catch {
      setError(t(lang, "micUnavailable"));
      onFail?.();
    }
  }

  function stop() {
    const rec = mediaRef.current;
    mediaRef.current = null;
    if (rec && rec.state !== "inactive") rec.stop();
    setListening(false);
  }

  if (!supported) {
    return <p className="text-xs text-stone-500">{t(lang, "voiceUnsupported")}</p>;
  }

  if (face) {
    return (
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={listening ? stop : start}
          disabled={busy && !listening}
          aria-label={listening ? t(lang, "stopRecording") : t(lang, "voiceNote")}
          aria-pressed={listening}
          className="select-none rounded-full outline-none transition active:scale-95 focus-visible:ring-4 focus-visible:ring-turquoise/40 disabled:cursor-wait"
        >
          {face(listening)}
        </button>
        {error && <p className="text-center text-sm text-amber-700">{error}</p>}
      </div>
    );
  }

  if (big) {
    return (
      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={listening ? stop : start}
          disabled={busy && !listening}
          aria-label={listening ? t(lang, "stopRecording") : t(lang, "voiceNote")}
          className={`flex h-36 w-36 select-none items-center justify-center rounded-full shadow-lg transition active:scale-95 disabled:opacity-60 ${
            listening ? "animate-pulse bg-rose-500" : "bg-sage-600"
          }`}
        >
          {listening ? (
            <span className="block h-12 w-12 rounded-xl bg-white" />
          ) : (
            <svg viewBox="0 0 24 24" className="h-16 w-16 fill-white" aria-hidden="true">
              <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" />
            </svg>
          )}
        </button>
        <p className={`text-base font-medium ${listening ? "text-rose-700" : "text-sage-700"}`}>
          {listening ? t(lang, "tapToStop") : t(lang, "tapToRecord")}
        </p>
        {error && <p className="text-center text-sm text-amber-700">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={listening ? stop : start}
        className={`btn-ghost gap-2 ${listening ? "border-rose-300 bg-rose-50 text-rose-700" : ""}`}
      >
        <span className={`inline-block h-2.5 w-2.5 rounded-full ${listening ? "animate-pulse bg-rose-500" : "bg-sage-500"}`} />
        {listening ? t(lang, "stopRecording") : t(lang, "voiceNote")}
      </button>
      {listening && <p className="animate-pulse text-sm text-sage-700">{t(lang, "listening")}</p>}
      {error && <p className="text-sm text-amber-700">{error}</p>}
    </div>
  );
}
