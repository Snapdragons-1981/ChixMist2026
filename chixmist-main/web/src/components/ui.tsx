"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Truck as TruckIcon } from "lucide-react";
import { classifyTHI, THI_CAUTION_MIN, THI_EXTREME_ABOVE, type ThiClass } from "@/lib/thi";
import { fmtNum, fmtTime } from "@/lib/format";
import type { Reading } from "@/lib/types";
import type { ZoneNow } from "@/lib/useTruckLive";

export type Metric = "thi" | "temp" | "humidity";
export const METRIC_LABEL: Record<Metric, string> = { thi: "THI", temp: "Temp (°C)", humidity: "Humidity (%)" };
const ZONE_COLORS = ["#60a5fa", "#f472b6", "#34d399", "#fbbf24", "#a78bfa", "#f87171"];

export function MetricToggle({
  value,
  onChange,
  labels = METRIC_LABEL,
}: {
  value: Metric;
  onChange: (m: Metric) => void;
  labels?: Record<Metric, string>;
}) {
  return (
    <div className="chart-tabs">
      {(Object.keys(labels) as Metric[]).map((m) => (
        <button key={m} onClick={() => onChange(m)} className={`chart-tab ${value === m ? "active" : ""}`}>
          {labels[m]}
        </button>
      ))}
    </div>
  );
}

export function StatusBadge({ status }: { status: ThiClass }) {
  return <span className={`badge badge-${status.toLowerCase()}`}>{status}</span>;
}

export function ClassPill({ cls }: { cls: ThiClass | string | null }) {
  const c = (cls === "Optimal" || cls === "Caution" || cls === "Extreme" ? cls : null) as ThiClass | null;
  if (!c) return <span className="text-xs text-muted">{cls ?? "—"}</span>;
  return <span className={`badge badge-${c.toLowerCase()}`}>{c}</span>;
}

export function StatCard({
  icon,
  label,
  value,
  sub,
  className = "",
}: {
  icon?: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`kpi-card ${className}`}>
      {icon && <div className="kpi-icon">{icon}</div>}
      <div className="kpi-body">
        <div className="kpi-label">{label}</div>
        <div className="kpi-big">{value}</div>
        {sub && <div className="kpi-sub">{sub}</div>}
      </div>
    </div>
  );
}

export function ThiLegend() {
  return (
    <div className="card flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-[11px]">
      <span className="font-semibold">THI Classification (Table 3):</span>
      <span className="legend-item">
        <i className="legend-dot dot-normal" /> Optimal (&lt; {THI_CAUTION_MIN})
      </span>
      <span className="legend-item">
        <i className="legend-dot dot-moderate" /> Caution ({THI_CAUTION_MIN} – {THI_EXTREME_ABOVE})
      </span>
      <span className="legend-item">
        <i className="legend-dot dot-severe" /> Extreme (&gt; {THI_EXTREME_ABOVE})
      </span>
    </div>
  );
}

function valueOf(r: Reading, m: Metric) {
  return m === "thi" ? r.thi : m === "temp" ? r.temperature_c : r.humidity_pct;
}

/** Per-zone line chart. Readings are averaged into time buckets so long ranges stay light. */
export function ThiChart({
  title,
  readings,
  metric,
  toolbar,
  height = 260,
}: {
  title: string;
  readings: Reading[];
  metric: Metric;
  toolbar?: React.ReactNode;
  height?: number;
}) {
  const { rows, zones } = useMemo(() => {
    if (!readings.length) return { rows: [], zones: [] as number[] };
    const first = new Date(readings[0]!.recorded_at).getTime();
    const last = new Date(readings[readings.length - 1]!.recorded_at).getTime();
    const bucket = Math.max(15_000, Math.ceil((last - first) / 240 / 15_000) * 15_000);
    const map = new Map<number, Record<string, number>>();
    const zoneSet = new Set<number>();
    for (const r of readings) {
      const t = Math.floor(new Date(r.recorded_at).getTime() / bucket) * bucket;
      zoneSet.add(r.zone);
      const row = map.get(t) ?? { t };
      const k = `z${r.zone}`;
      row[k] = (row[k] ?? 0) + valueOf(r, metric);
      row[`${k}n`] = (row[`${k}n`] ?? 0) + 1;
      map.set(t, row);
    }
    const out = Array.from(map.values())
      .sort((a, b) => a.t! - b.t!)
      .map((row) => {
        const clean: Record<string, number> = { t: row.t! };
        for (const z of zoneSet) {
          const n = row[`z${z}n`];
          if (n) clean[`z${z}`] = Math.round((row[`z${z}`]! / n) * 100) / 100;
        }
        return clean;
      });
    return { rows: out, zones: Array.from(zoneSet).sort((a, b) => a - b) };
  }, [readings, metric]);

  return (
    <div className="card p-5">
      <div className="card-header mb-4">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        {toolbar}
      </div>
      {rows.length === 0 ? (
        <div
          className="grid place-items-center rounded border border-dashed border-line text-xs text-muted"
          style={{ height }}
        >
          No data yet
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={rows} margin={{ top: 5, right: 10, bottom: 0, left: -15 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
            <XAxis
              dataKey="t"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(t) => fmtTime(new Date(t).toISOString())}
              stroke="var(--muted)"
              fontSize={11}
            />
            <YAxis stroke="var(--muted)" fontSize={11} domain={["auto", "auto"]} />
            <Tooltip
              contentStyle={{ background: "var(--panel)", border: "1px solid var(--line)", fontSize: 12, borderRadius: 8 }}
              labelFormatter={(t) => new Date(Number(t)).toLocaleString("en-PH")}
            />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {metric === "thi" && (
              <>
                <ReferenceLine y={THI_CAUTION_MIN} stroke="var(--warn)" strokeDasharray="4 4" />
                <ReferenceLine y={THI_EXTREME_ABOVE} stroke="var(--bad)" strokeDasharray="4 4" />
              </>
            )}
            {zones.map((z, i) => (
              <Line
                key={z}
                dataKey={`z${z}`}
                name={`Zone ${z}`}
                stroke={ZONE_COLORS[i % ZONE_COLORS.length]}
                dot={false}
                strokeWidth={1.8}
                connectNulls
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export function SensorTable({ title, zones }: { title: string; zones: ZoneNow[] }) {
  const any = zones.some((z) => z.reading);
  return (
    <div className="card overflow-hidden">
      <div className="card-header border-b border-line px-5 py-4">
        <h3 className="text-[15px] font-semibold">{title}</h3>
      </div>
      {!any ? (
        <div className="empty-state-small">No sensor data yet</div>
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Zone</th>
                <th>Temperature</th>
                <th>Humidity</th>
                <th>THI</th>
                <th>Status</th>
                <th>Last Reading</th>
              </tr>
            </thead>
            <tbody>
              {zones.map((z) => (
                <tr key={z.zone}>
                  <td className="font-medium">Zone {z.zone}</td>
                  <td>{fmtNum(z.reading?.temperature_c, 1, " °C")}</td>
                  <td>{fmtNum(z.reading?.humidity_pct, 1, " %")}</td>
                  <td className="font-semibold">{fmtNum(z.reading?.thi, 2)}</td>
                  <td>
                    {z.reporting && z.reading ? (
                      <ClassPill cls={classifyTHI(z.reading.thi)} />
                    ) : (
                      <span className="badge badge-muted">Offline</span>
                    )}
                  </td>
                  <td className="text-muted">{fmtTime(z.reading?.recorded_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function NoTruck({ isAdmin }: { isAdmin: boolean }) {
  return (
    <div className="card grid place-items-center px-6 py-20 text-center">
      <TruckIcon className="mb-3 size-10 text-amber-500" />
      <div className="text-base font-semibold">No truck assigned</div>
      <p className="mt-1 text-xs text-muted">
        {isAdmin ? "Add your first truck in Settings to start receiving data." : "Contact your administrator to assign a truck."}
      </p>
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div
        className={`card max-h-[90vh] w-full overflow-y-auto p-5 ${wide ? "max-w-3xl" : "max-w-lg"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
          <h3 className="text-[16px] font-semibold">{title}</h3>
          <button onClick={onClose} className="text-muted hover:text-fg" aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function useMetric(initial: Metric = "thi") {
  return useState<Metric>(initial);
}
