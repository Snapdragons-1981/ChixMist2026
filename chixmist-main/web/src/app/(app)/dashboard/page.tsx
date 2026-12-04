"use client";

import Link from "next/link";
import { Droplet, Route, Thermometer } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { MetricToggle, NoTruck, SensorTable, StatCard, StatusBadge, ThiChart, useMetric } from "@/components/ui";
import { fmtDateTime, fmtNum } from "@/lib/format";
import { THI_CAUTION_MIN, THI_EXTREME_ABOVE } from "@/lib/thi";
import { useTruckLive } from "@/lib/useTruckLive";
import { useDeviceStatus } from "@/lib/useDevice";
import { useCurrentTrip } from "@/lib/useCurrentTrip";
import { OnlinePill } from "@/components/DeviceControl";

export default function DashboardPage() {
  const { truck, driverName, isAdmin, loading } = useApp();
  const live = useTruckLive(truck?.id, truck?.zones ?? 4);
  const device = useDeviceStatus(truck?.id);
  const currentTrip = useCurrentTrip(truck?.id);
  const [metric, setMetric] = useMetric();

  if (loading) return <div className="text-xs text-muted">Loading?</div>;
  if (!truck) return <NoTruck isAdmin={isAdmin} />;

  const trip = currentTrip.trip;

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            {truck.code} <OnlinePill online={device.online} status={device.status} />
          </h2>
          <p className="text-[11px] text-muted">
            Driver: {driverName(truck.driver_id)} ? {live.reportingCount}/{live.zoneCount} zones reporting
            {live.misting && <span className="ml-2 font-medium text-info">? Misting ON</span>}
          </p>
        </div>
        <StatusBadge status={live.status} />
      </div>

      <div className="card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Route className="size-4 text-muted" />
            <h3 className="text-sm font-semibold">Current Trip</h3>
            {trip && <span className="badge badge-info">In Progress</span>}
          </div>
          <Link href="/trips" className="btn">View Trips</Link>
        </div>
        {currentTrip.loading ? (
          <div className="text-xs text-muted">Loading trip?</div>
        ) : !trip ? (
          <div className="text-xs text-muted">No active trip for this truck.</div>
        ) : (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-3 lg:grid-cols-6">
            {[
              ["Driver", driverName(trip.driver_id)],
              ["Start", fmtDateTime(trip.start_time)],
              ["Departure", trip.departure_point || "?"],
              ["Destination", trip.destination || "?"],
              ["Chickens", trip.num_chickens ?? "?"],
              ["Dep. weight", fmtNum(trip.departure_weight_kg, 0, " kg")],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-[10px] uppercase tracking-wide text-muted">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <div className="kpi-row">
        <StatCard
          icon={<Thermometer className="size-7 text-muted" />}
          label="THI (Temperature-Humidity Index)"
          value={fmtNum(live.avgThi, 2)}
          sub={
            <>
              <div>{live.avgThi === null ? "No data" : `Average of ${live.reportingCount} zone(s)`}</div>
              <div className="kpi-legend">
                <span className="legend-item">
                  <span className="legend-dot dot-normal" /> &lt; {THI_CAUTION_MIN} Normal
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-moderate" /> {THI_CAUTION_MIN}?{THI_EXTREME_ABOVE} Moderate
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-high" /> {THI_EXTREME_ABOVE + 1}?{THI_EXTREME_ABOVE + 3} High
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-severe" /> &gt; {THI_EXTREME_ABOVE + 3} Severe
                </span>
              </div>
              <div className="kpi-threshold">
                Threshold: <strong>{THI_CAUTION_MIN}</strong>
              </div>
            </>
          }
        />
        <StatCard
          icon={<Thermometer className="size-7 text-muted" />}
          label="Temperature"
          value={fmtNum(live.avgTemp, 1, " ?C")}
        />
        <StatCard
          icon={<Droplet className="size-7 text-muted" />}
          label="Humidity"
          value={fmtNum(live.avgHumidity, 1, " %")}
        />
      </div>

      <ThiChart
        title={`THI Monitoring Over Time ? ${truck.code}`}
        readings={live.readings}
        metric={metric}
        toolbar={<MetricToggle value={metric} onChange={setMetric} />}
      />

      <SensorTable title={`Sensor Table ? ${truck.code}`} zones={live.zones} />
    </>
  );
}
