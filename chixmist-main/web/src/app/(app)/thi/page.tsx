"use client";

import { useState } from "react";
import { Droplet } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { MetricToggle, NoTruck, SensorTable, StatCard, ThiChart, type Metric } from "@/components/ui";
import { fmtNum, fmtTime } from "@/lib/format";
import { THI_CAUTION_MIN, THI_EXTREME_ABOVE } from "@/lib/thi";
import { useTruckLive } from "@/lib/useTruckLive";

const RANGES = [
  { h: 1, label: "1h" },
  { h: 6, label: "6h" },
  { h: 24, label: "24h" },
];

export default function ThiPage() {
  const { truck, isAdmin, loading } = useApp();
  const [hours, setHours] = useState(6);
  const live = useTruckLive(truck?.id, truck?.zones ?? 4, hours);
  const [metric, setMetric] = useState<Metric>("thi");

  if (loading) return <div className="text-xs text-muted">Loading…</div>;
  if (!truck) return <NoTruck isAdmin={isAdmin} />;

  const hotOrExtreme = live.zones.filter((z) => z.reporting && z.thiClass && z.thiClass !== "Optimal").length;
  const mist = live.lastMist;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{truck.code}</h2>
          <p className="text-[11px] text-muted">
            {live.reportingCount}/{live.zoneCount} zones reporting
          </p>
        </div>
        <MetricToggle
          value={metric}
          onChange={setMetric}
          labels={{ thi: "THI", temp: "Temperature", humidity: "Humidity" }}
        />
      </div>

      <div className="kpi-row">
        <StatCard label="Average THI" value={fmtNum(live.avgThi, 2)} />
        <StatCard label="Highest THI Recorded" value={fmtNum(live.highestThi, 2)} sub={`Last ${hours} hour(s)`} />
        <StatCard
          label="Zones in Caution/Extreme"
          value={hotOrExtreme}
          sub={`of ${live.reportingCount} reporting zones`}
        />
      </div>

      <div className="card space-y-3 p-4">
        <div>
          <h3 className="text-xs font-semibold">THI Classification (Table 3 — Section 3.2.3)</h3>
          <p className="mt-1 text-[11px] text-muted">
            The system computes the Temperature-Humidity Index (THI) using temperature and humidity values collected
            by the sensors. THI serves as the primary basis for determining poultry heat-stress conditions during
            transportation.
          </p>
          <code className="mt-2 block text-[11px] text-muted">THI = Tdb − [(0.31 − 0.31 × RH)(Tdb − 14.4)]</code>
        </div>
        <div className="grid gap-2 md:grid-cols-3">
          <div className="rounded-md border border-ok/40 bg-ok/10 p-3 text-[11px]">
            <div className="flex items-center gap-1.5 font-semibold text-ok">
              <i className="size-2 rounded-full bg-ok" /> Optimal (&lt; {THI_CAUTION_MIN})
            </div>
            <p className="mt-1 text-ok/90">Thermoneutral and generally safe environmental condition for poultry.</p>
          </div>
          <div className="rounded-md border border-warn/40 bg-warn/10 p-3 text-[11px]">
            <div className="flex items-center gap-1.5 font-semibold text-warn">
              <i className="size-2 rounded-full bg-warn" /> Caution ({THI_CAUTION_MIN} – {THI_EXTREME_ABOVE})
            </div>
            <p className="mt-1 text-warn/90">
              Increasing environmental heat stress. <b>Trigger range for misting intervention.</b>
            </p>
          </div>
          <div className="rounded-md border border-bad/40 bg-bad/10 p-3 text-[11px]">
            <div className="flex items-center gap-1.5 font-semibold text-bad">
              <i className="size-2 rounded-full bg-bad" /> Extreme (&gt; {THI_EXTREME_ABOVE})
            </div>
            <p className="mt-1 text-bad/90">
              Severe heat-stress conditions requiring immediate environmental intervention.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-md border border-line bg-panel-2 px-3 py-2 text-[11px]">
          <Droplet className="size-4 text-sky-400" />
          <span className="font-medium">Misting/Intervention Status:</span>
          {live.misting ? (
            <span className="font-semibold text-info">ON — since {fmtTime(mist?.recorded_at)}</span>
          ) : (
            <span className="text-ok">
              OFF — {live.status === "Optimal" ? "Conditions optimal" : `Status ${live.status}`}
              {mist && ` · last run ended ${fmtTime(mist.recorded_at)}`}
            </span>
          )}
        </div>
      </div>

      <ThiChart
        title={`THI Monitoring Over Time — ${truck.code}`}
        readings={live.readings}
        metric={metric}
        toolbar={
          <div className="flex gap-1">
            {RANGES.map((r) => (
              <button
                key={r.h}
                onClick={() => setHours(r.h)}
                className={`rounded px-2 py-0.5 text-[11px] ${hours === r.h ? "bg-panel-2 font-semibold" : "text-muted"}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        }
      />

      <SensorTable title={`Sensor Table — ${truck.code}`} zones={live.zones} />
    </>
  );
}
