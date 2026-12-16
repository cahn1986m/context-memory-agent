// قياس الصوت من توقيت الكلمات الذي يعطيه ElevenLabs Scribe مع التفريغ نفسه.
// لا يُرسل الصوت لأي خدمة إضافية ولا كلفة جديدة: نفس طلب التفريغ يرجع بداية ونهاية كل كلمة.
// من التوقيت نحسب: سرعة الكلام، الوقفات الصامتة ثانية أو أكثر بين الكلمات، أصوات التردد ("إمم"، "um")
// إن كتبها التفريغ، وإعادة الكلمة نفسها مباشرة. أرقام فقط، بلا نص ولا تشخيص.

/** أقصر وقفة تُعدّ (ثانية) */
export const PAUSE_MIN_SEC = 1;
/** أطول فجوة تُقبل كوقفة: ما فوقها غالباً خطأ توقيت أو انقطاع */
const PAUSE_MAX_SEC = 30;

export type VoiceMeasure = {
  seconds: number;
  words: number;
  pauses: number;
  pauseSec: number;
  longestPauseSec: number;
  fillers: number;
  restarts: number;
  note: string | null;
};

/** كلمة كما يرجعها ElevenLabs: type = word | spacing | audio_event، والتوقيت بالثواني */
export type SttWord = { text: string; start: number; end: number; type: string };

/** عدد الكلمات في النص (كلمات عربية أو إنجليزية) */
export function countWords(text: string): number {
  return (text.match(/[\p{L}\p{N}']+/gu) ?? []).length;
}

/** تطبيع الكلمة للمقارنة: حروف صغيرة بلا علامات ترقيم ولا تشكيل */
function normWord(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[^\p{L}\p{N}']/gu, "");
}

// أصوات التردد: إنجليزية شائعة، وعربية بحرف مكرر فقط (حتى لا تُعدّ "آه" بمعنى نعم)
const FILLER_EN = /^(u+m+|u+h+|e+r+m*|a+h+|h+m+|m+h*m+|e+h+|e+m+)$/;
const FILLER_AR = /^(إ+م{2,}|ا+م{2,}|أ+م{2,}|م{3,}|آ{2,}|ا{3,}|أ{2,}|إ{2,}|ء{2,}|اا+ه*|آآ+ه*|ه{3,}|إ+ه{2,})$/;

export function isFiller(word: string): boolean {
  const w = normWord(word);
  return !!w && (FILLER_EN.test(w) || FILLER_AR.test(w));
}

/**
 * يحسب أرقام الصوت من توقيت الكلمات. يرجع null إن كان الكلام قصيراً جداً (أقل من 3 كلمات أو 1.5 ثانية).
 * words = الكلمات الفعلية بدون أصوات التردد، حتى لا ترفع "إمم" سرعة الكلام.
 */
export function measureFromWords(list: SttWord[] | null | undefined): VoiceMeasure | null {
  if (!Array.isArray(list)) return null;
  const ws = list.filter(
    (w) =>
      !!w &&
      w.type === "word" &&
      typeof w.text === "string" &&
      Number.isFinite(w.start) &&
      Number.isFinite(w.end) &&
      w.end >= w.start &&
      normWord(w.text) !== "",
  );
  const real = ws.filter((w) => !isFiller(w.text));
  if (real.length < 3) return null;
  const seconds = ws[ws.length - 1].end - ws[0].start;
  if (!(seconds >= 1.5)) return null;

  const pauses: number[] = [];
  for (let i = 1; i < ws.length; i++) {
    const gap = ws[i].start - ws[i - 1].end;
    if (gap >= PAUSE_MIN_SEC && gap <= PAUSE_MAX_SEC) pauses.push(gap);
  }

  // إعادة: نفس الكلمة مرتين متتاليتين ("the the")، أو نفس الكلمتين مرتين ("to the, to the")
  const n = real.map((w) => normWord(w.text));
  let restarts = 0;
  for (let i = 1; i < n.length; i++) {
    if (n[i] === n[i - 1] && n[i].length > 1) {
      restarts++;
      continue;
    }
    if (i >= 3 && n[i] === n[i - 2] && n[i - 1] === n[i - 3] && n[i] !== n[i - 1]) restarts++;
  }

  const pauseSec = Math.min(seconds, pauses.reduce((a, b) => a + b, 0));
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return {
    seconds: r1(seconds),
    words: real.length,
    pauses: pauses.length,
    pauseSec: r1(pauseSec),
    longestPauseSec: r1(pauses.length ? Math.max(...pauses) : 0),
    fillers: ws.length - real.length,
    restarts,
    note: null,
  };
}
