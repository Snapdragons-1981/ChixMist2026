"use client";
// Demo mode (NEXT_PUBLIC_DEMO_MODE=1): no login, no Supabase. A tiny in-memory stand-in for the
// Supabase client with generated sample data, so every page can be previewed locally.

import { computeTHI, classifyTHI } from "@/lib/thi";

type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

const ADMIN_ID = "demo-admin";
const DRIVER_ID = "demo-driver-1";
const TRUCK_ID = "demo-truck-1";

let seq = 1;
const db: Record<string, Row[]> = { profiles: [], trucks: [], trips: [], readings: [], events: [], device_status: [], commands: [] };
const listeners: { table: string; event: string; filter?: string; cb: (p: { new: Row }) => void }[] = [];

function iso(ms: number) {
  return new Date(ms).toISOString();
}

function sample(zone: number, ms: number) {
  // Afternoon is hotter; zones 2-3 (center coops) run warmer.
  const hour = new Date(ms).getHours() + new Date(ms).getMinutes() / 60;
  const day = Math.sin(((hour - 8) / 24) * Math.PI * 2);
  const t = 29.5 + 3.2 * day + (zone === 2 || zone === 3 ? 1.1 : 0) + Math.sin(ms / 900_000 + zone) * 0.6;
  const h = 74 - 8 * day + Math.cos(ms / 1_200_000 + zone) * 3;
  const thi = Math.round(computeTHI(t, h) * 100) / 100;
  return { temperature_c: Math.round(t * 100) / 100, humidity_pct: Math.round(h * 100) / 100, thi, thi_class: classifyTHI(thi) };
}

function seed() {
  const now = Date.now();
  db.profiles = [
    { id: ADMIN_ID, full_name: "Demo Admin", email: "admin@chixmist.demo", role: "admin", employee_id: "EMP-0001", contact_number: "0917 000 0000", address: "Cagayan de Oro City", age: 30, id_number: "ID-001", operator_id: null, created_at: iso(now - 30 * 864e5) },
    { id: "demo-operator-1", full_name: "Ana Reyes", email: "operator@chixmist.demo", role: "operator", employee_id: "EMP-0050", contact_number: "0917 555 0050", address: "Cagayan de Oro City", age: 32, id_number: "ID-050", operator_id: null, created_at: iso(now - 18 * 864e5) },
    { id: DRIVER_ID, full_name: "Juan Dela Cruz", email: "juandelacruz@gmail.com", role: "driver", employee_id: "EMP-0102", contact_number: "0918 123 4567", address: "Tagoloan, Misamis Oriental", age: 38, id_number: "DL-12-345678", operator_id: "demo-operator-1", created_at: iso(now - 20 * 864e5) },
    { id: "demo-driver-2", full_name: "Maria Santos", email: "maria@chixmist.demo", role: "driver", employee_id: "EMP-0103", contact_number: "0919 555 0103", address: "Manolo Fortich, Bukidnon", age: 34, id_number: "DL-98-765432", operator_id: null, created_at: iso(now - 15 * 864e5) },
  ];
  db.trucks = [
    { id: TRUCK_ID, code: "TRK-0123", plate_number: "KAB 1234", name: "Fuso Fighter", driver_id: DRIVER_ID, zones: 4, last_seen_at: iso(now), created_at: iso(now - 30 * 864e5), device_key: "demo-device-key-not-real" },
    { id: "demo-truck-2", code: "TRK-0456", plate_number: "KAC 5678", name: "Isuzu Elf", driver_id: "demo-driver-2", zones: 4, last_seen_at: null, created_at: iso(now - 5 * 864e5), device_key: "demo-device-key-2" },
  ];

  const trip = (daysAgo: number, startH: number, durH: number | null, chickens: number, dep: number, arr: number | null, status: string) => {
    const start = new Date(now - daysAgo * 864e5);
    start.setHours(startH, 0, 0, 0);
    return {
      id: `demo-trip-${seq++}`, truck_id: TRUCK_ID, driver_id: DRIVER_ID, start_time: iso(+start),
      end_time: durH === null ? null : iso(+start + durH * 3600e3), departure_point: "Bounty Fresh Farm, Manolo Fortich",
      destination: "Triple C Dressing Plant, Tagoloan", num_chickens: chickens, departure_weight_kg: dep, arrival_weight_kg: arr,
      status, notes: null, created_by: ADMIN_ID, created_at: iso(+start),
    };
  };
  const current = trip(0, new Date(now).getHours() - 2, null, 1467, 2650, null, "in_progress");
  db.trips = [
    current,
    trip(1, 13, 3.5, 1520, 2740, 2615, "completed"),
    trip(2, 5, 3, 1388, 2510, 2432, "completed"),
    trip(3, 14, 4, 1600, 2890, 2701, "completed"),
    trip(4, 9, null, 1210, 2200, null, "cancelled"),
  ];

  // 24 h of readings, one per minute per zone (the controller records every 15 s).
  const readings: Row[] = [];
  const events: Row[] = [];
  let lastLevel = "Optimal";
  let misting = false;
  let mistStart = 0;
  for (let ms = now - 24 * 3600e3; ms <= now; ms += 60e3) {
    let hot = 0;
    let mask = 0;
    for (let z = 1; z <= 4; z++) {
      const s = sample(z, ms);
      if (s.thi >= 26) {
        hot++;
        mask |= 1 << (z - 1);
      }
      const tripId = ms >= Date.parse(current.start_time as string) ? current.id : null;
      readings.push({ id: seq++, truck_id: TRUCK_ID, trip_id: tripId, zone: z, ...s, recorded_at: iso(ms) });
    }
    const level = hot >= 3 ? "Extreme" : hot >= 2 ? "Caution" : "Optimal";
    if (level !== lastLevel) {
      events.push({ id: seq++, truck_id: TRUCK_ID, trip_id: null, type: "warning", level, zones_count: hot, payload: { level, zones: hot, mask }, recorded_at: iso(ms), is_read: ms < now - 6 * 3600e3 });
      lastLevel = level;
    }
    if (level === "Extreme" && !misting && ms - mistStart > 15 * 60e3) {
      misting = true;
      mistStart = ms;
      events.push({ id: seq++, truck_id: TRUCK_ID, trip_id: null, type: "mist", level: null, zones_count: null, payload: { action: "start", mask, trigger: "auto" }, recorded_at: iso(ms), is_read: true });
    } else if (misting && ms - mistStart >= 4 * 60e3) {
      misting = false;
      events.push({ id: seq++, truck_id: TRUCK_ID, trip_id: null, type: "mist", level: null, zones_count: null, payload: { action: "end", mask: 15, duration_s: 240 }, recorded_at: iso(ms), is_read: true });
    }
  }
  events.push({ id: seq++, truck_id: TRUCK_ID, trip_id: null, type: "node", level: null, zones_count: null, payload: { zone: 4, state: "offline" }, recorded_at: iso(now - 5 * 3600e3), is_read: true });
  events.push({ id: seq++, truck_id: TRUCK_ID, trip_id: null, type: "node", level: null, zones_count: null, payload: { zone: 4, state: "online" }, recorded_at: iso(now - 5 * 3600e3 + 90e3), is_read: true });
  events.push({ id: seq++, truck_id: TRUCK_ID, trip_id: null, type: "boot", level: null, zones_count: null, payload: { zones: 4 }, recorded_at: iso(now - 20 * 3600e3), is_read: true });
  db.readings = readings;
  db.events = events;
  db.device_status = [
    { truck_id: TRUCK_ID, last_seen_at: iso(now), outputs: 0, manual: 0, system_on: true, misting: false, signal: 24, boot: 1, uptime_s: 3600 },
  ];

  // A new reading for every zone every 15 s, pushed to "realtime" listeners.
  setInterval(() => {
    const ms = Date.now();
    for (let z = 1; z <= 4; z++) {
      const row = { id: seq++, truck_id: TRUCK_ID, trip_id: current.id, zone: z, ...sample(z, ms), recorded_at: iso(ms) };
      db.readings.push(row);
      emit("readings", "INSERT", row);
    }
    const st = db.device_status[0]!;
    st.last_seen_at = iso(ms);
    emit("device_status", "UPDATE", st);
  }, 15_000);
}

// Pretend controller: carries out a remote command a few seconds after it is sent.
function demoRunCommand(c: Row) {
  const st = db.device_status[0];
  if (!st) return;
  const bit = 1 << Number(c.output ?? 0);
  let failed: string | null = null;
  if (c.action === "all_off") {
    st.manual = 0;
  } else if (c.action === "on") {
    if (Number(c.output) > 1) failed = "Unknown output";
    else st.manual = Number(st.manual) | bit;
  } else {
    st.manual = Number(st.manual) & ~bit; // manual OFF also stops automatic misting
  }
  st.outputs = st.manual;
  st.last_seen_at = new Date().toISOString();
  Object.assign(c, { status: failed ? "failed" : "done", result: failed });
  emit("commands", "UPDATE", c);
  emit("device_status", "UPDATE", st);
}

function emit(table: string, event: string, row: Row) {
  for (const l of listeners) {
    if (l.table !== table || (l.event !== "*" && l.event !== event)) continue;
    if (l.filter) {
      const [col, rest] = l.filter.split("=eq.");
      if (String(row[col!]) !== rest) continue;
    }
    l.cb({ new: row });
  }
}

class Query implements PromiseLike<{ data: unknown; error: { message: string } | null; count?: number }> {
  private filters: Filter[] = [];
  private orderBy: { col: string; asc: boolean } | null = null;
  private max = Infinity;
  private mode: "select" | "insert" | "update" | "delete" = "select";
  private values: Row | Row[] | null = null;
  private singleMode: "one" | "maybe" | null = null;
  private head = false;
  private wantCount = false;

  constructor(private table: string) {}

  select(_cols?: string, opts?: { count?: string; head?: boolean }) {
    if (opts?.head) this.head = true;
    if (opts?.count) this.wantCount = true;
    return this;
  }
  insert(v: Row | Row[]) { this.mode = "insert"; this.values = v; return this; }
  update(v: Row) { this.mode = "update"; this.values = v; return this; }
  delete() { this.mode = "delete"; return this; }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this; }
  neq(c: string, v: unknown) { this.filters.push((r) => r[c] !== v); return this; }
  gte(c: string, v: string) { this.filters.push((r) => String(r[c]) >= v); return this; }
  lte(c: string, v: string) { this.filters.push((r) => String(r[c]) <= v); return this; }
  or() { return this; }
  order(col: string, o?: { ascending?: boolean }) { this.orderBy = { col, asc: o?.ascending ?? true }; return this; }
  limit(n: number) { this.max = n; return this; }
  maybeSingle() { this.singleMode = "maybe"; return this; }
  single() { this.singleMode = "one"; return this; }

  private run() {
    const rows = db[this.table] ?? [];
    const match = (r: Row) => this.filters.every((f) => f(r));
    if (this.mode === "insert") {
      const list = (Array.isArray(this.values) ? this.values : [this.values!]).map((v) => ({
        id: typeof rows[0]?.id === "number" || this.table === "commands" ? seq++ : `demo-${this.table}-${seq++}`,
        ...(this.table === "commands" ? { status: "pending", result: null } : {}),
        created_at: new Date().toISOString(),
        ...(this.table === "trucks" ? { last_seen_at: null, driver_id: null, zones: 4 } : {}),
        ...v,
      }));
      rows.push(...list);
      list.forEach((r) => emit(this.table, "INSERT", r));
      if (this.table === "commands") list.forEach((r) => setTimeout(() => demoRunCommand(r), 2500));
      return { data: this.singleMode ? list[0] : list, error: null };
    }
    if (this.mode === "update") {
      const hit = rows.filter(match);
      hit.forEach((r) => Object.assign(r, this.values));
      hit.forEach((r) => emit(this.table, "UPDATE", r));
      return { data: hit, error: null };
    }
    if (this.mode === "delete") {
      db[this.table] = rows.filter((r) => !match(r));
      return { data: null, error: null };
    }
    let out = rows.filter(match);
    if (this.orderBy) {
      const { col, asc } = this.orderBy;
      out = [...out].sort((a, b) => (String(a[col] ?? "") < String(b[col] ?? "") ? -1 : String(a[col] ?? "") > String(b[col] ?? "") ? 1 : 0) * (asc ? 1 : -1));
    }
    const count = out.length;
    out = out.slice(0, this.max).map((r) => ({ ...r }));
    if (this.head) return { data: null, error: null, count };
    if (this.singleMode) return { data: out[0] ?? null, error: null };
    return { data: out, error: null, ...(this.wantCount ? { count } : {}) };
  }

  then<A, B>(ok?: ((v: { data: unknown; error: { message: string } | null; count?: number }) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.run()).then(ok, bad);
  }
}

let seeded = false;

export function demoClient() {
  if (!seeded) {
    seeded = true;
    seed();
  }
  const user = { id: ADMIN_ID, email: "admin@chixmist.demo" };
  return {
    from: (t: string) => new Query(t),
    rpc: async (name: string, args: { t: string }) => {
      const truck = db.trucks.find((x) => x.id === args.t);
      if (name === "rotate_device_key" && truck) truck.device_key = `demo-key-${Math.random().toString(16).slice(2)}`;
      return { data: truck?.device_key ?? null, error: null };
    },
    channel: () => {
      const mine: typeof listeners = [];
      const ch = {
        on: (_k: string, o: { event: string; table: string; filter?: string }, cb: (p: { new: Row }) => void) => {
          const l = { table: o.table, event: o.event, filter: o.filter, cb };
          mine.push(l);
          listeners.push(l);
          return ch;
        },
        subscribe: () => ch,
        _mine: mine,
      };
      return ch;
    },
    removeChannel: (ch: { _mine: typeof listeners }) => {
      for (const l of ch._mine) {
        const i = listeners.indexOf(l);
        if (i >= 0) listeners.splice(i, 1);
      }
    },
    auth: {
      getUser: async () => ({ data: { user }, error: null }),
      signOut: async () => ({ error: null }),
      updateUser: async () => ({ data: { user }, error: { message: "Demo mode: password not changed" } }),
      signInWithPassword: async () => ({ data: { user }, error: null }),
      signUp: async () => ({ data: { user, session: {} }, error: null }),
    },
  };
}
