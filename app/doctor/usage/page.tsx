import Link from "next/link";
import { prisma } from "@/lib/db";
import { PRICES } from "@/lib/pricing";

export const dynamic = "force-dynamic";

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

function Table({ title, rows }: { title: string; rows: Agg[] }) {
  const total = rows.reduce((s, r) => s + (r._sum.costUsd ?? 0), 0);
  const entries = rows.filter((r) => r.kind === "classify").reduce((s, r) => s + r._count._all, 0);

  return (
    <section className="card space-y-3">
      <h2 className="font-medium text-sage-700">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-stone-500">No usage recorded yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-stone-200 text-xs text-stone-500">
              <th className="py-2 text-start font-normal">Service</th>
              <th className="py-2 text-center font-normal">Calls</th>
              <th className="py-2 text-center font-normal">Audio min</th>
              <th className="py-2 text-center font-normal">Input tokens</th>
              <th className="py-2 text-center font-normal">Output tokens</th>
              <th className="py-2 text-end font-normal">Cost</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.provider}-${r.kind}`} className="border-b border-stone-100">
                <td className="py-2 text-start">
                  {r.provider === "groq" ? "Groq Whisper" : "Claude Haiku"} · {r.kind}
                </td>
                <td className="py-2 text-center">{r._count._all}</td>
                <td className="py-2 text-center">{((r._sum.seconds ?? 0) / 60).toFixed(2)}</td>
                <td className="py-2 text-center">{r._sum.inputTokens ?? 0}</td>
                <td className="py-2 text-center">{r._sum.outputTokens ?? 0}</td>
                <td className="py-2 text-end">{usd(r._sum.costUsd ?? 0)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={5} className="py-2 font-medium">Total</td>
              <td className="py-2 text-end font-semibold">{usd(total)}</td>
            </tr>
          </tfoot>
        </table>
      )}
      <p className="text-xs text-stone-500">
        Average per entry: {entries ? usd(total / entries) : "—"} ({entries} entries classified by Claude).
      </p>
    </section>
  );
}

export default async function UsagePage() {
  const since = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const [week, all] = await Promise.all([aggregate(since), aggregate()]);

  return (
    <main className="space-y-6">
      <header className="space-y-2">
        <Link href="/doctor" className="text-sm text-stone-500 underline underline-offset-4">
          ← Doctor portal
        </Link>
        <h1 className="text-2xl font-semibold text-sage-700">API usage and cost</h1>
        <p className="text-sm text-stone-500">
          Estimated from the usage each request reports. Records hold numbers only: no text and no patient identity.
        </p>
      </header>

      <Table title="Last 7 days" rows={week} />
      <Table title="All time" rows={all} />

      <section className="card space-y-1 text-xs text-stone-500">
        <p>
          Prices used (USD): Groq whisper-large-v3-turbo ${PRICES.groqTurboPerHour} per hour, minimum{" "}
          {PRICES.groqMinBillSeconds} seconds per request. Claude Haiku 4.5 ${PRICES.claudeHaikuInPerMTok} per million
          input tokens and ${PRICES.claudeHaikuOutPerMTok} per million output tokens.
        </p>
        <p>These are estimates. Confirm them against your Groq and Anthropic billing dashboards.</p>
        <p>This page has no login, like the doctor portal. Do not make it public with real patient data.</p>
      </section>
    </main>
  );
}
