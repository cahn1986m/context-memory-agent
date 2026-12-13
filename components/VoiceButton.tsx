"use client";

import { useEffect, useRef, useState } from "react";
import { t, type Lang } from "@/lib/i18n";

type Props = {
  lang: Lang;
  /** التسجيل الصوتي الفعلي عند الإيقاف، يُرسل إلى /api/transcribe (Groq Whisper) */
  onAudio?: (blob: Blob, mime: string) => void;
  /** يُستدعى عند بدء التسجيل */
  onStart?: () => void;
};

function canRecordAudio(): boolean {
  return typeof window !== "undefined" && "MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia;
}

/**
 * زر التسجيل: يلتقط الصوت الفعلي فقط (MediaRecorder).
 * التفريغ يتم حصرياً عبر Groq Whisper من جهة الخادم، ولا يُستخدم أي تعرف صوتي في المتصفح.
 */
export function VoiceButton({ lang, onAudio, onStart }: Props) {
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
    }
  }

  function stop() {
    const rec = mediaRef.current;
    mediaRef.current = null;
    if (rec && rec.state !== "inactive") rec.stop();
    setListening(false);
  }

  // التسجيل الصوتي للإنجليزية فقط. مع العربية لا يظهر الزر إطلاقاً
  if (lang === "ar") return null;

  if (!supported) {
    return <p className="text-xs text-stone-500">{t(lang, "voiceUnsupported")}</p>;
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
