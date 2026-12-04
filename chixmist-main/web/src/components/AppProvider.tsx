"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { TRUCK_COLUMNS, type Profile, type Truck } from "@/lib/types";

interface AppState {
  me: Profile | null;
  isStaff: boolean;
  isAdmin: boolean;
  trucks: Truck[];
  truck: Truck | null;
  setTruckId: (id: string) => void;
  profiles: Record<string, Profile>;
  driverName: (id: string | null | undefined) => string;
  reload: () => Promise<void>;
  loading: boolean;
}

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside <AppProvider>");
  return v;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const supabase = supabaseBrowser();
  const [me, setMe] = useState<Profile | null>(null);
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [truckId, setTruckIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const [{ data: meRow }, { data: truckRows }, { data: profileRows }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("trucks").select(TRUCK_COLUMNS).order("code"),
      supabase.from("profiles").select("*").order("full_name"),
    ]);
    setMe((meRow as Profile) ?? null);
    setTrucks((truckRows as Truck[]) ?? []);
    const map: Record<string, Profile> = {};
    for (const p of (profileRows as Profile[]) ?? []) map[p.id] = p;
    setProfiles(map);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    try {
      setTruckIdState(localStorage.getItem("truckId"));
    } catch {}
    reload();
  }, [reload]);

  const setTruckId = useCallback((id: string) => {
    setTruckIdState(id);
    try {
      localStorage.setItem("truckId", id);
    } catch {}
  }, []);

  const truck = useMemo(
    () => trucks.find((t) => t.id === truckId) ?? trucks[0] ?? null,
    [trucks, truckId],
  );

  const value = useMemo<AppState>(() => {
    const isAdmin = me?.role === "admin";
    const isStaff = isAdmin || me?.role === "operator";
    return {
      me,
      isStaff,
      isAdmin,
      trucks,
      truck,
      setTruckId,
      profiles,
      driverName: (id) => (id ? profiles[id]?.full_name || profiles[id]?.email || "—" : "—"),
      reload,
      loading,
    };
  }, [me, trucks, truck, setTruckId, profiles, reload, loading]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
