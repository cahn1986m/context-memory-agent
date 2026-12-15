// رسم يومي بسيط (SVG بلا مكتبات): يظلّل أول أسبوعين (المرجع) وآخر 7 أيام،
// ويرسم خطاً متقطعاً لمتوسط كل فترة حتى يرى الطبيب التغيّر بنظرة.

type Win = [number, number];

const W = 600;
const H = 150;
const PAD_L = 34;
const PAD_R = 8;
const PAD_T = 18;
const PAD_B = 22;

const C_BASE_BG = "#e1ece6"; // sage-100
const C_RECENT_BG = "#fef3c7"; // amber-100
const C_BASE = "#6b9484"; // sage-500
const C_RECENT = "#d97706"; // amber-600
const C_MID = "#a8a29e"; // stone-400
const C_AXIS = "#78716c"; // stone-500

export function TrendChart({
  title,
  values,
  days,
  baseWin,
  recentWin,
  showWindows,
  mode,
  legendBase,
  legendRecent,
  legendAvg,
  dayLabel,
  percent = false,
}: {
  title: string;
  /** قيمة لكل يوم من 1 إلى days (null = لا بيانات ذلك اليوم) */
  values: (number | null)[];
  days: number;
  baseWin: Win;
  recentWin: Win;
  /** إظهار تظليل الفترتين وخطي المتوسط (فقط عندما يكون المرجع جاهزاً) */
  showWindows: boolean;
  mode: "bar" | "dot";
  legendBase: string;
  legendRecent: string;
  legendAvg: string;
  dayLabel: string;
  /** القيم نسب مئوية: محور من 0 إلى 100 وأرقام صحيحة مع % */
  percent?: boolean;
}) {
  const n = Math.max(days, 1);
  const known = values.filter((v): v is number => v !== null);
  if (!known.length) return null;

  // المحور العمودي: الأعمدة تبدأ من الصفر، والنقاط حول مداها الفعلي
  let lo = mode === "bar" ? 0 : Math.min(...known);
  let hi = percent ? 100 : Math.max(...known);
  if (mode === "dot") {
    const pad = Math.max(10, (hi - lo) * 0.15);
    lo = Math.max(0, lo - pad);
    hi = hi + pad;
  }
  if (hi === lo) hi = lo + 1;

  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const step = plotW / n;
  const xOf = (day: number) => PAD_L + (day - 1) * step;
  const yOf = (v: number) => PAD_T + plotH - ((v - lo) / (hi - lo)) * plotH;
  const inW = (day: number, w: Win) => day >= w[0] && day <= w[1];
  const colorOf = (day: number) =>
    !showWindows ? C_BASE : inW(day, baseWin) ? C_BASE : inW(day, recentWin) ? C_RECENT : C_MID;

  const avgIn = (w: Win) => {
    const xs = values.slice(w[0] - 1, w[1]).filter((v): v is number => v !== null);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const baseAvg = showWindows ? avgIn(baseWin) : null;
  const recentAvg = showWindows ? avgIn(recentWin) : null;
  const fmt = (v: number) => (percent ? `${Math.round(v)}%` : hi >= 100 ? String(Math.round(v)) : v.toFixed(1));

  const ticks = [1, 7, 14, 21, n].filter((d, i, a) => d <= n && a.indexOf(d) === i);

  return (
    <figure className="space-y-2" dir="ltr">
      <figcaption className="text-sm text-ink">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={title}>
        {showWindows && (
          <>
            <rect x={xOf(baseWin[0])} y={PAD_T} width={step * (baseWin[1] - baseWin[0] + 1)} height={plotH} fill={C_BASE_BG} />
            <rect
              x={xOf(recentWin[0])}
              y={PAD_T}
              width={step * (recentWin[1] - recentWin[0] + 1)}
              height={plotH}
              fill={C_RECENT_BG}
            />
          </>
        )}
        {/* المحور */}
        <line x1={PAD_L} y1={PAD_T + plotH} x2={W - PAD_R} y2={PAD_T + plotH} stroke={C_AXIS} strokeWidth={1} />
        <text x={PAD_L - 4} y={PAD_T + 4} fontSize={10} fill={C_AXIS} textAnchor="end">
          {fmt(hi)}
        </text>
        <text x={PAD_L - 4} y={PAD_T + plotH} fontSize={10} fill={C_AXIS} textAnchor="end">
          {fmt(lo)}
        </text>
        {ticks.map((d) => (
          <text key={d} x={xOf(d) + step / 2} y={H - 6} fontSize={10} fill={C_AXIS} textAnchor="middle">
            {d}
          </text>
        ))}
        <text x={PAD_L} y={H - 6} fontSize={10} fill={C_AXIS} textAnchor="end" dx={-4}>
          {dayLabel}
        </text>

        {/* القيم اليومية */}
        {values.map((v, i) => {
          const day = i + 1;
          if (v === null) return null;
          const cx = xOf(day) + step / 2;
          if (mode === "bar") {
            const y = yOf(v);
            return (
              <rect
                key={day}
                x={xOf(day) + step * 0.15}
                y={y}
                width={step * 0.7}
                height={Math.max(0, PAD_T + plotH - y)}
                fill={colorOf(day)}
                rx={1.5}
              />
            );
          }
          return <circle key={day} cx={cx} cy={yOf(v)} r={3.2} fill={colorOf(day)} />;
        })}

        {/* متوسط كل فترة */}
        {baseAvg !== null && (
          <line
            x1={xOf(baseWin[0])}
            x2={xOf(baseWin[1]) + step}
            y1={yOf(baseAvg)}
            y2={yOf(baseAvg)}
            stroke={C_BASE}
            strokeWidth={2}
            strokeDasharray="5 4"
          />
        )}
        {recentAvg !== null && (
          <line
            x1={xOf(recentWin[0])}
            x2={xOf(recentWin[1]) + step}
            y1={yOf(recentAvg)}
            y2={yOf(recentAvg)}
            stroke={C_RECENT}
            strokeWidth={2}
            strokeDasharray="5 4"
          />
        )}
      </svg>
      {showWindows && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: C_BASE }} />
            {legendBase}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: C_RECENT }} />
            {legendRecent}
          </span>
          <span>{legendAvg}</span>
        </div>
      )}
    </figure>
  );
}
