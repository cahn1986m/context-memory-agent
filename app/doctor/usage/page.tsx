import Link from "next/link";
import { prisma } from "@/lib/db";
import { PRICES, elevenScribePerHour } from "@/lib/pricing";
import { LangToggle } from "@/components/LangToggle";
import { t, parseLang, type Key, type Lang } from "@/lib/i18n";
import { MarkerEval } from "@/components/MarkerEval";
import { RealEval } from "@/components/RealEval";
import { VoiceMeasure } from "@/components/VoiceMeasure";
import { EVAL_CASES } from "@/lib/markerEval";
import { DoctorGate } from "@/components/DoctorGate";
import { accessFromCookies } from "@/lib/doctorSession";

export const dynamic = "force-dynamic";

type TT = (k: Key, v?: Record<string, string | number>) => string;

type Agg = {
  provider: string;
  kind: string;
  _count: { _all: number };
  _sum: { seconds: number | null; inputTokens: number | null; outputTokens: number | null; costUsd: number | null };
};

const usd = (n: number) => `$${n.toFixed(4)}`;

async function aggregate(since?: Date): Promise<Agg[]> {
  const rows = await prisma.apiUsage.groupBy({
    by: ["provider", "kind"],
    ...(since ? { where: { createdAt: { gte: since } } } : {}),
    _count: { _all: true },
    _sum: { seconds: true, inputTokens: true, outputTokens: true, costUsd: true },
  });
  return rows as unknown as Agg[];
}

function Table({ title, rows, tt }: { title: string; rows: Agg[]; tt: TT }) {
  const total = rows.reduce((s, r) => s + (r._sum.costUsd ?? 0), 0);
  const entries = rows.filter((r) => r.kind === "classify").reduce((s, r) => s + r._count._all, 0);
  const txRows = rows.filter((r) => r.kind === "transcribe");
  const txCount = txRows.reduce((s, r) => s + r._count._all, 0);
  const txCost = txRows.reduce((s, r) => s + (r._sum.costUsd ?? 0), 0);
  const kindLabel = (k: string) =>
    k === "transcribe"
      ? tt("uKindTranscribe")
      : k === "classify"
        ? tt("uKindClassify")
        : k === "markers"
          ? tt("uKindMarkers")
          : k === "voice"
            ? tt("uKindVoice")
            : k;
  const providerLabel = (p: string) =>
    p === "elevenlabs"
      ? tt("uEleven")
      : p === "groq"
        ? `${tt("uSpeech")} (Groq)`
        : p === "google"
          ? tt("uGemini")
          : tt("uClaude");

  return (
    <section className="card space-y-3">
      <h2 className="font-medium text-sage-700">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-stone-500">{tt("uNone")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-xs text-stone-500">
                <th className="py-2 text-start font-normal">{tt("uService")}</th>
                <th className="py-2 text-center font-normal">{tt("uCalls")}</th>
                <th className="py-2 text-center font-normal">{tt("uAudio")}</th>
                <th className="py-2 text-center font-normal">{tt("uIn")}</th>
                <th className="py-2 text-center font-normal">{tt("uOut")}</th>
                <th className="py-2 text-end font-normal">{tt("uCost")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.provider}-${r.kind}`} className="border-b border-stone-100">
                  <td className="py-2 text-start">
                    {providerLabel(r.provider)} · {kindLabel(r.kind)}
                  </td>
                  <td className="py-2 text-center">{r._count._all}</td>
                  <td className="py-2 text-center">
                    {r.provider === "elevenlabs" ? "≈ " : ""}
                    {((r._sum.seconds ?? 0) / 60).toFixed(2)}
                  </td>
                  <td className="py-2 text-center">{r._sum.inputTokens ?? 0}</td>
                  <td className="py-2 text-center">{r._sum.outputTokens ?? 0}</td>
                  <td className="py-2 text-end">{usd(r._sum.costUsd ?? 0)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5} className="py-2 font-medium">{tt("uTotal")}</td>
                <td className="py-2 text-end font-semibold">{usd(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="text-xs text-stone-500">
        {tt("uAvg", { avg: entries ? usd(total / entries) : "—", n: entries })}
      </p>
      {txCount > 0 && (
        <p className="text-xs text-stone-500">
          {tt("uAvgTx", { avg: usd(txCost / txCount), n: txCount })}
        </p>
      )}
    </section>
  );
}

export default async function UsagePage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang: rawLang } = await searchParams;
  if (!(await accessFromCookies()).full) return <DoctorGate needFull />;
  const lang: Lang = parseLang(rawLang);
  const tt: TT = (k, v) => t(lang, k, v);

  const since = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const [week, all] = await Promise.all([aggregate(since), aggregate()]);

  return (
    <main className="space-y-6" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Link href={`/doctor?lang=${lang}`} className="text-sm text-stone-500 underline underline-offset-4">
            {tt("uBack")}
          </Link>
          <LangToggle lang={lang} />
        </div>
        <h1 className="text-2xl font-semibold text-sage-700">{tt("uTitle")}</h1>
        <p className="text-sm text-stone-500">{tt("uSub")}</p>
      </header>

      <Table title={tt("uLast7")} rows={week} tt={tt} />
      <Table title={tt("uAll")} rows={all} tt={tt} />

      <MarkerEval lang={lang} cases={EVAL_CASES.length} />

      <RealEval lang={lang} />

      <VoiceMeasure lang={lang} />

      <section className="card space-y-1 text-xs text-stone-500">
        <p>
          {tt("uPrices", {
            p: PRICES.groqTurboPerHour,
            s: PRICES.groqMinBillSeconds,
            i: PRICES.claudeHaikuInPerMTok,
            o: PRICES.claudeHaikuOutPerMTok,
          })}
        </p>
        <p>{tt("uPricesEleven", { e: elevenScribePerHour() })}</p>
        <p>{tt("uEstimateAudio")}</p>
        <p>{tt("uGeminiNote")}</p>
        <p>{tt("uPriceNote")}</p>
        <p>{tt("uEstimate")}</p>
        <p>{tt("uNoLogin")}</p>
      </section>
    </main>
  );
}
