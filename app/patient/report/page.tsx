"use client";

import Link from "next/link";
import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { errText, t } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";
import type { MonthlyResponse } from "@/components/molahaza/types";

function MonthlyReportPageInner() {
  const router = useRouter();
  const [lang, setLang] = useLang();
  const toggleLang = () => setLang(lang === "ar" ? "en" : "ar");

  const [data, setData] = useState<MonthlyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/patient/monthly?lang=${lang}`);
      if (res.status === 401) {
        router.replace("/");
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setError(errText(lang, json?.error, "errGeneric"));
        return;
      }
      setData(json as MonthlyResponse);
    } catch {
      setError(t(lang, "errNetwork"));
    } finally {
      setLoading(false);
    }
  }, [lang, router]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSend() {
    if (!data) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/patient/monthly/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hash: data.specialist.hash, lang }),
      });
      if (res.status === 401) {
        router.replace("/");
        return;
      }
      if (res.status === 409) {
        setError(t(lang, "reportChanged"));
        await load();
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setError(errText(lang, json?.error, "errGeneric"));
        return;
      }
      setData((prev) =>
        prev ? { ...prev, sentAt: json.sentAt ?? new Date().toISOString() } : prev
      );
    } catch {
      setError(t(lang, "errNetwork"));
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="min-h-screen bg-ivory px-5 py-6 text-navy"
    >
      <div className="mx-auto w-full max-w-md space-y-4">
        <header className="flex items-center justify-between">
          <Link
            href={`/patient?lang=${lang}`}
            className="text-sm font-medium text-stone-500 hover:text-navy"
          >
            {lang === "ar" ? "→" : "←"} {t(lang, "monthlyBack")}
          </Link>
          <button
            type="button"
            onClick={toggleLang}
            className="rounded-full border border-stone-300 bg-white/70 px-2.5 py-1 text-xs font-medium text-navy hover:bg-stone-100"
          >
            {t(lang, "langToggleShort")}
          </button>
        </header>

        <h1 className="text-xl font-bold">{t(lang, "monthlySummaryTitle")}</h1>

        {error ? (
          <p role="alert" className="card text-xs text-amber">
            {error}
          </p>
        ) : null}

        {loading ? (
          <p className="card text-sm text-stone-500">{t(lang, "loading")}</p>
        ) : data ? (
          <>
            <p className="text-xs text-stone-500">
              {t(lang, "monthlyPeriodLabel")}:{" "}
              {data.period.from.slice(0, 10)} – {data.period.to.slice(0, 10)}
            </p>

            <section className="card space-y-2">
              <h2 className="text-sm font-semibold text-navy">
                {t(lang, "monthlyPatternsTitle")}
              </h2>
              {data.user.patterns.length === 0 ? (
                <p className="text-sm text-stone-500">
                  {t(lang, "monthlyPatternsEmpty")}
                </p>
              ) : (
                <ul className="list-disc space-y-1 ps-5 text-sm text-stone-700">
                  {data.user.patterns.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card space-y-2">
              <h2 className="text-sm font-semibold text-navy">
                {t(lang, "monthlyProblemsTitle")}
              </h2>
              {data.user.problems.length === 0 ? (
                <p className="text-sm text-stone-500">
                  {t(lang, "monthlyProblemsEmpty")}
                </p>
              ) : (
                <div className="space-y-2">
                  {data.user.problems.map((p, i) => (
                    <div key={i} className="rounded-xl bg-ivory/80 p-3 text-sm">
                      <p className="font-medium text-navy">{p.problem}</p>
                      {p.howOut ? (
                        <p className="mt-1 text-xs text-sage-700">
                          {t(lang, "monthlyHowOutLabel")}: {p.howOut}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card space-y-2">
              <h2 className="text-sm font-semibold text-navy">
                {t(lang, "monthlyLessonsTitle")}
              </h2>
              {data.user.lessons.length === 0 ? (
                <p className="text-sm text-stone-500">
                  {t(lang, "monthlyLessonsEmpty")}
                </p>
              ) : (
                <ul className="list-disc space-y-1 ps-5 text-sm text-stone-700">
                  {data.user.lessons.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card space-y-2">
              <h2 className="text-sm font-semibold text-navy">
                {t(lang, "monthlyAddedTitle")}
              </h2>
              <div className="space-y-1.5 text-sm text-stone-700">
                <p>
                  <span className="font-medium text-navy">
                    {t(lang, "monthlyAddedPeople")}:{" "}
                  </span>
                  {data.user.added.people.join(lang === "ar" ? "، " : ", ") ||
                    "—"}
                </p>
                <p>
                  <span className="font-medium text-navy">
                    {t(lang, "monthlyAddedPlaces")}:{" "}
                  </span>
                  {data.user.added.places.join(lang === "ar" ? "، " : ", ") ||
                    "—"}
                </p>
                <p>
                  <span className="font-medium text-navy">
                    {t(lang, "monthlyAddedWishes")}:{" "}
                  </span>
                  {data.user.added.wishes.join(lang === "ar" ? "، " : ", ") ||
                    "—"}
                </p>
              </div>
            </section>

            <section className="card space-y-3 border-turquoise/30">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-navy">
                  {t(lang, "monthlySpecialistTitle")}
                </h2>
                {data.sentAt ? (
                  <span className="rounded-full bg-turquoise/15 px-2.5 py-0.5 text-xs font-medium text-sage-700">
                    {t(lang, "monthlySentBadge")}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-stone-500">
                {t(lang, "monthlySpecialistNote")}
              </p>

              <div className="space-y-1.5 rounded-xl bg-ivory/90 p-3 text-sm text-navy">
                {data.specialist.lines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={sending || Boolean(data.sentAt)}
                  onClick={handleSend}
                  className="btn-primary flex-1"
                >
                  {sending
                    ? t(lang, "monthlySending")
                    : data.sentAt
                      ? t(lang, "monthlySentBadge")
                      : t(lang, "monthlySend")}
                </button>
                <Link
                  href={`/patient?lang=${lang}`}
                  className="btn-ghost flex-1"
                >
                  {t(lang, "monthlyNotNow")}
                </Link>
              </div>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}

// useSearchParams بيحتاج Suspense وقت البناء
export default function MonthlyReportPage() {
  return (
    <Suspense fallback={null}>
      <MonthlyReportPageInner />
    </Suspense>
  );
}
