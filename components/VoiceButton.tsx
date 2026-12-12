"use client";

import { useEffect, useRef, useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { recognitionLocale } from "@/lib/speech";

type Props = {
  lang: Lang;
  /** النص النهائي الذي التقطه التعرف على الكلام */
  onText: (text: string) => void;
  /** التسجيل الصوتي الفعلي عند الإيقاف (يُحفظ مع الملاحظة) */
  onAudio?: (blob: Blob, mime: string) => void;
  /** يُستدعى عند بدء التسجيل (قبل أي نص من التعرف في المتصفح) */
  onStart?: () => void;
};

type RecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function getRecognitionCtor(): (new () => RecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function canRecordAudio(): boolean {
  return typeof window !== "undefined" && "MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia;
}

/**
 * زر التسجيل: يلتقط الصوت الفعلي (MediaRecorder) ويحوّل الكلام إلى نص (Web Speech API) معاً.
 * إن لم يتوفر أحدهما يعمل الآخر، وإن لم يتوفر الاثنان يبقى الكتابة النصية متاحة.
 */
export function VoiceButton({ lang, onText, onAudio, onStart }: Props) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<RecognitionLike | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    setSupported(!!getRecognitionCtor() || canRecordAudio());
    return () => {
      recRef.current?.abort();
      if (mediaRef.current && mediaRef.current.state !== "inactive") mediaRef.current.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function start() {
    setError(null);
    chunksRef.current = [];
    onStart?.();

    if (canRecordAudio() && onAudio) {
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
      } catch {
        setError(t(lang, "micUnavailable"));
      }
    }

    const Ctor = getRecognitionCtor();
    if (Ctor) {
      const rec = new Ctor();
      rec.lang = recognitionLocale(lang);
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (e: any) => {
        let finalText = "";
        let interimText = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0].transcript;
          else interimText += r[0].transcript;
        }
        if (finalText.trim()) onText(finalText.trim());
        setInterim(interimText);
      };
      rec.onerror = (e: any) => {
        if (e?.error === "not-allowed" || e?.error === "service-not-allowed") {
          setError(t(lang, "micDenied"));
        } else if (e?.error !== "no-speech" && e?.error !== "aborted") {
          setError(t(lang, "voiceFailed"));
        }
      };
      rec.onend = () => {
        stopRecorder();
        setListening(false);
        setInterim("");
      };
      try {
        rec.start();
        recRef.current = rec;
      } catch {
        setError(t(lang, "voiceFailed"));
      }
    }

    setListening(true);
  }

  function stopRecorder() {
    if (mediaRef.current && mediaRef.current.state !== "inactive") mediaRef.current.stop();
    mediaRef.current = null;
  }

  function stop() {
    recRef.current?.stop();
    stopRecorder();
    setListening(false);
  }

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
      {listening && interim && <p className="text-sm text-stone-500">{interim}…</p>}
      {error && <p className="text-sm text-amber-700">{error}</p>}
    </div>
  );
}
