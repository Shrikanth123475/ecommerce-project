import { Ionicons } from "@expo/vector-icons";
import { useState, type ComponentProps, type ReactNode } from "react";
import { type GestureResponderEvent, type LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";

// Chart building blocks for the admin dashboard (SVG). Colors follow the dataviz palette:
// categorical hues in a fixed order, one hue for magnitude, status colors only for status.

export const INK = {
  surface: "#FFFFFF",
  primary: "#191919",
  secondary: "#666666",
  grid: "#E7E7E7",
  axis: "#C2C2C2",
  border: "rgba(11,11,11,0.10)",
  good: "#006C10",
  critical: "#DC3C3D",
};

/** Categorical slots 1-6 in fixed order (validated adjacent-pair safe on white). */
export const SERIES = ["#257DE0", "#F47230", "#00B894", "#F2A600", "#EE7FAC", "#008A17"];
/** "Other" is a neutral gray, never a seventh hue. */
export const OTHER_GRAY = "#9C9C9C";
/** The single hue used for magnitude charts (series 1). */
export const PRIMARY_HUE = SERIES[0];
/** Lighter step of the same hue: the unfilled track behind a ranked bar. */
const TRACK = "#E6F0FB";

// ---------- number formatting ----------

export function fmtCount(v: number) {
  if (v >= 1_000_000) return `${trim(v / 1_000_000)}M`;
  if (v >= 1_000) return `${trim(v / 1_000)}K`;
  return String(Math.round(v));
}

/** Indian style: ₹1.2K, ₹3.4L (lakh), ₹1.1Cr (crore). */
export function fmtMoney(v: number) {
  const a = Math.abs(v);
  if (a >= 1e7) return `₹${trim(v / 1e7)}Cr`;
  if (a >= 1e5) return `₹${trim(v / 1e5)}L`;
  if (a >= 1e3) return `₹${trim(v / 1e3)}K`;
  return `₹${Math.round(v)}`;
}

const trim = (n: number) => n.toFixed(n >= 100 ? 0 : 1).replace(/\.0$/, "");

/** Round axis ticks: 0 and a few clean steps that cover the max. */
function niceTicks(max: number, integer = false, target = 4) {
  if (!(max > 0)) return [0, 1];
  const raw = max / target;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / pow;
  let step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
  if (integer) step = Math.max(1, Math.round(step)); // counts never get 0.5 ticks
  const ticks: number[] = [];
  for (let t = 0; t <= max + step * 0.999; t += step) ticks.push(Number(t.toFixed(6)));
  return ticks;
}

// ---------- shared pieces ----------

export function ChartCard({ title, subtitle, right, children, style }: { title: string; subtitle?: string; right?: ReactNode; children: ReactNode; style?: object }) {
  return (
    <View style={[styles.card, style]}>
      <View style={styles.cardHead}>
        <View style={styles.flex}>
          <Text style={styles.cardTitle}>{title}</Text>
          {subtitle ? <Text style={styles.cardSub}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

type KpiProps = {
  label: string;
  value: string;
  /** Percent change vs the previous period; null when there is nothing to compare with. */
  deltaPct: number | null;
  /** Is an increase good news? (false for cancellations) */
  upIsGood?: boolean;
  deltaNote: string;
  hero?: boolean;
  icon?: ComponentProps<typeof Ionicons>["name"];
};

export function KpiTile({ label, value, deltaPct, upIsGood = true, deltaNote, hero, icon }: KpiProps) {
  const flat = deltaPct === null || Math.abs(deltaPct) < 0.05;
  const up = (deltaPct ?? 0) > 0;
  const good = up === upIsGood;
  const color = flat ? INK.secondary : good ? INK.good : INK.critical;
  return (
    <View style={[styles.kpi, hero && styles.kpiHero]}>
      <View style={styles.kpiTop}>
        <Text style={styles.kpiLabel}>{label}</Text>
        {icon ? <Ionicons name={icon} size={16} color={INK.secondary} /> : null}
      </View>
      <Text style={[styles.kpiValue, hero && styles.kpiValueHero]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <View style={styles.kpiDelta}>
        {flat ? null : <Ionicons name={up ? "arrow-up" : "arrow-down"} size={13} color={color} />}
        <Text style={[styles.kpiDeltaText, { color }]}>
          {deltaPct === null ? "New" : flat ? "No change" : `${Math.abs(deltaPct).toFixed(1)}%`}
        </Text>
        <Text style={styles.kpiNote} numberOfLines={1}>
          {deltaNote}
        </Text>
      </View>
    </View>
  );
}

export function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <View style={styles.legend}>
      {items.map((i) => (
        <View key={i.name} style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: i.color }]} />
          <Text style={styles.legendText} numberOfLines={1}>
            {i.name}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ---------- interaction ----------

type Point = { label: string; short: string; value: number };

function useWidth() {
  const [w, setW] = useState(0);
  return { w, onLayout: (e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width)) };
}

/**
 * A see-through layer over the plot that turns a touch or mouse press into the nearest index.
 * It sits on top of the SVG so locationX is always relative to the chart.
 */
function Pointer({ onIndexAt, onEnd, children }: { onIndexAt: (x: number) => void; onEnd: () => void; children?: ReactNode }) {
  const handle = (e: GestureResponderEvent) => onIndexAt(e.nativeEvent.locationX);
  return (
    <View
      style={StyleSheet.absoluteFill}
      onStartShouldSetResponder={() => true}
      onResponderGrant={handle}
      onResponderMove={handle}
      onResponderRelease={onEnd}
      onResponderTerminate={onEnd}
      onResponderTerminationRequest={() => true}
    >
      {children}
    </View>
  );
}

const TOOLTIP_W = 150;

function Tooltip({ x, plotWidth, left, children }: { x: number; plotWidth: number; left: number; children: ReactNode }) {
  const clamped = Math.max(left, Math.min(x - TOOLTIP_W / 2, left + plotWidth - TOOLTIP_W));
  return (
    <View pointerEvents="none" style={[styles.tooltip, { left: clamped, width: TOOLTIP_W }]}>
      {children}
    </View>
  );
}

// ---------- axes ----------

const M = { left: 46, right: 12, top: 14, bottom: 24 };

function Axes({ w, h, ticks, top, format, xLabels }: { w: number; h: number; ticks: number[]; top: number; format: (v: number) => string; xLabels: { x: number; text: string; anchor?: "start" | "middle" | "end" }[] }) {
  const plotH = h - M.top - M.bottom;
  const y = (v: number) => M.top + plotH - (v / top) * plotH;
  return (
    <>
      {ticks.map((t) => (
        <G key={t} y={y(t)} w={w} label={format(t)} base={t === 0} />
      ))}
      {xLabels.map((l, i) => (
        <SvgText key={i} x={l.x} y={h - 6} fontSize={10} fill={INK.secondary} textAnchor={l.anchor ?? "middle"}>
          {l.text}
        </SvgText>
      ))}
    </>
  );
}

// A gridline with its tick label (hairline, recessive; the baseline is a step darker).
function G({ y, w, label, base }: { y: number; w: number; label: string; base: boolean }) {
  return (
    <>
      <Line x1={M.left} x2={w - M.right} y1={y} y2={y} stroke={base ? INK.axis : INK.grid} strokeWidth={1} />
      <SvgText x={M.left - 8} y={y + 3.5} fontSize={10} fill={INK.secondary} textAnchor="end">
        {label}
      </SvgText>
    </>
  );
}

/** Up to `max` evenly spread x labels, always including the first and the last point. */
function pickLabels(points: Point[], xAt: (i: number) => number, max: number) {
  const n = points.length;
  if (n === 0) return [];
  const step = Math.max(1, Math.ceil((n - 1) / (max - 1)));
  const idx: number[] = [];
  for (let i = 0; i < n; i += step) idx.push(i);
  if (idx[idx.length - 1] !== n - 1) {
    if (n - 1 - idx[idx.length - 1] < step * 0.95) idx[idx.length - 1] = n - 1;
    else idx.push(n - 1);
  }
  return idx.map((i) => ({ x: xAt(i), text: points[i].short, anchor: (i === 0 ? "start" : i === n - 1 ? "end" : "middle") as "start" | "middle" | "end" }));
}

// ---------- line / area chart (trend over time) ----------

export function LineChart({ data, format, height = 190, color = PRIMARY_HUE, integer = false, unit = "" }: { data: Point[]; format: (v: number) => string; height?: number; color?: string; integer?: boolean; unit?: string }) {
  const { w, onLayout } = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const n = data.length;
  const max = Math.max(0, ...data.map((d) => d.value));
  const ticks = niceTicks(max, integer);
  const top = ticks[ticks.length - 1];
  const plotW = Math.max(0, w - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const xAt = (i: number) => M.left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const yAt = (v: number) => M.top + plotH - (v / top) * plotH;

  const line = data.map((d, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(d.value).toFixed(1)}`).join(" ");
  const area = n ? `${line} L${xAt(n - 1).toFixed(1)},${yAt(0)} L${xAt(0).toFixed(1)},${yAt(0)} Z` : "";
  const nearest = (x: number) => (n <= 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((x - M.left) / plotW) * (n - 1)))));

  return (
    <View style={{ height }} onLayout={onLayout}>
      {w > 0 && n > 0 ? (
        <>
          <Svg width={w} height={height}>
            <Axes w={w} h={height} ticks={ticks} top={top} format={format} xLabels={pickLabels(data, xAt, 5)} />
            <Path d={area} fill={color} fillOpacity={0.1} />
            <Path d={line} stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" />
            {active === null ? (
              <>
                <Circle cx={xAt(n - 1)} cy={yAt(data[n - 1].value)} r={6} fill={INK.surface} />
                <Circle cx={xAt(n - 1)} cy={yAt(data[n - 1].value)} r={4} fill={color} />
              </>
            ) : (
              <>
                <Line x1={xAt(active)} x2={xAt(active)} y1={M.top} y2={yAt(0)} stroke={INK.axis} strokeWidth={1} />
                <Circle cx={xAt(active)} cy={yAt(data[active].value)} r={6} fill={INK.surface} />
                <Circle cx={xAt(active)} cy={yAt(data[active].value)} r={4} fill={color} />
              </>
            )}
          </Svg>
          <Pointer onIndexAt={(x) => setActive(nearest(x))} onEnd={() => setActive(null)}>
            {active !== null ? (
              <Tooltip x={xAt(active)} plotWidth={plotW} left={M.left}>
                <Text style={styles.ttValue}>{`${format(data[active].value)}${unit ? ` ${unit}` : ""}`}</Text>
                <Text style={styles.ttLabel}>{data[active].label}</Text>
              </Tooltip>
            ) : null}
          </Pointer>
        </>
      ) : null}
    </View>
  );
}

// ---------- column chart (comparing periods) ----------

function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`;
}

export function ColumnChart({ data, format, height = 190, color = PRIMARY_HUE, integer = false, unit = "" }: { data: Point[]; format: (v: number) => string; height?: number; color?: string; integer?: boolean; unit?: string }) {
  const { w, onLayout } = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const n = data.length;
  const max = Math.max(0, ...data.map((d) => d.value));
  const ticks = niceTicks(max, integer);
  const top = ticks[ticks.length - 1];
  const plotW = Math.max(0, w - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const slot = n ? plotW / n : 0;
  const barW = Math.min(24, slot * 0.62);
  const cx = (i: number) => M.left + slot * i + slot / 2;
  const yAt = (v: number) => M.top + plotH - (v / top) * plotH;
  const maxIdx = max > 0 ? data.findIndex((d) => d.value === max) : -1;
  const every = slot >= 22 ? 1 : 2; // every label while they fit side by side, otherwise every other one
  const xLabels = data.map((d, i) => ({ x: cx(i), text: d.short, i })).filter((l) => l.i % every === 0);

  return (
    <View style={{ height }} onLayout={onLayout}>
      {w > 0 && n > 0 ? (
        <>
          <Svg width={w} height={height}>
            <Axes w={w} h={height} ticks={ticks} top={top} format={format} xLabels={xLabels} />
            {data.map((d, i) => {
              const h = (d.value / top) * plotH;
              if (h <= 0) return null;
              const dim = active !== null && active !== i;
              return <Path key={i} d={roundedTop(cx(i) - barW / 2, yAt(d.value), barW, h, 4)} fill={color} fillOpacity={dim ? 0.45 : 1} />;
            })}
            {maxIdx >= 0 && active === null ? (
              <SvgText x={cx(maxIdx)} y={yAt(max) - 6} fontSize={10} fontWeight="700" fill={INK.primary} textAnchor="middle">
                {format(max)}
              </SvgText>
            ) : null}
          </Svg>
          <Pointer onIndexAt={(x) => setActive(Math.max(0, Math.min(n - 1, Math.floor((x - M.left) / slot))))} onEnd={() => setActive(null)}>
            {active !== null ? (
              <Tooltip x={cx(active)} plotWidth={plotW} left={M.left}>
                <Text style={styles.ttValue}>{`${format(data[active].value)}${unit ? ` ${unit}` : ""}`}</Text>
                <Text style={styles.ttLabel}>{data[active].label}</Text>
              </Tooltip>
            ) : null}
          </Pointer>
        </>
      ) : null}
    </View>
  );
}

// ---------- stacked columns (several series per period) ----------

export type StackSeries = { name: string; color: string; values: number[] };

export function StackedColumns({ months, series, height = 210 }: { months: { label: string; short: string }[]; series: StackSeries[]; height?: number }) {
  const { w, onLayout } = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const n = months.length;
  const totals = months.map((_, i) => series.reduce((s, x) => s + (x.values[i] ?? 0), 0));
  const max = Math.max(0, ...totals);
  const ticks = niceTicks(max, true);
  const top = ticks[ticks.length - 1];
  const plotW = Math.max(0, w - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const slot = n ? plotW / n : 0;
  const barW = Math.min(24, slot * 0.62);
  const cx = (i: number) => M.left + slot * i + slot / 2;
  const yAt = (v: number) => M.top + plotH - (v / top) * plotH;

  return (
    <View>
      <View style={{ height }} onLayout={onLayout}>
        {w > 0 && n > 0 ? (
          <>
            <Svg width={w} height={height}>
              <Axes w={w} h={height} ticks={ticks} top={top} format={fmtCount} xLabels={months.map((m, i) => ({ x: cx(i), text: m.short }))} />
              {months.map((_, i) => {
                let acc = 0;
                const dim = active !== null && active !== i;
                const live = series.filter((s) => (s.values[i] ?? 0) > 0);
                return live.map((s, k) => {
                  const v = s.values[i] ?? 0;
                  const y1 = yAt(acc + v);
                  const h = yAt(acc) - y1;
                  acc += v;
                  const isTop = k === live.length - 1;
                  return (
                    <Path
                      key={`${i}-${s.name}`}
                      // 2px of surface colour between touching segments: shave the top of every segment but the last
                      d={isTop ? roundedTop(cx(i) - barW / 2, y1, barW, h, 4) : `M${cx(i) - barW / 2},${y1 + 2} h${barW} v${Math.max(0, h - 2)} h${-barW} Z`}
                      fill={s.color}
                      fillOpacity={dim ? 0.45 : 1}
                    />
                  );
                });
              })}
            </Svg>
            <Pointer onIndexAt={(x) => setActive(Math.max(0, Math.min(n - 1, Math.floor((x - M.left) / slot))))} onEnd={() => setActive(null)}>
              {active !== null ? (
                <Tooltip x={cx(active)} plotWidth={plotW} left={M.left}>
                  <Text style={styles.ttLabel}>{months[active].label}</Text>
                  {series
                    .filter((s) => (s.values[active] ?? 0) > 0)
                    .map((s) => (
                      <View key={s.name} style={styles.ttRow}>
                        <View style={[styles.ttKey, { backgroundColor: s.color }]} />
                        <Text style={styles.ttName} numberOfLines={1}>
                          {s.name}
                        </Text>
                        <Text style={styles.ttRowValue}>{s.values[active]}</Text>
                      </View>
                    ))}
                  <Text style={[styles.ttValue, styles.ttTotal]}>{totals[active]} orders</Text>
                </Tooltip>
              ) : null}
            </Pointer>
          </>
        ) : null}
      </View>
      <Legend items={series.map((s) => ({ name: s.name, color: s.color }))} />
    </View>
  );
}

// ---------- ranked horizontal bars (compare parts, largest first) ----------

export function RankedBars({ rows, format, color = PRIMARY_HUE }: { rows: { label: string; value: number; note?: string }[]; format: (v: number) => string; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <Text style={styles.empty}>No data in this period.</Text>;
  return (
    <View style={styles.ranked}>
      {rows.map((r, i) => (
        <View key={`${r.label}-${i}`} accessible accessibilityLabel={`${r.label}, ${format(r.value)}${r.note ? `, ${r.note}` : ""}`}>
          <View style={styles.rankedHead}>
            <Text style={styles.rankedLabel} numberOfLines={1}>
              {r.label}
            </Text>
            <Text style={styles.rankedValue}>{format(r.value)}</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.max(2, (r.value / max) * 100)}%`, backgroundColor: color }]} />
          </View>
          {r.note ? <Text style={styles.rankedNote}>{r.note}</Text> : null}
        </View>
      ))}
    </View>
  );
}

// ---------- tall segmented bar (one whole split into a few parts) ----------

export type Segment = { name: string; value: number; color: string; icon: ComponentProps<typeof Ionicons>["name"] };

export function SegmentedBar({ segments }: { segments: Segment[] }) {
  const { w, onLayout } = useWidth();
  const parts = segments.filter((s) => s.value > 0);
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (total === 0) return <Text style={styles.empty}>No orders in this period.</Text>;
  return (
    <View>
      <View style={styles.segBar} onLayout={onLayout}>
        {parts.map((p) => {
          const share = (p.value / total) * 100;
          const px = (w * p.value) / total;
          return (
            <View key={p.name} style={[styles.seg, { flex: p.value, backgroundColor: p.color }]} accessible accessibilityLabel={`${p.name}, ${p.value} orders, ${share.toFixed(0)} percent`}>
              {px >= 52 ? <Text style={[styles.segText, { color: p.color === "#9C9C9C" || p.color === "#F2A600" ? "#0B0B0B" : "#FFFFFF" }]}>{share.toFixed(0)}%</Text> : null}
            </View>
          );
        })}
      </View>
      <View style={styles.segLegend}>
        {segments.map((s) => (
          <View key={s.name} style={styles.segRow}>
            <View style={[styles.swatch, { backgroundColor: s.color }]} />
            <Ionicons name={s.icon} size={14} color={INK.secondary} />
            <Text style={styles.segName}>{s.name}</Text>
            <Text style={styles.segCount}>{s.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { backgroundColor: INK.surface, borderRadius: 20, borderWidth: 1, borderColor: INK.border, padding: 16, gap: 12 },
  cardHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: "800", color: INK.primary },
  cardSub: { fontSize: 12, color: INK.secondary, marginTop: 2 },

  kpi: { backgroundColor: INK.surface, borderRadius: 20, borderWidth: 1, borderColor: INK.border, padding: 16, gap: 6, justifyContent: "space-between" },
  kpiHero: { backgroundColor: "#1C1C1E", borderColor: "#1C1C1E" },
  kpiTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  kpiLabel: { fontSize: 13, fontWeight: "600", color: INK.secondary },
  kpiValue: { fontSize: 26, fontWeight: "800", color: INK.primary },
  kpiValueHero: { fontSize: 48, color: "#FFFFFF", lineHeight: 54 },
  kpiDelta: { flexDirection: "row", alignItems: "center", gap: 4 },
  kpiDeltaText: { fontSize: 12, fontWeight: "800" },
  kpiNote: { fontSize: 12, color: INK.secondary, flexShrink: 1 },

  legend: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 6 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: 160 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  legendText: { fontSize: 12, color: INK.secondary },

  tooltip: { position: "absolute", top: 0, backgroundColor: INK.surface, borderRadius: 10, borderWidth: 1, borderColor: INK.border, paddingVertical: 8, paddingHorizontal: 10, gap: 2, shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  ttValue: { fontSize: 14, fontWeight: "800", color: INK.primary },
  ttLabel: { fontSize: 11, color: INK.secondary },
  ttRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  ttKey: { width: 10, height: 3, borderRadius: 2 },
  ttName: { flex: 1, fontSize: 11, color: INK.secondary },
  ttRowValue: { fontSize: 12, fontWeight: "700", color: INK.primary },
  ttTotal: { marginTop: 4, fontSize: 12 },

  ranked: { gap: 14 },
  rankedHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  rankedLabel: { flex: 1, fontSize: 13, fontWeight: "600", color: INK.primary },
  rankedValue: { fontSize: 13, fontWeight: "800", color: INK.primary },
  track: { height: 8, borderRadius: 4, backgroundColor: TRACK, marginTop: 6, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4 },
  rankedNote: { fontSize: 11, color: INK.secondary, marginTop: 4 },
  empty: { fontSize: 13, color: INK.secondary, paddingVertical: 12 },

  segBar: { flexDirection: "row", height: 28, gap: 2 },
  seg: { height: 28, borderRadius: 4, justifyContent: "center", paddingHorizontal: 8, overflow: "hidden" },
  segText: { fontSize: 12, fontWeight: "800" },
  segLegend: { marginTop: 14, gap: 10 },
  segRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  segName: { flex: 1, fontSize: 13, color: INK.primary },
  segCount: { fontSize: 13, fontWeight: "800", color: INK.primary },
});
