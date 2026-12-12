import { jaccard, uniqueTokens } from "./text";

// مؤشرات مجمّعة فقط: لا تحتوي على نصوص أو مبالغ أو أسماء. تُحسب من النشاط الفعلي للمستخدم.
export type ReportInput = {
  checkIns: { dayIndex: number; sleep: number; pressure: number }[];
  entries: { dayIndex: number; text: string; kind: string; done: boolean; createdAt: Date }[];
  transactions: { dayIndex: number; kind: string }[];
};

export type GroupRow = {
  key: number;
  days: number; // عدد الأيام في هذه المجموعة
  itemsPerDay: number | null; // متوسط البنود المسجّلة في اليوم
  completion: number | null; // متوسط نسبة إنجاز المهام
};

export type Report = {
  checkInDays: number;
  activeDays: number;
  itemsTotal: number;
  itemsPerActiveDay: number | null;
  tasks: { total: number; done: number; rate: number | null };
  finance: { expenseCount: number; incomeCount: number; activeDays: number };
  repetition: { rate: number | null; repeated: number; compared: number };
  bySleep: GroupRow[]; // 3 جيد، 2 متوسط، 1 ضعيف (itemsPerDay: متوسط البنود، completion: إنجاز المهام)
  byPressure: GroupRow[]; // 1 منخفض، 2 متوسط، 3 مرتفع
};

function mean(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export function buildReport(d: ReportInput): Report {
  // البنود اليومية = ملاحظات + مهام + حركات مالية
  const itemsByDay = new Map<number, number>();
  const tasksByDay = new Map<number, { total: number; done: number }>();
  const bump = (day: number) => itemsByDay.set(day, (itemsByDay.get(day) ?? 0) + 1);

  for (const e of d.entries) {
    bump(e.dayIndex);
    if (e.kind === "task") {
      const t = tasksByDay.get(e.dayIndex) ?? { total: 0, done: 0 };
      t.total++;
      if (e.done) t.done++;
      tasksByDay.set(e.dayIndex, t);
    }
  }
  for (const t of d.transactions) bump(t.dayIndex);

  const activeDayList = [...itemsByDay.keys()];
  const itemsTotal = [...itemsByDay.values()].reduce((a, b) => a + b, 0);

  // مهام: الإجمالي وما أُنجز
  const allTasks = d.entries.filter((e) => e.kind === "task");
  const doneTasks = allTasks.filter((e) => e.done).length;

  // تكرار البنود: نسبة الملاحظات/المهام الشبيهة (>= 60%) بسابقتها، دون عرض أي نص
  const sorted = [...d.entries].sort((a, b) => a.dayIndex - b.dayIndex || a.createdAt.getTime() - b.createdAt.getTime());
  const seen: string[][] = [];
  let repeated = 0;
  for (const e of sorted) {
    const toks = uniqueTokens(e.text);
    if (seen.some((prev) => jaccard(toks, prev) >= 0.6)) repeated++;
    seen.push(toks);
  }
  const compared = Math.max(0, sorted.length - 1);

  // المقارنة حسب النوم وضغط العمل (على مستوى اليوم)
  const groupRows = (field: "sleep" | "pressure", keys: number[]): GroupRow[] =>
    keys.map((key) => {
      // أيام الفئة: الأيام المسجّلة بهذه القيمة (بما فيها الأيام التي لا نشاط فيها)
      const days = d.checkIns.filter((c) => c[field] === key);
      const itemCounts = days.map((c) => itemsByDay.get(c.dayIndex) ?? 0);
      const rates = days
        .map((c) => tasksByDay.get(c.dayIndex))
        .filter((t): t is { total: number; done: number } => !!t && t.total > 0)
        .map((t) => t.done / t.total);
      return { key, days: days.length, itemsPerDay: mean(itemCounts), completion: mean(rates) };
    });

  return {
    checkInDays: d.checkIns.length,
    activeDays: activeDayList.length,
    itemsTotal,
    itemsPerActiveDay: activeDayList.length ? itemsTotal / activeDayList.length : null,
    tasks: {
      total: allTasks.length,
      done: doneTasks,
      rate: allTasks.length ? doneTasks / allTasks.length : null,
    },
    finance: {
      expenseCount: d.transactions.filter((t) => t.kind === "expense").length,
      incomeCount: d.transactions.filter((t) => t.kind === "income").length,
      activeDays: new Set(d.transactions.map((t) => t.dayIndex)).size,
    },
    repetition: { rate: compared ? repeated / compared : null, repeated, compared },
    bySleep: groupRows("sleep", [3, 2, 1]),
    byPressure: groupRows("pressure", [1, 2, 3]),
  };
}
