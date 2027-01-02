"use client";

import React, { useEffect, useMemo, useState } from "react";
import { errText, t, type Key } from "@/lib/i18n";
import type { Lang, LifeRecord, LifeResponse } from "./types";

interface PeopleTabProps {
  lang: Lang;
  focusId?: string | null;
  onUnauthorized: () => void;
  onOpenNote?: (entryId: string) => void;
}

type FilterKind = "all" | "person" | "place" | "wish";

const SENTIMENT_KEYS: Record<string, Key> = {
  good: "sentimentGood",
  bad: "sentimentBad",
  mixed: "sentimentMixed",
  neutral: "sentimentNeutral",
};

const SENTIMENT_CLASS: Record<string, string> = {
  good: "bg-turquoise/15 text-sage-700",
  bad: "bg-amber/15 text-amber",
  mixed: "bg-violet/15 text-violet",
  neutral: "bg-stone-100 text-stone-600",
};

export function PeopleTab({
  lang,
  focusId,
  onUnauthorized,
  onOpenNote,
}: PeopleTabProps) {
  const [items, setItems] = useState<LifeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKind>("all");
  const [openId, setOpenId] = useState<string | null>(focusId ?? null);

  useEffect(() => {
    if (focusId) setOpenId(focusId);
  }, [focusId]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/patient/life");
        if (res.status === 401) {
          onUnauthorized();
          return;
        }
        const json = await res.json();
        if (!res.ok) {
          if (active) setError(errText(lang, json?.error, "errGeneric"));
          return;
        }
        if (active) setItems((json as LifeResponse).items ?? []);
      } catch {
        if (active) setError(t(lang, "errNetwork"));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [lang, onUnauthorized]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (filter === "all") return true;
      if (filter === "wish") return item.wish;
      return item.kind === filter;
    });
  }, [items, filter]);

  async function handleForget(id: string) {
    if (!window.confirm(t(lang, "peopleForgetConfirm"))) return;
    try {
      const res = await fetch(`/api/patient/life/${id}`, { method: "DELETE" });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (res.ok) {
        setItems((prev) => prev.filter((it) => it.id !== id));
      }
    } catch {
      setError(t(lang, "errNetwork"));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["all", "peopleFilterAll"],
            ["person", "peopleFilterPerson"],
            ["place", "peopleFilterPlace"],
            ["wish", "peopleFilterWish"],
          ] as [FilterKind, Key][]
        ).map(([id, key]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              filter === id
                ? "bg-navy text-ivory"
                : "border border-stone-300 bg-white/70 text-navy hover:bg-stone-100"
            }`}
          >
            {t(lang, key)}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="card text-sm text-stone-500">{t(lang, "loading")}</p>
      ) : error ? (
        <p className="card text-sm text-amber">{error}</p>
      ) : filtered.length === 0 ? (
        <p className="card text-sm text-stone-500">{t(lang, "peopleEmpty")}</p>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const isOpen = openId === item.id;
            const sKey = SENTIMENT_KEYS[item.sentiment] ?? "sentimentNeutral";
            const sCls = SENTIMENT_CLASS[item.sentiment] ?? SENTIMENT_CLASS.neutral;
            return (
              <article key={item.id} className="card space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                    className="min-w-0 flex-1 text-start"
                  >
                    <p className="text-sm font-semibold text-navy">
                      {item.name}
                      {item.wish ? (
                        <span className="ms-2 rounded-full bg-violet/15 px-2 py-0.5 text-[11px] font-medium text-violet">
                          {t(lang, "peopleWishTag")}
                        </span>
                      ) : null}
                    </p>
                    {item.role ? (
                      <p className="mt-0.5 text-xs text-stone-500">
                        {item.role}
                      </p>
                    ) : null}
                  </button>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${sCls}`}
                  >
                    {t(lang, sKey)}
                  </span>
                </div>

                {isOpen ? (
                  <div className="space-y-2 border-t border-stone-200/80 pt-2.5">
                    <p className="text-xs font-medium text-stone-500">
                      {t(lang, "peopleTimeline")}
                    </p>
                    <div className="space-y-2">
                      {item.mentions.map((m, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl bg-ivory/80 px-3 py-2 text-xs"
                        >
                          <p className="font-medium text-navy">
                            {m.saidBy
                              ? `${t(lang, "peopleSaidBy")}: ${m.saidBy}`
                              : t(lang, "peopleYou")}
                          </p>
                          <p className="mt-0.5 text-stone-600">{m.what}</p>
                          {m.entryId && onOpenNote ? (
                            <button
                              type="button"
                              onClick={() => onOpenNote(m.entryId as string)}
                              className="mt-1 text-turquoise hover:underline"
                            >
                              {t(lang, "peopleOpenNote")}
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleForget(item.id)}
                      className="text-xs text-stone-400 hover:text-amber"
                    >
                      {t(lang, "peopleForget")}
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
