"use client";

import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { classifyTHI, classifyTruck, THI_CAUTION_MIN, ZONE_STALE_S, type ThiClass } from "@/lib/thi";
import type { EventRow, Reading } from "@/lib/types";

export interface ZoneNow {
  zone: number;
  reading: Reading | null;
  reporting: boolean;
  thiClass: ThiClass | null;
}

const READING_COLUMNS = "id, truck_id, trip_id, zone, temperature_c, humidity_pct, thi, thi_class, recorded_at";

/** Readings for the last `hours` hours plus the latest mist event, kept live via Supabase Realtime. */
export function useTruckLive(truckId: string | undefined, zoneCount = 4, hours = 6) {
  const [readings, setReadings] = useState<Reading[]>([]);
  const [lastMist, setLastMist] = useState<EventRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!truckId) {
      setReadings([]);
      setLoading(false);
      return;
    }
    const supabase = supabaseBrowser();
    let alive = true;
    setLoading(true);
    const since = new Date(Date.now() - hours * 3600_000).toISOString();

    (async () => {
      const [{ data: r }, { data: m }] = await Promise.all([
        supabase
          .from("readings")
          .select(READING_COLUMNS)
          .eq("truck_id", truckId)
          .gte("recorded_at", since)
          .order("recorded_at", { ascending: true })
          .limit(5000),
        supabase
          .from("events")
          .select("*")
          .eq("truck_id", truckId)
          .eq("type", "mist")
          .order("recorded_at", { ascending: false })
          .limit(1),
      ]);
      if (!alive) return;
      setReadings((r as Reading[]) ?? []);
      setLastMist(((m as EventRow[]) ?? [])[0] ?? null);
      setLoading(false);
    })();

    const ch = supabase
      .channel(`live-${truckId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "readings", filter: `truck_id=eq.${truckId}` },
        (p) => setReadings((prev) => [...prev, p.new as Reading].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at))),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "events", filter: `truck_id=eq.${truckId}` },
        (p) => {
          const e = p.new as EventRow;
          if (e.type === "mist") setLastMist(e);
        },
      )
      .subscribe();

    return () => {
      alive = false;
      supabase.removeChannel(ch);
    };
  }, [truckId, hours]);

  return useMemo(() => {
    const latest = new Map<number, Reading>();
    for (const r of readings) latest.set(r.zone, r);

    const effectiveZoneCount = Math.max(zoneCount || 4, 4);
    const maxZone = Math.max(effectiveZoneCount, ...Array.from(latest.keys()));
    const zones: ZoneNow[] = [];
    for (let z = 1; z <= maxZone; z++) {
      const r = latest.get(z) ?? null;
      const reporting = !!r && now - new Date(r.recorded_at).getTime() <= ZONE_STALE_S * 1000;
      zones.push({ zone: z, reading: r, reporting, thiClass: r ? classifyTHI(r.thi) : null });
    }

    const live = zones.filter((z) => z.reporting && z.reading).map((z) => z.reading!);
    const avg = (f: (r: Reading) => number) => (live.length ? live.reduce((s, r) => s + f(r), 0) / live.length : null);
    const hotZones = live.filter((r) => r.thi >= THI_CAUTION_MIN).length;
    const highestThi = readings.length ? Math.max(...readings.map((r) => r.thi)) : null;
    const misting = lastMist?.payload?.action === "start";

    return {
      loading,
      readings,
      zones,
      reportingCount: live.length,
      zoneCount: maxZone,
      avgThi: avg((r) => r.thi),
      avgTemp: avg((r) => r.temperature_c),
      avgHumidity: avg((r) => r.humidity_pct),
      hotZones,
      highestThi,
      status: classifyTruck(hotZones),
      misting,
      lastMist,
    };
  }, [readings, lastMist, loading, now, zoneCount]);
}
