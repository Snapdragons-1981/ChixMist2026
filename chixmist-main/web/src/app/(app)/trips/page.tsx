"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Plus } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Modal, MetricToggle, NoTruck, StatCard, ThiChart, type Metric } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { downloadCsv, fmtDateTime, fmtNum } from "@/lib/format";
import { useTruckLive } from "@/lib/useTruckLive";
import type { EventRow, Reading, Trip, TripStatus } from "@/lib/types";
import { THI_CAUTION_MIN } from "@/lib/thi";

const STATUS_LABEL: Record<TripStatus, string> = {
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};
const STATUS_BADGE: Record<TripStatus, string> = {
  in_progress: "badge-info",
  completed: "badge-optimal",
  cancelled: "badge-caution",
};

function StatusPill({ s }: { s: TripStatus }) {
  return <span className={`badge ${STATUS_BADGE[s]}`}>{STATUS_LABEL[s]}</span>;
}

/** datetime-local value <-> ISO helpers */
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

export default function TripsPage() {
  const { truck, isAdmin, isStaff, loading, driverName, profiles, me } = useApp();
  const live = useTruckLive(truck?.id, truck?.zones ?? 4, 1);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [status, setStatus] = useState<"all" | TripStatus>("all");
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<Trip | null>(null);

  const load = useCallback(async () => {
    if (!truck) return;
    const { data } = await supabaseBrowser()
      .from("trips")
      .select("*")
      .eq("truck_id", truck.id)
      .order("start_time", { ascending: false })
      .limit(500);
    setTrips((data as Trip[]) ?? []);
  }, [truck]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const today = new Date().toDateString();
    return {
      today: trips.filter((t) => new Date(t.start_time).toDateString() === today).length,
      inProgress: trips.filter((t) => t.status === "in_progress").length,
      completed: trips.filter((t) => t.status === "completed").length,
    };
  }, [trips]);

  if (loading) return <div className="text-xs text-muted">Loading…</div>;
  if (!truck) return <NoTruck isAdmin={isAdmin} />;

  const shown = status === "all" ? trips : trips.filter((t) => t.status === status);

  const exportCsv = () =>
    downloadCsv(
      `chixmist-trips-${truck.code}-${new Date().toISOString().slice(0, 10)}.csv`,
      shown.map((t) => ({
        truck: truck.code,
        driver: driverName(t.driver_id),
        start_time: t.start_time,
        end_time: t.end_time ?? "",
        departure_point: t.departure_point ?? "",
        destination: t.destination ?? "",
        number_of_chickens: t.num_chickens ?? "",
        departure_weight_kg: t.departure_weight_kg ?? "",
        arrival_weight_kg: t.arrival_weight_kg ?? "",
        weight_loss_pct:
          t.departure_weight_kg && t.arrival_weight_kg
            ? (((t.departure_weight_kg - t.arrival_weight_kg) / t.departure_weight_kg) * 100).toFixed(2)
            : "",
        created_by: driverName(t.created_by),
        status: STATUS_LABEL[t.status],
        notes: t.notes ?? "",
      })),
    );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Trips — {truck.code}</h2>
          <p className="text-[11px] text-muted">Driver: {driverName(truck.driver_id)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="filter-select"
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            aria-label="Filter by status"
          >
            <option value="all">All Status</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <button className="btn" onClick={exportCsv} disabled={!shown.length}>
            <Download className="size-3.5" /> Export Data
          </button>
          {isStaff && (
            <button className="btn-primary" onClick={() => setAdding(true)}>
              <Plus className="size-3.5" /> Add New Trip
            </button>
          )}
        </div>
      </div>

      <div className="kpi-row">
        <StatCard label="Trips Today" value={stats.today} />
        <StatCard label="In Progress" value={stats.inProgress} />
        <StatCard label="Completed" value={stats.completed} />
        <StatCard label="Zones Reporting" value={live.reportingCount} />
      </div>

      <p className="text-[11px] text-muted">Click any row to view trip details.</p>

      <div className="card overflow-hidden">
        <div className="table-wrapper">
          <table className="data-table min-w-[900px]">
            <thead>
            <tr>
              <th className="th">Start Time</th>
              <th className="th">End Time</th>
              <th className="th">Departure Point</th>
              <th className="th">Destination</th>
              <th className="th">Number of Chickens</th>
              <th className="th">Dep. Weight</th>
              <th className="th">Arr. Weight</th>
              <th className="th">Created By</th>
              <th className="th">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.length === 0 && (
              <tr>
                <td colSpan={9} className="td py-10 text-center text-xs text-muted">
                  No trips yet
                </td>
              </tr>
            )}
            {shown.map((t) => (
              <tr key={t.id} className="cursor-pointer hover:bg-panel-2" onClick={() => setSelected(t)}>
                <td className="td">{fmtDateTime(t.start_time)}</td>
                <td className="td">{fmtDateTime(t.end_time)}</td>
                <td className="td">{t.departure_point || "—"}</td>
                <td className="td">{t.destination || "—"}</td>
                <td className="td">{t.num_chickens ?? "—"}</td>
                <td className="td">{fmtNum(t.departure_weight_kg, 0, " kg")}</td>
                <td className="td">{fmtNum(t.arrival_weight_kg, 0, " kg")}</td>
                <td className="td">{driverName(t.created_by)}</td>
                <td className="td">
                  <StatusPill s={t.status} />
                </td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </div>

      {adding && (
        <TripForm
          title="Add New Trip"
          initial={{ driver_id: truck.driver_id, start_time: new Date().toISOString(), status: "in_progress" }}
          drivers={Object.values(profiles).filter((p) => p.role === "driver")}
          onClose={() => setAdding(false)}
          onSave={async (v) => {
            const { error } = await supabaseBrowser()
              .from("trips")
              .insert({ ...v, truck_id: truck.id, created_by: me?.id ?? null });
            if (error) return error.message;
            setAdding(false);
            load();
            return null;
          }}
        />
      )}

      {selected && (
        <TripDetails
          trip={selected}
          truckCode={truck.code}
          canEdit={isStaff}
          onClose={() => setSelected(null)}
          onChanged={() => {
            setSelected(null);
            load();
          }}
        />
      )}
    </>
  );
}

type TripInput = Partial<Omit<Trip, "id" | "truck_id" | "created_at" | "created_by">>;

function TripForm({
  title,
  initial,
  drivers,
  onClose,
  onSave,
}: {
  title: string;
  initial: TripInput;
  drivers: { id: string; full_name: string | null; email: string | null }[];
  onClose: () => void;
  onSave: (v: TripInput) => Promise<string | null>;
}) {
  const [f, setF] = useState({
    driver_id: initial.driver_id ?? "",
    start_time: toLocalInput(initial.start_time ?? null),
    end_time: toLocalInput(initial.end_time ?? null),
    departure_point: initial.departure_point ?? "",
    destination: initial.destination ?? "",
    num_chickens: initial.num_chickens?.toString() ?? "",
    departure_weight_kg: initial.departure_weight_kg?.toString() ?? "",
    arrival_weight_kg: initial.arrival_weight_kg?.toString() ?? "",
    status: (initial.status ?? "in_progress") as TripStatus,
    notes: initial.notes ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const err = await onSave({
      driver_id: f.driver_id || null,
      start_time: fromLocalInput(f.start_time) ?? new Date().toISOString(),
      end_time: fromLocalInput(f.end_time),
      departure_point: f.departure_point || null,
      destination: f.destination || null,
      num_chickens: numOrNull(f.num_chickens),
      departure_weight_kg: numOrNull(f.departure_weight_kg),
      arrival_weight_kg: numOrNull(f.arrival_weight_kg),
      status: f.status,
      notes: f.notes || null,
    });
    setSaving(false);
    setError(err);
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Driver</label>
          <select className="input" value={f.driver_id} onChange={set("driver_id")}>
            <option value="">— None —</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name || d.email}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Start time</label>
          <input type="datetime-local" className="input" value={f.start_time} onChange={set("start_time")} required />
        </div>
        <div>
          <label className="label">End time</label>
          <input type="datetime-local" className="input" value={f.end_time} onChange={set("end_time")} />
        </div>
        <div>
          <label className="label">Departure point</label>
          <input className="input" value={f.departure_point} onChange={set("departure_point")} placeholder="e.g. Farm, Manolo Fortich" />
        </div>
        <div>
          <label className="label">Destination</label>
          <input className="input" value={f.destination} onChange={set("destination")} placeholder="e.g. Triple C Dressing Plant" />
        </div>
        <div>
          <label className="label">Number of chickens</label>
          <input type="number" min={0} className="input" value={f.num_chickens} onChange={set("num_chickens")} />
        </div>
        <div>
          <label className="label">Status</label>
          <select className="input" value={f.status} onChange={set("status")}>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div>
          <label className="label">Departure weight (kg)</label>
          <input type="number" step="0.01" min={0} className="input" value={f.departure_weight_kg} onChange={set("departure_weight_kg")} />
        </div>
        <div>
          <label className="label">Arrival weight (kg)</label>
          <input type="number" step="0.01" min={0} className="input" value={f.arrival_weight_kg} onChange={set("arrival_weight_kg")} />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Notes</label>
          <textarea className="input" rows={2} value={f.notes} onChange={set("notes")} />
        </div>
        {error && <p className="text-xs text-bad sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={saving}>
            {saving ? "Saving…" : "Save Trip"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function TripDetails({
  trip,
  truckCode,
  canEdit,
  onClose,
  onChanged,
}: {
  trip: Trip;
  truckCode: string;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { driverName, profiles } = useApp();
  const [readings, setReadings] = useState<Reading[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [metric, setMetric] = useState<Metric>("thi");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const supabase = supabaseBrowser();
    const end = trip.end_time ?? new Date().toISOString();
    (async () => {
      const [{ data: r }, { data: e }] = await Promise.all([
        supabase
          .from("readings")
          .select("id, truck_id, trip_id, zone, temperature_c, humidity_pct, thi, thi_class, recorded_at")
          .eq("truck_id", trip.truck_id)
          .gte("recorded_at", trip.start_time)
          .lte("recorded_at", end)
          .order("recorded_at")
          .limit(10000),
        supabase
          .from("events")
          .select("*")
          .eq("truck_id", trip.truck_id)
          .gte("recorded_at", trip.start_time)
          .lte("recorded_at", end)
          .order("recorded_at"),
      ]);
      setReadings((r as Reading[]) ?? []);
      setEvents((e as EventRow[]) ?? []);
    })();
  }, [trip]);

  const mistRuns = events.filter((e) => e.type === "mist" && e.payload?.action === "start").length;
  const mistSeconds = events
    .filter((e) => e.type === "mist" && e.payload?.action === "end")
    .reduce((s, e) => s + (Number(e.payload?.duration_s) || 0), 0);
  const extremeAlerts = events.filter((e) => e.type === "warning" && e.level === "Extreme").length;
  const maxThi = readings.length ? Math.max(...readings.map((r) => r.thi)) : null;
  const avgThi = readings.length ? readings.reduce((s, r) => s + r.thi, 0) / readings.length : null;
  const hotShare = readings.length ? (readings.filter((r) => r.thi >= THI_CAUTION_MIN).length / readings.length) * 100 : null;
  const loss =
    trip.departure_weight_kg && trip.arrival_weight_kg
      ? ((trip.departure_weight_kg - trip.arrival_weight_kg) / trip.departure_weight_kg) * 100
      : null;

  const update = async (patch: Partial<Trip>) => {
    const { error } = await supabaseBrowser().from("trips").update(patch).eq("id", trip.id);
    if (error) return error.message;
    onChanged();
    return null;
  };

  if (editing) {
    return (
      <TripForm
        title="Edit Trip"
        initial={trip}
        drivers={Object.values(profiles).filter((p) => p.role === "driver")}
        onClose={() => setEditing(false)}
        onSave={(v) => update(v as Partial<Trip>)}
      />
    );
  }

  return (
    <Modal title={`Trip details — ${truckCode}`} onClose={onClose} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <StatusPill s={trip.status} />
          <span className="text-muted">
            {fmtDateTime(trip.start_time)} → {fmtDateTime(trip.end_time)}
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-3">
          {[
            ["Driver", driverName(trip.driver_id)],
            ["Departure point", trip.departure_point || "—"],
            ["Destination", trip.destination || "—"],
            ["Number of chickens", trip.num_chickens ?? "—"],
            ["Departure weight", fmtNum(trip.departure_weight_kg, 2, " kg")],
            ["Arrival weight", fmtNum(trip.arrival_weight_kg, 2, " kg")],
            ["Weight loss", loss === null ? "—" : `${loss.toFixed(2)} %`],
            ["Created by", driverName(trip.created_by)],
            ["Notes", trip.notes || "—"],
          ].map(([k, v]) => (
            <div key={k as string}>
              <dt className="text-[10px] uppercase tracking-wide text-muted">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <StatCard label="Avg THI" value={fmtNum(avgThi, 2)} />
          <StatCard label="Max THI" value={fmtNum(maxThi, 2)} />
          <StatCard label="Time ≥ 26 THI" value={hotShare === null ? "—" : `${hotShare.toFixed(0)}%`} />
          <StatCard label="Misting runs" value={mistRuns} sub={`${Math.round(mistSeconds / 60)} min total`} />
          <StatCard label="Extreme alerts" value={extremeAlerts} />
        </div>

        <ThiChart
          title="Conditions during this trip"
          readings={readings}
          metric={metric}
          height={220}
          toolbar={<MetricToggle value={metric} onChange={setMetric} />}
        />

        <div className="flex flex-wrap justify-end gap-2">
          <button
            className="btn"
            onClick={() =>
              downloadCsv(
                `chixmist-trip-${truckCode}-${trip.start_time.slice(0, 10)}-readings.csv`,
                readings.map((r) => ({
                  time: r.recorded_at,
                  zone: r.zone,
                  temperature_c: r.temperature_c,
                  humidity_pct: r.humidity_pct,
                  thi: r.thi,
                  class: r.thi_class,
                })),
              )
            }
            disabled={!readings.length}
          >
            <Download className="size-3.5" /> Export readings
          </button>
          {canEdit && (
            <>
              {trip.status === "in_progress" && (
                <button className="btn" onClick={() => update({ status: "completed", end_time: new Date().toISOString() })}>
                  End trip now
                </button>
              )}
              <button className="btn-primary" onClick={() => setEditing(true)}>
                Edit trip
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
