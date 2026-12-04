"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  Bell,
  BookOpen,
  CalendarDays,
  Download,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Moon,
  Settings,
  Sun,
  Thermometer,
  TriangleAlert,
  UserRound,
  X,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { supabaseBrowser } from "@/lib/supabase/client";
import { downloadCsv, initials } from "@/lib/format";
import { DEMO_MODE } from "@/lib/env";
import { useDeviceStatus } from "@/lib/useDevice";
import { OnlinePill } from "@/components/DeviceControl";

/** Pops up "Online" / "Offline" whenever the truck's controller connects or drops off. */
function useOnlineToast(truckCode: string | undefined, online: boolean, loaded: boolean) {
  const [toast, setToast] = useState<{ online: boolean; text: string } | null>(null);
  const [last, setLast] = useState<{ code: string | undefined; online: boolean | null }>({ code: undefined, online: null });

  useEffect(() => {
    if (!loaded || !truckCode) return;
    if (last.code !== truckCode) {
      setLast({ code: truckCode, online });
      if (online) setToast({ online: true, text: `${truckCode} is Online` });
      return;
    }
    if (last.online === online) return;
    setLast({ code: truckCode, online });
    setToast({ online, text: online ? `${truckCode} is back Online` : `${truckCode} went Offline` });
  }, [truckCode, online, loaded, last]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5_000);
    return () => clearTimeout(t);
  }, [toast]);

  return [toast, () => setToast(null)] as const;
}

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/thi", label: "THI Monitoring", icon: Thermometer },
  { href: "/sensor-health", label: "Sensor Health", icon: Activity },
  { href: "/alerts", label: "Alerts", icon: TriangleAlert },
  { href: "/trips", label: "Trips", icon: BookOpen },
  { href: "/drivers", label: "Drivers", icon: UserRound },
  { href: "/settings", label: "Settings", icon: Settings },
];

const TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/thi": "THI Monitoring",
  "/sensor-health": "Sensor Health Monitoring",
  "/alerts": "Alerts",
  "/trips": "Trips",
  "/drivers": "Drivers",
  "/settings": "Settings",
};

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { me, trucks, truck, setTruckId } = useApp();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const [unread, setUnread] = useState(0);
  const [today, setToday] = useState("");
  const device = useDeviceStatus(truck?.id);
  const [toast, closeToast] = useOnlineToast(truck?.code, device.online, device.loaded);

  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    setToday(new Date().toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }));
  }, []);

  // Unread Extreme alerts for the bell badge.
  useEffect(() => {
    if (!truck) return;
    const supabase = supabaseBrowser();
    let alive = true;
    const load = async () => {
      const { count } = await supabase
        .from("events")
        .select("id", { count: "exact", head: true })
        .eq("truck_id", truck.id)
        .eq("type", "warning")
        .eq("level", "Extreme")
        .eq("is_read", false);
      if (alive) setUnread(count ?? 0);
    };
    load();
    const ch = supabase
      .channel(`bell-${truck.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "events", filter: `truck_id=eq.${truck.id}` }, load)
      .subscribe();
    return () => {
      alive = false;
      supabase.removeChannel(ch);
    };
  }, [truck]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
  };

  const logout = async () => {
    await supabaseBrowser().auth.signOut();
    router.replace("/login");
    router.refresh();
  };

  const exportData = async () => {
    if (!truck) return;
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const { data } = await supabaseBrowser()
      .from("readings")
      .select("recorded_at, zone, temperature_c, humidity_pct, thi, thi_class")
      .eq("truck_id", truck.id)
      .gte("recorded_at", since)
      .order("recorded_at");
    downloadCsv(`chixmist-${truck.code}-readings-${new Date().toISOString().slice(0, 10)}.csv`, (data ?? []) as Record<string, unknown>[]);
  };

  const title = TITLES[pathname] ?? "ChixMist";

  return (
    <div className="min-h-screen md:flex">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[220px] shrink-0 flex-col border-r border-line bg-panel transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-line px-5">
          <Link href="/dashboard" className="flex items-center gap-2.5 text-[17px] font-bold tracking-wide">
            <Mail className="size-5" /> CHIXMIST
          </Link>
          <button className="md:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X className="size-4" />
          </button>
        </div>
        <nav className="flex-1 py-2">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`mx-2 my-0.5 flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] font-medium ${
                  active ? "bg-panel-2 font-semibold text-fg" : "text-muted hover:bg-bg hover:text-fg"
                }`}
              >
                <Icon className={`size-[18px] ${active ? "opacity-100" : "opacity-70"}`} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line py-2">
          <button
            onClick={logout}
            className="mx-2 flex w-[calc(100%-16px)] items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] font-medium text-muted hover:bg-[var(--bad-bg)] hover:text-[var(--bad)]"
          >
            <LogOut className="size-[18px] opacity-70" /> Logout
          </button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setOpen(false)} />}

      {/* Main */}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-panel px-5 md:px-7">
          <button className="md:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <h1 className="page-title">{title}</h1>
          <div className="ml-auto flex items-center gap-2 md:gap-3">
            {truck && <OnlinePill online={device.online} status={device.status} />}
            {trucks.length > 1 && (
              <select
                className="filter-select"
                value={truck?.id ?? ""}
                onChange={(e) => setTruckId(e.target.value)}
                aria-label="Select truck"
              >
                {trucks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code}
                  </option>
                ))}
              </select>
            )}
            <div className="hidden items-center gap-1.5 rounded-lg border border-line bg-panel-2 px-3 py-1.5 text-[12px] text-muted lg:flex">
              <CalendarDays className="size-3.5" />
              <span suppressHydrationWarning>{today}</span>
            </div>
            <button className="btn btn-sm hidden sm:inline-flex" onClick={exportData} disabled={!truck}>
              <Download className="size-3.5" /> Export Data
            </button>
            <button onClick={toggleTheme} className="text-muted hover:text-fg" aria-label="Toggle theme">
              {dark ? <Moon className="size-4" /> : <Sun className="size-4" />}
            </button>
            <Link href="/settings" className="flex items-center gap-2 text-xs">
              <span className="grid size-6 place-items-center rounded-full bg-panel-2 text-[10px] font-semibold">
                {initials(me?.full_name)}
              </span>
              <span className="hidden sm:inline">{me?.full_name ?? "User"}</span>
            </Link>
            <Link href="/alerts" className="relative text-muted hover:text-fg" aria-label="Alerts">
              <Bell className="size-4" />
              {unread > 0 && (
                <span className="absolute -right-1.5 -top-1.5 grid min-w-4 place-items-center rounded-full bg-bad px-1 text-[9px] font-bold text-white">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
          </div>
        </header>
        {DEMO_MODE && (
          <div className="border-b border-warn/40 bg-warn/10 px-4 py-1.5 text-center text-[11px] text-warn">
            Demo mode: sample data, no login. Changes are not saved.
          </div>
        )}
        <main className="min-w-0 flex-1 space-y-5 p-5 md:p-7">{children}</main>
        {toast && (
          <div
            role="status"
            className={`fixed bottom-4 right-4 left-4 z-50 flex items-center gap-3 rounded-lg border bg-panel px-4 py-3 shadow-md sm:left-auto sm:w-80 ${
              toast.online ? "border-ok/50" : "border-bad/50"
            }`}
          >
            <span className={`size-2.5 shrink-0 rounded-full ${toast.online ? "animate-pulse bg-ok" : "bg-bad"}`} />
            <div className="min-w-0 flex-1">
              <div className={`text-sm font-semibold ${toast.online ? "text-ok" : "text-bad"}`}>
                {toast.online ? "Online" : "Offline"}
              </div>
              <div className="text-xs text-muted">{toast.text}</div>
            </div>
            <button onClick={closeToast} className="text-muted hover:text-fg" aria-label="Dismiss">
              <X className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
