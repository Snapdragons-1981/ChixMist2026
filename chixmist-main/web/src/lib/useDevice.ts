"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Command, DeviceStatus } from "@/lib/types";

/** The controller checks in every ~15 s; after this long without one it counts as offline. */
export const ONLINE_WINDOW_S = 60;

/** Live controller state (pump outputs, 4G signal) and whether it is online right now. */
export function useDeviceStatus(truckId: string | undefined) {
  const [status, setStatus] = useState<DeviceStatus | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const uid = useId();

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setStatus(null);
    setLoaded(false);
    if (!truckId) return;
    const supabase = supabaseBrowser();
    let alive = true;
    supabase
      .from("device_status")
      .select("*")
      .eq("truck_id", truckId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        setStatus((data as DeviceStatus) ?? null);
        setLoaded(true);
      });
    const ch = supabase
      .channel(`device-${truckId}-${uid}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "device_status", filter: `truck_id=eq.${truckId}` },
        (p) => {
          setStatus(p.new as DeviceStatus);
          setNow(Date.now());
        },
      )
      .subscribe();
    return () => {
      alive = false;
      supabase.removeChannel(ch);
    };
  }, [truckId, uid]);

  const online = !!status && now - Date.parse(status.last_seen_at) <= ONLINE_WINDOW_S * 1000;
  return { status, online, loaded };
}

/** Recent remote commands for a truck, kept live, plus a function to send a new one. */
export function useCommands(truckId: string | undefined) {
  const [commands, setCommands] = useState<Command[]>([]);
  const uid = useId();

  useEffect(() => {
    setCommands([]);
    if (!truckId) return;
    const supabase = supabaseBrowser();
    let alive = true;
    const since = new Date(Date.now() - 10 * 60_000).toISOString();
    supabase
      .from("commands")
      .select("*")
      .eq("truck_id", truckId)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => alive && setCommands((data as Command[]) ?? []));

    const upsert = (c: Command) =>
      setCommands((prev) => [c, ...prev.filter((x) => x.id !== c.id)].sort((a, b) => b.id - a.id).slice(0, 20));
    const ch = supabase
      .channel(`commands-${truckId}-${uid}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "commands", filter: `truck_id=eq.${truckId}` },
        (p) => upsert(p.new as Command),
      )
      .subscribe();
    return () => {
      alive = false;
      supabase.removeChannel(ch);
    };
  }, [truckId, uid]);

  const send = useCallback(
    async (output: number | null, action: Command["action"]): Promise<string | null> => {
      if (!truckId) return "No truck selected";
      const { data, error } = await supabaseBrowser()
        .from("commands")
        .insert({ truck_id: truckId, output, action })
        .select()
        .single();
      if (error) return error.message;
      if (data) setCommands((prev) => [data as Command, ...prev.filter((x) => x.id !== (data as Command).id)]);
      return null;
    },
    [truckId],
  );

  return { commands, send };
}
