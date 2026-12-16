import Link from "next/link";
import { prisma } from "@/lib/db";
import { LangToggle } from "@/components/LangToggle";
import { t, parseLang, type Key, type Lang } from "@/lib/i18n";
import { DoctorGate } from "@/components/DoctorGate";
import { accessFromCookies } from "@/lib/doctorSession";
import { MARKER_KINDS, type MarkerKind } from "@/lib/markers";
import { dayIndexOf } from "@/lib/cycle";

export const dynamic = "force-dynamic";

// نتائج تجربة الأسبوع مع أشخاص أصحاء: كل علامة ذاكرة عندهم إنذار غلط.
// أرقام فقط لكل شخص وللمجموع: لا نص ولا مقتطفات ولا صوت.

type TT = (k: Key, v?: Record<string, string | number>) => string;

const KIND_KEY: Record<MarkerKind, Key> = {
  repeat: "spRepeat",
  wordFinding: "spWord",
  timeConfusion: "spTime",
  trailing: "spTrail",
};

type Row = {
  label: string;
  code: string;
  hasPin: boolean;
  day: number;
  activeDays: number;
  sentences: number;
  voiceSentences: number;
  flagged: number;
  kinds: Record<MarkerKind, number>;
  clips: number;
  speechSec: number;
  words: number;
  pauses: number;
  fillers: number;
};

const emptyKinds = (): Record<MarkerKind, number> =>
  Object.fromEntries(MARKER_KINDS.map((k) => [k, 0])) as Record<MarkerKind, number>;

async function loadRows(): Promise<Row[]> {
  const cycles = await prisma.cycle.findMany({
    where: { pilotLabel: { not: null } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      code: true,
      pilotLabel: true,
      pinHash: true,
      startedAt: true,
      speechChecks: { select: { dayIndex: true, source: true, markers: true } },
      voiceChecks: {
        where: { entryId: { not: null } },
        select: { seconds: true, words: true, pauses: true, fillers: true },
      },
    },
  });
  return cycles.map((c) => {
    const kinds = emptyKinds();
    let flagged = 0;
    for (const s of c.speechChecks) {
      const list = Array.isArray(s.markers) ? (s.markers as { kind?: string }[]) : [];
      const seen = new Set(list.map((m) => m?.kind).filter((k): k is MarkerKind => MARKER_KINDS.includes(k as MarkerKind)));
      if (seen.size) flagged++;
      for (const k of seen) kinds[k]++;
    }
    // التسجيلات الأقصر من 3 ثوانٍ لا تُحسب، مثل التقرير
    const v = c.voiceChecks.filter((x) => x.seconds >= 3);
    return {
      label: c.pilotLabel ?? "",
      code: c.code,
      hasPin: !!c.pinHash,
      day: dayIndexOf(c.startedAt),
      activeDays: new Set(c.speechChecks.map((s) => s.dayIndex)).size,
      sentences: c.speechChecks.length,
      voiceSentences: c.speechChecks.filter((s) => s.source === "voice").length,
      flagged,
      kinds,
      clips: v.length,
      speechSec: v.reduce((a, x) => a + x.seconds, 0),
      words: v.reduce((a, x) => a + x.words, 0),
      pauses: v.reduce((a, x) => a + x.pauses, 0),
      fillers: v.reduce((a, x) => a + x.fillers, 0),
    };
  });
}

function total(rows: Row[], tt: TT): Row {
  const kinds = emptyKinds();
  for (const r of rows) for (const k of MARKER_KINDS) kinds[k] += r.kinds[k];
  const sum = (f: (r: Row) => number) => rows.reduce((a, r) => a + f(r), 0);
  return {
    label: tt("plTotal"),
    code: "",
    hasPin: true,
    day: 0,
    activeDays: sum((r) => r.activeDays),
    sentences: sum((r) => r.sentences),
    voiceSentences: sum((r) => r.voiceSentences),
    flagged: sum((r) => r.flagged),
    kinds,
    clips: sum((r) => r.clips),
    speechSec: sum((r) => r.speechSec),
    words: sum((r) => r.words),
    pauses: sum((r) => r.pauses),
    fillers: sum((r) => r.fillers),
  };
}

const pct = (k: number, n: number) => (n ? `${Math.round((k / n) * 100)}%` : "—");
const perMin = (x: number, sec: number) => (sec >= 1 ? (x / (sec / 60)).toFixed(1) : "—");

function Card({ r, tt, isTotal }: { r: Row; tt: TT; isTotal?: boolean }) {
  return (
    <section className={`card space-y-3 ${isTotal ? "border-sage-300" : ""}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-sage-700">{r.label}</h2>
        {!isTotal && (
          <span className="text-xs text-stone-500" dir="ltr">
            {r.code} · {tt("plDay", { n: Math.min(r.day, 7), d: 7 })} · {r.hasPin ? tt("plPinSet") : tt("plPinNot")}
          </span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <div className="text-2xl font-semibold">{r.sentences}</div>
          <div className="text-xs text-stone-500">{tt("plSentences")}</div>
        </div>
        <div>
          <div className={`text-2xl font-semibold ${r.flagged ? "text-amber-700" : ""}`}>{r.flagged}</div>
          <div className="text-xs text-stone-500">{tt("plFalse")}</div>
        </div>
        <div>
          <div className="text-2xl font-semibold">{pct(r.flagged, r.sentences)}</div>
          <div className="text-xs text-stone-500">{tt("plRate")}</div>
        </div>
      </div>
      <p className="text-xs text-stone-500">
        {tt(isTotal ? "plActiveTotal" : "plActive", { d: r.activeDays, v: r.voiceSentences })}
      </p>
      <table className="w-full text-sm">
        <tbody>
          {MARKER_KINDS.map((k) => (
            <tr key={k} className="border-b border-stone-100">
              <td className="py-1">{tt(KIND_KEY[k])}</td>
              <td className="py-1 text-end font-medium">{r.kinds[k]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm">
        {r.clips
          ? tt("plVoice", {
              c: r.clips,
              s: Math.round(r.speechSec),
              w: perMin(r.words, r.speechSec),
              p: perMin(r.pauses, r.speechSec),
              f: perMin(r.fillers, r.speechSec),
            })
          : tt("plNoVoice")}
      </p>
    </section>
  );
}

export default async function PilotPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang: rawLang } = await searchParams;
  if (!(await accessFromCookies()).full) return <DoctorGate needFull />;
  const lang: Lang = parseLang(rawLang);
  const tt: TT = (k, v) => t(lang, k, v);

  let rows: Row[] | null = null;
  try {
    rows = await loadRows();
  } catch {
    rows = null;
  }

  return (
    <main className="space-y-6" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Link href={`/doctor?lang=${lang}`} className="text-sm text-stone-500 underline underline-offset-4">
            {tt("uBack")}
          </Link>
          <LangToggle lang={lang} />
        </div>
        <h1 className="text-2xl font-semibold text-sage-700">{tt("plTitle")}</h1>
        <p className="text-sm text-stone-600">{tt("plIntro")}</p>
      </header>

      {rows === null && <p className="card text-sm text-amber-800">{tt("plUnavailable")}</p>}
      {rows && rows.length === 0 && <p className="card text-sm">{tt("plNone")}</p>}
      {rows && rows.length > 0 && (
        <>
          <Card r={total(rows, tt)} tt={tt} isTotal />
          {rows.map((r) => (
            <Card key={r.code} r={r} tt={tt} />
          ))}
        </>
      )}

      <p className="text-xs text-stone-500">{tt("plFoot")}</p>
    </main>
  );
}
