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

export function stopSpeaking() {
  if (hasSpeech()) window.speechSynthesis.cancel();
}

export function recognitionLocale(lang: Lang): string {
  return LOCALE[lang];
}
