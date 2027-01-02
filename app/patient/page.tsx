"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { t } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";
import { todayPlan } from "@/lib/daycycle";
import { InstallButton, PushCard, RegisterSW } from "@/components/AppSetup";
import { AppHeader } from "@/components/molahaza/AppHeader";
import { AskTab } from "@/components/molahaza/AskTab";
import { CaptureCard } from "@/components/molahaza/CaptureCard";
import { CaptureReceipt } from "@/components/molahaza/CaptureReceipt";
import { ConsentScreen } from "@/components/molahaza/ConsentScreen";
import { DayPlanCard } from "@/components/molahaza/DayPlanCard";
import { LogTab } from "@/components/molahaza/LogTab";
import { MoneyList } from "@/components/molahaza/MoneyList";
import { MonthlyLinkCard } from "@/components/molahaza/MonthlyLinkCard";
import { PeopleTab } from "@/components/molahaza/PeopleTab";
import { TabBar, type AppTab } from "@/components/molahaza/TabBar";
import { VoiceCapNote } from "@/components/molahaza/VoiceCapNote";
import type {
  CaptureResponse,
  EntryPatch,
  MeResponse,
} from "@/components/molahaza/types";

function PatientPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [lang, setLang] = useLang();
  const toggleLang = () => setLang(lang === "ar" ? "en" : "ar");

  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<AppTab>("today");
  const [planTomorrow, setPlanTomorrow] = useState(false);
  const [receipt, setReceipt] = useState<CaptureResponse | null>(null);
  const [focusPersonId, setFocusPersonId] = useState<string | null>(null);

  const handleUnauthorized = useCallback(() => {
    router.replace("/");
  }, [router]);

  const loadMe = useCallback(async () => {
    try {
      const res = await fetch("/api/patient/me");
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as MeResponse;
      setMe(json);
    } finally {
      setLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  useEffect(() => {
    const viewParam = searchParams.get("view");
    const planParam = searchParams.get("plan");
    if (viewParam === "plan") {
      setTab("today");
      router.replace("/patient");
    } else if (planParam === "tomorrow") {
      setTab("today");
      setPlanTomorrow(true);
      router.replace("/patient");
    }
  }, [searchParams, router]);

  async function handleAcceptConsent() {
    const res = await fetch("/api/patient/consent", { method: "POST" });
    if (res.status === 401) {
      handleUnauthorized();
      return;
    }
    if (res.ok) {
      await loadMe();
    }
  }

  async function handleSignOut() {
    await fetch("/api/patient/login", { method: "DELETE" });
    router.replace("/");
  }

  async function handlePatchEntry(id: string, patch: EntryPatch) {
    const res = await fetch(`/api/patient/entries/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.status === 401) {
      handleUnauthorized();
      return;
    }
    if (res.ok) {
      await loadMe();
    }
  }

  async function handleDeleteEntry(id: string) {
    const res = await fetch(`/api/patient/entries/${id}`, { method: "DELETE" });
    if (res.status === 401) {
      handleUnauthorized();
      return;
    }
    if (res.ok) {
      await loadMe();
    }
  }

  async function handlePatchTx(
    id: string,
    patch: {
      kind?: "expense" | "income";
      amount?: number;
      category?: string;
      note?: string | null;
    }
  ) {
    const res = await fetch(`/api/patient/transactions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.status === 401) {
      handleUnauthorized();
      return;
    }
    if (res.ok) {
      await loadMe();
    }
  }

  async function handleDeleteTx(id: string) {
    const res = await fetch(`/api/patient/transactions/${id}`, {
      method: "DELETE",
    });
    if (res.status === 401) {
      handleUnauthorized();
      return;
    }
    if (res.ok) {
      await loadMe();
    }
  }

  // خطة اليوم: نفس ترتيب التطبيق القديم (todayPlan): يلي إلها وقت اليوم أولاً، بلا تكرار، وبلا مهام أيام جاية
  const todayTasks = useMemo(() => {
    if (!me) return [];
    const mine = me.entries.filter((e) => e.dayIndex >= 1 && e.kind === "task");
    const plan = todayPlan(
      mine.map((e) => ({
        id: e.id,
        text: e.text,
        done: e.done,
        remindAt: e.remindAt ? new Date(e.remindAt) : null,
        createdAt: new Date(e.createdAt),
      })),
      new Date(),
    );
    const byId = new Map(mine.map((e) => [e.id, e]));
    return plan.map((p) => byId.get(p.id)!).filter(Boolean);
  }, [me]);

  const spentTodayAed = useMemo(() => {
    if (!me) return 0;
    const todayKey = new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Dubai",
    });
    return me.transactions
      .filter((tx) => {
        if (tx.kind !== "expense") return false;
        if (tx.currency && tx.currency !== "AED") return false;
        const txKey = new Date(tx.createdAt).toLocaleDateString("en-CA", {
          timeZone: "Asia/Dubai",
        });
        return txKey === todayKey;
      })
      .reduce((sum, tx) => sum + tx.amount, 0);
  }, [me]);

  if (loading) {
    return (
      <main
        dir={lang === "ar" ? "rtl" : "ltr"}
        className="flex min-h-screen items-center justify-center bg-ivory text-sm text-stone-500"
      >
        {t(lang, "loading")}
      </main>
    );
  }

  if (!me) {
    return null;
  }

  if (!me.consented) {
    return (
      <ConsentScreen
        lang={lang}
        onAccept={handleAcceptConsent}
        onToggleLang={toggleLang}
      />
    );
  }

  return (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="min-h-screen bg-ivory pb-12 text-navy"
    >
      <RegisterSW />
      <AppHeader
        lang={lang}
        daysLeft={me.daysLeft}
        onToggleLang={toggleLang}
        onSignOut={handleSignOut}
      />

      <div className="pt-2">
        <TabBar lang={lang} active={tab} onChange={setTab} />
      </div>

      <main className="mx-auto w-full max-w-md space-y-4 px-5 pt-4">
        <VoiceCapNote lang={lang} />

        {tab === "today" ? (
          <>
            <CaptureCard
              lang={lang}
              planTomorrow={planTomorrow}
              onUnauthorized={handleUnauthorized}
              onCaptured={async (res) => {
                setReceipt(res);
                setPlanTomorrow(false);
                await loadMe();
              }}
            />

            {receipt ? (
              <CaptureReceipt
                lang={lang}
                data={receipt}
                onDismiss={() => setReceipt(null)}
                onMarkDone={async (id) => {
                  await handlePatchEntry(id, { done: true });
                }}
                onOpenPerson={(id) => {
                  setFocusPersonId(id);
                  setTab("people");
                }}
              />
            ) : null}

            <DayPlanCard
              lang={lang}
              tasks={todayTasks}
              spentTodayAed={spentTodayAed}
              onPatch={handlePatchEntry}
              onDelete={handleDeleteEntry}
            />

            <MoneyList
              lang={lang}
              items={me.transactions.slice(0, 8)}
              onPatch={handlePatchTx}
              onDelete={handleDeleteTx}
            />

            <MonthlyLinkCard lang={lang} sharedAt={me.sharedAt} />

            <div className="space-y-3 pt-1">
              <InstallButton lang={lang} />
              <PushCard lang={lang} />
            </div>
          </>
        ) : null}

        {tab === "log" ? (
          <LogTab
            lang={lang}
            entries={me.entries}
            transactions={me.transactions}
            onPatchEntry={handlePatchEntry}
            onDeleteEntry={handleDeleteEntry}
            onPatchTx={handlePatchTx}
            onDeleteTx={handleDeleteTx}
          />
        ) : null}

        {tab === "people" ? (
          <PeopleTab
            lang={lang}
            focusId={focusPersonId}
            onUnauthorized={handleUnauthorized}
            onOpenNote={() => setTab("log")}
          />
        ) : null}

        {tab === "ask" ? (
          <AskTab
            lang={lang}
            onUnauthorized={handleUnauthorized}
            onOpenPerson={(id) => {
              setFocusPersonId(id);
              setTab("people");
            }}
          />
        ) : null}
      </main>
    </div>
  );
}

// useSearchParams بيحتاج Suspense وقت البناء
export default function PatientPage() {
  return (
    <Suspense fallback={null}>
      <PatientPageInner />
    </Suspense>
  );
}
