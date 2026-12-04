"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Trip } from "@/lib/types";

export function useCurrentTrip(truckId: string | undefined) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!truckId) {
      setTrip(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabaseBrowser()
      .from("trips")
      .select("*")
      .eq("truck_id", truckId)
      .eq("status", "in_progress")
      .order("start_time", { ascending: false })
      .limit(1)
      .maybeSingle();
    setTrip((data as Trip | null) ?? null);
    setLoading(false);
  }, [truckId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!truckId) return;
    const supabase = supabaseBrowser();
    const ch = supabase
      .channel(`current-trip-${truckId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "trips", filter: `truck_id=eq.${truckId}` }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [truckId, load]);

  return { trip, loading };
}
