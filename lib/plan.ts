import type { Key } from "./i18n";

// مكتبة وحدات خطة المتابعة: يختار الطبيب الوحدات والمدة، وتظهر التمارين التفاعلية في بوابة المريض،
// ويُحسب الالتزام في التقرير كنسبة أيام فقط (بلا نصوص ولا مبالغ ولا تسجيلات).

export const MODULE_IDS = [
  "tasks_routine",
  "spending_cadence",
  "sleep_rhythm",
  "focus_15s",
  "breathing_20s",
  "voice_journal",
] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

export const PLAN_DURATIONS = [7, 14, 30] as const;
export const FOCUS_NOTE_MAX = 300;

/** الوحدات التي يظهر تمرينها للمريض (الباقي يُتابَع بصمت من بيانات اليوميات) */
export const INTERACTIVE_MODULES: ModuleId[] = ["focus_15s", "breathing_20s", "voice_journal"];

export const MODULE_KEYS: Record<ModuleId, { title: Key; desc: Key }> = {
  tasks_routine: { title: "modTasks", desc: "modTasksDesc" },
  spending_cadence: { title: "modSpend", desc: "modSpendDesc" },
  sleep_rhythm: { title: "modSleep", desc: "modSleepDesc" },
  focus_15s: { title: "modFocus", desc: "modFocusDesc" },
  breathing_20s: { title: "modBreath", desc: "modBreathDesc" },
  voice_journal: { title: "modVoice", desc: "modVoiceDesc" },
};

/** خطة تجريبية لبيانات الديمو: أربع وحدات لمدة 30 يوماً */
export const DEMO_PLAN = {
  activeModules: ["tasks_routine", "spending_cadence", "focus_15s", "breathing_20s"] as ModuleId[],
  durationDays: 30,
  focusNote: "Keep a short daily rhythm. Breathe slowly when the day feels busy.",
};

export type Plan = { activeModules: ModuleId[]; durationDays: number; focusNote: string | null };

/** تحقق من مدخلات الطبيب: الوحدات المعروفة فقط، ومدة من القيم المسموحة، وملاحظة قصيرة */
export function sanitizePlan(input: unknown): Plan | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const mods = Array.isArray(o.activeModules) ? o.activeModules : [];
  const activeModules = [...new Set(mods)].filter((m): m is ModuleId =>
    (MODULE_IDS as readonly string[]).includes(String(m)),
  );
  const durationDays = Number(o.durationDays);
  if (!(PLAN_DURATIONS as readonly number[]).includes(durationDays)) return null;
  const note = typeof o.focusNote === "string" ? o.focusNote.replace(/\s+/g, " ").trim().slice(0, FOCUS_NOTE_MAX) : "";
  return { activeModules, durationDays, focusNote: note || null };
}

export type PlanRow = { module: ModuleId; daysCounted: number; rate: number | null };

/**
 * نسبة الأيام التي حدث فيها النشاط المطلوب داخل نافذة الخطة (حتى اليوم الحالي أو نهاية المدة).
 * كل وحدة تعني يوماً بعينه: مهمة، أو حركة مالية، أو تسجيل نوم، أو فحص تفاعل، أو تمرين تنفس، أو ملاحظة صوتية.
 */
export function planAdherence(input: {
  activeModules: string[];
  durationDays: number;
  dayIndex: number; // اليوم الحالي داخل الدورة
  checkIns: { dayIndex: number }[];
  entries: { dayIndex: number; kind: string; source: string }[];
  transactions: { dayIndex: number }[];
  focusChecks: { dayIndex: number }[];
  planActivities: { dayIndex: number; module: string }[];
}): PlanRow[] {
  const span = Math.min(input.durationDays, input.dayIndex);
  const inWindow = (d: number) => d >= 1 && d <= span;
  const daysOf = (xs: { dayIndex: number }[]) => new Set(xs.map((x) => x.dayIndex).filter(inWindow));

  const sets: Record<ModuleId, Set<number>> = {
    tasks_routine: daysOf(input.entries.filter((e) => e.kind === "task")),
    spending_cadence: daysOf(input.transactions),
    sleep_rhythm: daysOf(input.checkIns),
    focus_15s: daysOf(input.focusChecks),
    breathing_20s: daysOf(input.planActivities.filter((a) => a.module === "breathing_20s")),
    voice_journal: daysOf(input.entries.filter((e) => e.source === "voice")),
  };

  return (input.activeModules as ModuleId[])
    .filter((m) => (MODULE_IDS as readonly string[]).includes(m))
    .map((m) => ({
      module: m,
      daysCounted: span,
      rate: span ? sets[m].size / span : null,
    }));
}
