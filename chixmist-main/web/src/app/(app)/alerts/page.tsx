"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, Info, TriangleAlert } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ClassPill, NoTruck } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { downloadCsv, fmtDateTime, fmtTime } from "@/lib/format";
import type { EventRow } from "@/lib/types";

type Category = "Critical" | "Warning" | "Info";
const FILTERS = ["All", "Critical", "Warning", "Info"] as const;
const PERIODS = [
  { label: "24h", hours: 24 },
  { label: "7d", hours: 24 * 7 },
  { label: "30d", hours: 24 * 30 },
];

function categoryOf(e: EventRow): Category {
  if (e.type === "warning" && e.level === "Extreme") return "Critical";
  if (e.type === "warning" && e.level === "Caution") return "Warning";
  return "Info";
}

const CAT_STYLE: Record<Category, { dot: string; border: string; text: string }> = {
  Critical: { dot: "bg-bad", border: "border-l-bad", text: "text-bad" },
  Warning: { dot: "bg-warn", border: "border-l-warn", text: "text-warn" },
  Info: { dot: "bg-info", border: "border-l-info", text: "text-info" },
};

function maskZones(mask: unknown): string {
  const m = Number(mask);
  if (!Number.isFinite(m) || m <= 0) return "";
  const z: number[] = [];
  for (let i = 0; i < 8; i++) if (m & (1 << i)) z.push(i + 1);
  return z.join(", ");
}

/** Title + detail line for any event type the firmware logs. */
function describe(e: EventRow): { title: string; detail: string } {
  const p = e.payload ?? {};
  switch (e.type) {
    case "warning": {
      const which = maskZones(p.mask);
      return { title: "Warning", detail: `Zones: ${e.zones_count ?? p.zones ?? 0}${which ? ` (${which})` : ""}` };
    }
    case "mist":
      return p.action === "start"
        ? { title: "Misting started", detail: `Trigger: ${p.trigger ?? "auto"}${maskZones(p.mask) ? ` · Zones ${maskZones(p.mask)}` : ""}` }
        : { title: "Misting ended", detail: `Ran ${p.duration_s ?? "?"} s` };
    case "auto":
      return {
        title: `${p.output} ${String(p.action).toUpperCase()}`,
        detail:
          p.thi !== undefined
            ? `Auto at THI ${p.thi} (on ${p.on_thi} / off ${p.off_thi})`
            : `Auto at ${p.temp} °C (on ${p.on_c} / off ${p.off_c})`, // older firmware
      };
    case "manual":
      return {
        title: `Manual: ${p.output} ${String(p.action).toUpperCase()}`,
        detail:
          p.action === "auto"
            ? "Back to automatic misting (THI fell to the OFF level)"
            : p.trigger === "thi"
              ? "THI fell to the OFF level"
              : `Trigger: ${p.trigger ?? "manual"}`,
      };
    case "node":
      return { title: `Zone ${p.zone} node ${p.state}`, detail: "Sensor node connection" };
    case "system":
      return { title: `System switched ${String(p.state).toUpperCase()}`, detail: "Toggle switch in cab" };
    case "boot":
      return { title: "Controller started", detail: `${p.zones ?? "?"} zones configured` };
    case "settings":
      return { title: "Misting settings changed", detail: JSON.stringify(p) };
    default:
      return { title: e.type, detail: JSON.stringify(p) };
  }
}

export default function AlertsPage() {
  const { truck, isAdmin, loading } = useApp();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [hours, setHours] = useState(24);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!truck) return;
    const since = new Date(Date.now() - hours * 3600_000).toISOString();
    const { data } = await supabaseBrowser()
      .from("events")
      .select("*")
      .eq("truck_id", truck.id)
      .gte("recorded_at", since)
      .order("recorded_at", { ascending: false })
      .limit(1000);
    setEvents((data as EventRow[]) ?? []);
  }, [truck, hours]);

  useEffect(() => {
    load();
    if (!truck) return;
    const supabase = supabaseBrowser();
    const ch = supabase
      .channel(`alerts-${truck.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "events", filter: `truck_id=eq.${truck.id}` }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load, truck]);

  const counts = useMemo(() => {
    const c = { Critical: 0, Warning: 0, Info: 0 };
    for (const e of events) c[categoryOf(e)]++;
    return c;
  }, [events]);

  const shown = filter === "All" ? events : events.filter((e) => categoryOf(e) === filter);

  const chartRows = useMemo(() => {
    const bucketMs = hours <= 24 ? 3600_000 : 24 * 3600_000;
    const end = Math.ceil(Date.now() / bucketMs) * bucketMs;
    const n = Math.ceil((hours * 3600_000) / bucketMs);
    const rows = Array.from({ length: n }, (_, i) => ({ t: end - (n - i) * bucketMs, Critical: 0, Warning: 0, Info: 0 }));
    for (const e of events) {
      const idx = Math.floor((new Date(e.recorded_at).getTime() - (end - n * bucketMs)) / bucketMs);
      if (rows[idx]) rows[idx][categoryOf(e)]++;
    }
    return rows.map((r) => ({
      ...r,
      label:
        bucketMs === 3600_000
          ? fmtTime(new Date(r.t).toISOString())
          : new Date(r.t).toLocaleDateString("en-PH", { month: "short", day: "numeric" }),
    }));
  }, [events, hours]);

  if (loading) return <div className="text-xs text-muted">Loading…</div>;
  if (!truck) return <NoTruck isAdmin={isAdmin} />;

  const markAllRead = async () => {
    setBusy(true);
    await supabaseBrowser().from("events").update({ is_read: true }).eq("truck_id", truck.id).eq("is_read", false);
    await load();
    setBusy(false);
  };

  const exportCsv = () =>
    downloadCsv(
      `chixmist-alerts-${truck.code}-${new Date().toISOString().slice(0, 10)}.csv`,
      shown.map((e) => ({
        time: e.recorded_at,
        category: categoryOf(e),
        type: e.type,
        level: e.level ?? "",
        zones: e.zones_count ?? "",
        description: `${describe(e).title} - ${describe(e).detail}`,
        payload: e.payload,
      })),
    );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="filter-tabs-inline">
          {FILTERS.map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`filter-tab ${filter === f ? "active" : ""}`}>
              {f}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <select className="filter-select" value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label="Period">
            {PERIODS.map((p) => (
              <option key={p.hours} value={p.hours}>
                Last {p.label}
              </option>
            ))}
          </select>
          <button className="btn" onClick={markAllRead} disabled={busy}>
            Mark All as Read
          </button>
          <button className="btn" onClick={exportCsv} disabled={!shown.length}>
            <Download className="size-3.5" /> Export Data
          </button>
        </div>
      </div>

      <p className="text-[11px] text-muted">
        Showing {shown.length} alerts for {truck.code} · {counts.Critical} Critical · {counts.Warning} Warning ·{" "}
        {counts.Info} Info
      </p>

      <div className="kpi-row">
        {(["Critical", "Warning", "Info"] as Category[]).map((c) => (
          <div key={c} className={`kpi-card kpi-${c.toLowerCase()}`}>
            <div className="kpi-icon-large">
              {c === "Info" ? (
                <Info className="size-7 text-info" />
              ) : (
                <TriangleAlert className={`size-7 ${c === "Critical" ? "text-bad" : "text-warn"}`} />
              )}
            </div>
            <div className="kpi-body">
              <div className="kpi-label">{c} Alerts</div>
              <div className="kpi-big">{counts[c]}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_340px]">
        <div className="card overflow-hidden">
          <div className="card-header border-b border-line px-5 py-4">
            <h3 className="text-[15px] font-semibold">Alerts Feed</h3>
          </div>
          {shown.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted">No alerts in this period</div>
          ) : (
            <ul className="max-h-[560px] divide-y divide-line overflow-y-auto">
              {shown.map((e) => {
                const cat = categoryOf(e);
                const d = describe(e);
                return (
                  <li key={e.id} className="flex items-start gap-3 px-4 py-3">
                    <span className={`mt-1 size-3 shrink-0 rounded-full ${CAT_STYLE[cat].dot}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        {!e.is_read && <span className="size-1.5 rounded-full bg-info" title="Unread" />}
                        {d.title}
                        {e.type === "warning" && <ClassPill cls={e.level} />}
                      </div>
                      <div className="truncate text-[11px] text-muted">{d.detail}</div>
                      <div className="text-[10px] text-muted">{fmtDateTime(e.recorded_at)}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="card p-5">
          <div className="card-header mb-4">
            <h3 className="text-[15px] font-semibold">Alert Analytics</h3>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={chartRows} margin={{ top: 5, right: 5, bottom: 0, left: -25 }}>
              <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
              <XAxis dataKey="label" stroke="var(--muted)" fontSize={9} interval="preserveStartEnd" />
              <YAxis stroke="var(--muted)" fontSize={9} allowDecimals={false} />
              <Tooltip
                contentStyle={{ background: "var(--panel)", border: "1px solid var(--line)", fontSize: 12, borderRadius: 6 }}
                cursor={{ fill: "var(--panel-2)" }}
              />
              <Bar dataKey="Critical" stackId="a" fill="var(--bad)" />
              <Bar dataKey="Warning" stackId="a" fill="var(--warn)" />
              <Bar dataKey="Info" stackId="a" fill="var(--info)" />
            </BarChart>
          </ResponsiveContainer>
          <div className="mt-4 text-xs font-semibold">Alerts This Period</div>
          <div className="text-[11px] text-muted">{events.length} total alerts</div>
        </div>
      </div>
    </>
  );
}
