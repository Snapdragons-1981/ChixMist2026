"use client";

import { useApp } from "@/components/AppProvider";
import { NoTruck, StatCard } from "@/components/ui";
import { fmtNum, fmtTime } from "@/lib/format";
import { THI_CAUTION_MIN, ZONE_STALE_S } from "@/lib/thi";
import { useDeviceStatus } from "@/lib/useDevice";
import { useTruckLive } from "@/lib/useTruckLive";
import { OnlinePill } from "@/components/DeviceControl";

function ageText(recordedAt: string | undefined, now: number) {
  if (!recordedAt) return "No data";
  const sec = Math.max(0, Math.floor((now - new Date(recordedAt).getTime()) / 1000));
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s ago`;
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m ago`;
}

function statusBadge(reporting: boolean, hasReading: boolean) {
  if (!hasReading) return <span className="badge badge-muted">No Data</span>;
  if (reporting) return <span className="badge badge-optimal">Healthy</span>;
  return <span className="badge badge-bad">Stale / Offline</span>;
}

export default function SensorHealthPage() {
  const { truck, isAdmin, loading } = useApp();
  const live = useTruckLive(truck?.id, truck?.zones ?? 4);
  const device = useDeviceStatus(truck?.id);
  const now = Date.now();

  if (loading) return <div className="text-xs text-muted">Loading…</div>;
  if (!truck) return <NoTruck isAdmin={isAdmin} />;

  const staleZones = live.zones.filter((z) => z.reading && !z.reporting).length;
  const noDataZones = live.zones.filter((z) => !z.reading).length;
  const healthyZones = live.zones.filter((z) => z.reporting).length;

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            {truck.code} <OnlinePill online={device.online} status={device.status} />
          </h2>
          <p className="text-[11px] text-muted">
            Sensor reporting health for {live.zoneCount} zone(s). A zone is stale when no reading is received for {ZONE_STALE_S}s.
          </p>
        </div>
      </div>

      <div className="kpi-row">
        <StatCard label="Healthy Zones" value={healthyZones} sub={`Reporting within ${ZONE_STALE_S}s`} />
        <StatCard label="Stale / Offline Zones" value={staleZones} sub="Has data but not reporting" />
        <StatCard label="No Data Zones" value={noDataZones} sub="No reading received yet" />
        <StatCard
          label="Controller Signal"
          value={device.status?.signal == null ? "—" : `${device.status.signal}/31`}
          sub={device.status?.last_seen_at ? `Last check-in ${fmtTime(device.status.last_seen_at)}` : "No check-in yet"}
        />
      </div>

      <div className="card overflow-hidden">
        <div className="card-header border-b border-line px-5 py-4">
          <div>
            <h3 className="text-[15px] font-semibold">Sensor Health Table — {truck.code}</h3>
            <p className="text-[11px] text-muted">Based on latest zone readings, reporting freshness, and controller connectivity.</p>
          </div>
        </div>
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Zone</th>
                <th>Health</th>
                <th>Last Reading</th>
                <th>Age</th>
                <th>Temperature</th>
                <th>Humidity</th>
                <th>THI</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {live.zones.map((z) => {
                const age = ageText(z.reading?.recorded_at, now);
                const thi = z.reading?.thi;
                const note = !z.reading
                  ? "No sensor data received"
                  : !z.reporting
                    ? `No reading for over ${ZONE_STALE_S}s`
                    : thi != null && thi >= THI_CAUTION_MIN
                      ? "Reporting, but THI is at caution/extreme level"
                      : "Reporting normally";
                return (
                  <tr key={z.zone}>
                    <td className="font-medium">Zone {z.zone}</td>
                    <td>{statusBadge(z.reporting, !!z.reading)}</td>
                    <td className="text-muted">{fmtTime(z.reading?.recorded_at)}</td>
                    <td>{age}</td>
                    <td>{fmtNum(z.reading?.temperature_c, 1, " °C")}</td>
                    <td>{fmtNum(z.reading?.humidity_pct, 1, " %")}</td>
                    <td className="font-semibold">{fmtNum(z.reading?.thi, 2)}</td>
                    <td className="text-xs text-muted">{note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
