// تحويل النص إلى كلام عبر Web Speech API (speechSynthesis) في المتصفح

import type { Lang } from "./i18n";

const LOCALE: Record<Lang, string> = { en: "en-US", ar: "ar-SA" };

export function hasSpeech(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** هل يتوفر صوت بهذه اللغة؟ (null إذا لم تُحمّل الأصوات بعد) */
export function hasVoiceFor(lang: Lang): boolean | null {
  if (!hasSpeech()) return false;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  return voices.some((v) => v.lang.toLowerCase().startsWith(lang));
}

/**
 * ينطق النص باللغة المختارة. يُقسَّم على الجمل لأن بعض المتصفحات تقطع النطق الطويل.
 * يعيد false إذا لم يكن النطق مدعوماً.
 */
export function speakText(text: string, lang: Lang, onEnd?: () => void): boolean {
  if (!hasSpeech()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();

  const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
  const parts = text.split(/(?<=[.!؟?])\s+/).filter((p) => p.trim().length > 0);

  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = LOCALE[lang];
    u.rate = 0.95;
    if (voice) u.voice = voice;
    if (i === parts.length - 1) {
      u.onend = () => onEnd?.();
      u.onerror = () => onEnd?.();
    }
    synth.speak(u);
  });
  if (!parts.length) onEnd?.();
  return true;
}

let current: HTMLAudioElement | null = null;
let ticket = 0;

export function stopSpeaking() {
  ticket++;
  if (current) {
    current.pause();
    current = null;
  }
  if (hasSpeech()) window.speechSynthesis.cancel();
}

/**
 * قراءة بصوت طبيعي (ElevenLabs عبر الخادم). إذا ما زبط (لا نت، لا مفتاح، خطأ) منرجع لصوت التلفون.
 * يعيد true إذا بلّش (أو رح يبلّش) يحكي.
 */
export function speakNice(text: string, lang: Lang, onEnd?: () => void): boolean {
  if (typeof window === "undefined") return false;
  stopSpeaking();
  const my = ++ticket;
  (async () => {
    try {
      const res = await fetch("/api/patient/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang }),
      });
      if (my !== ticket) return;
      if (!res.ok) throw new Error("tts");
      // الصوت الطبيعي ما زبط: الخادم رجّع النص مشكّلاً، وصوت التلفون بيقرأه
      if ((res.headers.get("content-type") ?? "").includes("application/json")) {
        const d = (await res.json().catch(() => ({}))) as { speak?: string; capped?: boolean; limit?: number };
        if (my !== ticket) return;
        if (d.capped) window.dispatchEvent(new CustomEvent("voice-capped", { detail: { limit: d.limit ?? 30 } }));
        if (!speakText(typeof d.speak === "string" && d.speak ? d.speak : text, lang, onEnd)) onEnd?.();
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      if (my !== ticket) return URL.revokeObjectURL(url);
      const a = new Audio(url);
      current = a;
      const done = () => {
        URL.revokeObjectURL(url);
        if (current === a) current = null;
        onEnd?.();
      };
      a.onended = done;
      a.onerror = done;
      await a.play();
    } catch {
      if (my !== ticket) return;
      if (!speakText(text, lang, onEnd)) onEnd?.();
    }
  })();
  return true;
}

export function recognitionLocale(lang: Lang): string {
  return LOCALE[lang];
}
