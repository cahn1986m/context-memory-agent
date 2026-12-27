"use client";

import { Suspense, useEffect, useState } from "react";
import { useLang } from "@/lib/useLang";

// ملخّص الشهر: تقريرك إنت (بكلامك)، وتقرير مختصك (أنماط بس، ثابت، كله أو ولا شي)

type Data = {
  period: { from: string; to: string };
  user: {
    patterns: string[];
    problems: { problem: string; howOut: string | null }[];
    lessons: string[];
    added: { people: string[]; places: string[]; wishes: string[] };
  };
  specialist: { lines: string[]; hash: string };
  sentAt: string | null;
  demoCode: string | null;
};

const L = {
  ar: {
    title: "ملخّص شهرك",
    loading: "عم جهّز ملخّص شهرك...",
    failed: "ما قدرت جيب الملخّص. جرّب مرة تانية.",
    back: "رجوع",
    yours: "تقريرك إنت",
    yoursNote: "هاد إلك بس، وما بينبعت لحدا.",
    patterns: "أنماط شهرك",
    problems: "مشاكل واجهتها",
    howOut: "كيف طلعت منها",
    stillOpen: "لسا مفتوحة",
    noProblems: "ما حكيت عن مشاكل واضحة هالشهر.",
    lessons: "دروس من شهرك",
    noLessons: "لسا ما في كلام كفاية لنطلّع دروس.",
    added: "انضاف لذاكرتك",
    people: "ناس",
    places: "أماكن",
    wishes: "بدك تجرّب",
    nothingAdded: "ما انضاف شي جديد هالشهر.",
    spec: "تقرير مختصك",
    specNote: "هاد يلي رح يشوفه مختصك متل ما هو. أنماط بس، بلا ولا كلمة من ملاحظاتك. ما بينعدّل: بتبعته كله أو ما بتبعته.",
    send: "ابعت لمختصك",
    notNow: "مش هلق",
    confirm: "تبعت تقرير الأنماط لمختصك متل ما هو؟",
    sent: "انبعت لمختصك ({date}).",
    changed: "التقرير تغيّر من شوي (في ملاحظة جديدة). شوفه من جديد وبعدين ابعته.",
    sendFailed: "ما انبعت. جرّب مرة تانية.",
    seeSpecialist: "شوف شو بيشوف المختص",
    period: "آخر 30 يوم، مقارنة بالـ30 يلي قبلهن",
  },
  en: {
    title: "Your month",
    loading: "Preparing your month...",
    failed: "Couldn't load your summary. Please try again.",
    back: "Back",
    yours: "Your report",
    yoursNote: "This is only for you and is never sent.",
    patterns: "Your month's patterns",
    problems: "Problems you faced",
    howOut: "How you got out of it",
    stillOpen: "Still open",
    noProblems: "You didn't talk about clear problems this month.",
    lessons: "Lessons from your month",
    noLessons: "Not enough notes yet to draw lessons.",
    added: "Added to your memory",
    people: "People",
    places: "Places",
    wishes: "Want to try",
    nothingAdded: "Nothing new was added this month.",
    spec: "Your specialist's report",
    specNote: "This is exactly what your specialist will see. Patterns only, not one word of your notes. It can't be edited: you send all of it or none.",
    send: "Send to your specialist",
    notNow: "Not now",
    confirm: "Send this pattern report to your specialist as it is?",
    sent: "Sent to your specialist ({date}).",
    changed: "The report changed a moment ago (a new note came in). Look at it again, then send.",
    sendFailed: "Couldn't send. Please try again.",
    seeSpecialist: "See what your specialist sees",
    period: "Last 30 days, compared with the 30 before",
  },
};

function ReportInner() {
  const [lang] = useLang();
  const T = L[lang];
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    setErr(null);
    const res = await fetch(`/api/patient/monthly?lang=${lang}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setErr(T.failed);
      return;
    }
    setData((await res.json()) as Data);
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  async function send() {
    if (!data || !window.confirm(T.confirm)) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/patient/monthly/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ hash: data.specialist.hash, lang }),
    }).catch(() => null);
    setBusy(false);
    if (res?.status === 409) {
      setMsg(T.changed);
      await load();
      return;
    }
    if (!res?.ok) {
      setMsg(T.sendFailed);
      return;
    }
    const d = (await res.json().catch(() => ({}))) as { sentAt?: string };
    setData({ ...data, sentAt: d.sentAt ?? new Date().toISOString() });
  }

  const home = `/patient${lang === "ar" ? "?lang=ar" : ""}`;
  const when = data?.sentAt
    ? new Date(data.sentAt).toLocaleString(lang === "ar" ? "ar" : "en-US", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;
  const added = data?.user.added;
  const nothingAdded = added && !added.people.length && !added.places.length && !added.wishes.length;

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-sage-800">{T.title}</h1>
          <p className="text-xs text-stone-500">{T.period}</p>
        </div>
        <a className="btn-ghost px-3 py-2 text-sm" href={home}>
          {T.back}
        </a>
      </div>

      {!data && !err && <p className="text-sm text-stone-500">{T.loading}</p>}
      {err && <p className="text-sm text-rose-700">{err}</p>}

      {data && (
        <>
          <section className="card space-y-4">
            <div>
              <h2 className="text-lg font-semibold">{T.yours}</h2>
              <p className="text-xs text-stone-500">{T.yoursNote}</p>
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold text-stone-700">{T.patterns}</h3>
              <ul className="list-disc space-y-1 ps-5 text-sm text-stone-700">
                {data.user.patterns.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold text-stone-700">{T.problems}</h3>
              {data.user.problems.length ? (
                <ul className="space-y-2 text-sm">
                  {data.user.problems.map((p, i) => (
                    <li key={i} className="rounded-xl bg-stone-50 p-3">
                      <p className="text-stone-800">{p.problem}</p>
                      <p className="mt-1 text-xs text-stone-500">
                        {p.howOut ? `${T.howOut}: ${p.howOut}` : T.stillOpen}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-stone-500">{T.noProblems}</p>
              )}
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold text-stone-700">{T.lessons}</h3>
              {data.user.lessons.length ? (
                <ul className="list-disc space-y-1 ps-5 text-sm text-stone-700">
                  {data.user.lessons.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-stone-500">{T.noLessons}</p>
              )}
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold text-stone-700">{T.added}</h3>
              {nothingAdded || !added ? (
                <p className="text-sm text-stone-500">{T.nothingAdded}</p>
              ) : (
                <ul className="space-y-1 text-sm text-stone-700">
                  {added.people.length > 0 && <li>👤 {T.people}: {added.people.join(lang === "ar" ? "، " : ", ")}</li>}
                  {added.places.length > 0 && <li>📍 {T.places}: {added.places.join(lang === "ar" ? "، " : ", ")}</li>}
                  {added.wishes.length > 0 && <li>⭐ {T.wishes}: {added.wishes.join(lang === "ar" ? "، " : ", ")}</li>}
                </ul>
              )}
            </div>
          </section>

          <section className="card space-y-3 border-sage-200">
            <div>
              <h2 className="text-lg font-semibold">🩺 {T.spec}</h2>
              <p className="text-xs text-stone-500">{T.specNote}</p>
            </div>
            <ul className="list-disc space-y-1 rounded-xl bg-sage-50 p-3 ps-8 text-sm text-stone-800">
              {data.specialist.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
            {msg && <p className="text-sm text-rose-700">{msg}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn-primary px-4 py-2 text-sm" onClick={send} disabled={busy}>
                {T.send}
              </button>
              <a className="btn-ghost px-4 py-2 text-sm" href={home}>
                {T.notNow}
              </a>
            </div>
            {when && (
              <p className="text-xs text-sage-700">
                ✓ {T.sent.replace("{date}", when)}
                {data.demoCode && (
                  <>
                    {" · "}
                    <a className="underline underline-offset-2" href={`/doctor/report/${data.demoCode}?lang=${lang}`}>
                      {T.seeSpecialist}
                    </a>
                  </>
                )}
              </p>
            )}
          </section>
        </>
      )}
    </main>
  );
}

export default function ReportPage() {
  return (
    <Suspense>
      <ReportInner />
    </Suspense>
  );
}
