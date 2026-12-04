import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { classifyTHI, computeTHI } from "@/lib/thi";

// Device upload endpoint for the ChixMist main controller.
//
//   POST /api/ingest[?boot=<boot id>&up=<current uptime s>]
//   Authorization: Bearer <truck device key>     (or header  x-device-key: <key>)
//   Content-Type: text/plain
//   Body: lines from /queue.jsonl exactly as the firmware writes them, e.g.
//     {"type":"reading","ts":1767225600,"boot":3,"up":120,"zone":1,"t":31.20,"h":70.10,"thi":29.84,"class":"Extreme"}
//     {"type":"warning","ts":1767225600,"boot":3,"up":120,"level":"Caution","zones":2,"mask":3}
//
// A JSON array of the same objects is accepted too.
// Re-sending the same lines is safe (duplicates are ignored), so the device can
// retry until it gets HTTP 200 and only then advance its queue cursor.
//
// Records with "ts":0 (clock not synced yet) are timed from the device uptime:
// pass ?boot=&up= with the current boot id and uptime; otherwise the server time is used.
// The response includes "time" (server Unix seconds) so the device can set its clock.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_RECORDS = 2000;

type Rec = Record<string, unknown> & { type?: string; ts?: number; boot?: number; up?: number };

function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

function parseBody(text: string): { recs: { rec: Rec; raw: string }[]; bad: number } {
  const trimmed = text.trim();
  const out: { rec: Rec; raw: string }[] = [];
  let bad = 0;
  if (trimmed.startsWith("[")) {
    try {
      for (const r of JSON.parse(trimmed) as unknown[]) {
        if (r && typeof r === "object") out.push({ rec: r as Rec, raw: JSON.stringify(r) });
        else bad++;
      }
    } catch {
      bad++;
    }
    return { recs: out, bad };
  }
  for (const line of trimmed.split(/\r?\n/)) {
    const l = line.trim();
    if (!l) continue;
    try {
      const r = JSON.parse(l);
      if (r && typeof r === "object") out.push({ rec: r as Rec, raw: l });
      else bad++;
    } catch {
      bad++;
    }
  }
  return { recs: out, bad };
}

export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  const key = (auth.toLowerCase().startsWith("bearer ") ? auth.slice(7) : req.headers.get("x-device-key") ?? "").trim();
  if (!key) return NextResponse.json({ ok: false, error: "missing device key" }, { status: 401 });

  const db = supabaseAdmin();
  const { data: truck, error: truckErr } = await db
    .from("trucks")
    .select("id")
    .eq("device_key", key)
    .maybeSingle();
  if (truckErr) return NextResponse.json({ ok: false, error: truckErr.message }, { status: 500 });
  if (!truck) return NextResponse.json({ ok: false, error: "unknown device key" }, { status: 401 });

  const { recs, bad } = parseBody(await req.text());
  if (recs.length > MAX_RECORDS) {
    return NextResponse.json({ ok: false, error: `too many records (max ${MAX_RECORDS})` }, { status: 413 });
  }

  const nowMs = Date.now();
  const curBoot = num(req.nextUrl.searchParams.get("boot"));
  const curUp = num(req.nextUrl.searchParams.get("up"));

  const timeOf = (r: Rec): string => {
    const ts = num(r.ts);
    if (ts && ts > 1_600_000_000) return new Date(ts * 1000).toISOString();
    const up = num(r.up);
    if (curBoot !== null && curUp !== null && num(r.boot) === curBoot && up !== null && up <= curUp) {
      return new Date(nowMs - (curUp - up) * 1000).toISOString();
    }
    return new Date(nowMs).toISOString();
  };

  const prepared = recs.map(({ rec, raw }) => ({ rec, raw, at: timeOf(rec) }));

  // Attach each record to the trip that was running at that moment.
  let trips: { id: string; start_time: string; end_time: string | null }[] = [];
  if (prepared.length) {
    const times = prepared.map((p) => p.at).sort();
    const { data } = await db
      .from("trips")
      .select("id, start_time, end_time")
      .eq("truck_id", truck.id)
      .neq("status", "cancelled")
      .lte("start_time", times[times.length - 1]!)
      .or(`end_time.is.null,end_time.gte.${times[0]}`);
    trips = data ?? [];
  }
  const tripAt = (at: string) =>
    trips.find((t) => t.start_time <= at && (!t.end_time || t.end_time >= at))?.id ?? null;

  const readings: Record<string, unknown>[] = [];
  const events: Record<string, unknown>[] = [];
  let skipped = bad;

  for (const { rec, raw, at } of prepared) {
    const type = typeof rec.type === "string" ? rec.type : "";
    if (type === "reading") {
      const zone = num(rec.zone);
      const t = num(rec.t);
      const h = num(rec.h);
      if (zone === null || t === null || h === null) {
        skipped++;
        continue;
      }
      const thi = num(rec.thi) ?? computeTHI(t, h);
      readings.push({
        truck_id: truck.id,
        trip_id: tripAt(at),
        zone,
        temperature_c: t,
        humidity_pct: h,
        thi,
        thi_class: typeof rec.class === "string" ? rec.class : classifyTHI(thi),
        recorded_at: at,
        boot: num(rec.boot) ?? 0,
        uptime_s: num(rec.up) ?? 0,
      });
    } else if (type) {
      const payload: Record<string, unknown> = { ...rec };
      delete payload.type;
      delete payload.ts;
      events.push({
        truck_id: truck.id,
        trip_id: tripAt(at),
        type,
        level: type === "warning" && typeof rec.level === "string" ? rec.level : null,
        zones_count: type === "warning" ? num(rec.zones) : null,
        payload,
        recorded_at: at,
        dedupe_key: createHash("sha1").update(raw).digest("hex"),
      });
    } else {
      skipped++;
    }
  }

  if (readings.length) {
    const { error } = await db
      .from("readings")
      .upsert(readings, { onConflict: "truck_id,boot,uptime_s,zone", ignoreDuplicates: true });
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  if (events.length) {
    const { error } = await db
      .from("events")
      .upsert(events, { onConflict: "truck_id,dedupe_key", ignoreDuplicates: true });
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const nowIso = new Date(nowMs).toISOString();
  await db.from("trucks").update({ last_seen_at: nowIso }).eq("id", truck.id);

  const cmds = await syncDevice(db, truck.id, req.nextUrl.searchParams, nowMs);

  return NextResponse.json({
    ok: true,
    readings: readings.length,
    events: events.length,
    skipped,
    time: Math.floor(nowMs / 1000),
    cmds,
  });
}

// ---------------------------------------------------------------------------
// Live state + remote commands (the controller checks in every ~15 s)
//
//   ?out=<mask>&man=<mask>&sys=0|1&mist=0|1&csq=<0-31>   current device state
//   &ack=12,13                                         commands carried out
//   &nak=14:1                                          commands refused (id:reason)
//
// Response "cmds": "id:output:on;..."  (output -1 = all outputs, on = 1|0), e.g. "21:0:1;22:-1:0"
// ---------------------------------------------------------------------------

const COMMAND_TTL_MS = 120_000; // older commands are never delivered (truck was offline)
const REDELIVER_MS = 20_000; // "sent" but not confirmed: the reply may have been lost, send again
const NAK_REASON: Record<string, string> = {
  "1": "Refused by the controller",
  "2": "Unknown output",
};

async function syncDevice(
  db: ReturnType<typeof supabaseAdmin>,
  truckId: string,
  q: URLSearchParams,
  nowMs: number,
): Promise<string> {
  const nowIso = new Date(nowMs).toISOString();

  if (q.has("out")) {
    await db.from("device_status").upsert({
      truck_id: truckId,
      last_seen_at: nowIso,
      outputs: num(q.get("out")) ?? 0,
      manual: num(q.get("man")) ?? 0,
      system_on: q.get("sys") !== "0",
      misting: q.get("mist") === "1",
      signal: num(q.get("csq")),
      boot: num(q.get("boot")),
      uptime_s: num(q.get("up")),
    });
  }

  const ids = (s: string | null) =>
    (s ?? "")
      .split(",")
      .map((x) => x.split(":"))
      .filter(([id]) => /^\d+$/.test(id ?? ""));

  const acked = ids(q.get("ack")).map(([id]) => Number(id));
  if (acked.length) {
    await db
      .from("commands")
      .update({ status: "done", done_at: nowIso })
      .eq("truck_id", truckId)
      .in("id", acked)
      .in("status", ["pending", "sent"]);
  }
  for (const [id, reason] of ids(q.get("nak"))) {
    await db
      .from("commands")
      .update({ status: "failed", done_at: nowIso, result: NAK_REASON[reason ?? ""] ?? "Refused by the controller" })
      .eq("truck_id", truckId)
      .eq("id", Number(id))
      .in("status", ["pending", "sent"]);
  }

  // Never run stale commands: a click from minutes ago must not start a pump now.
  const cutoff = new Date(nowMs - COMMAND_TTL_MS).toISOString();
  await db
    .from("commands")
    .update({ status: "expired", done_at: nowIso, result: "Controller did not answer in time" })
    .eq("truck_id", truckId)
    .in("status", ["pending", "sent"])
    .lt("created_at", cutoff);

  const { data } = await db
    .from("commands")
    .select("id, output, action, status, sent_at")
    .eq("truck_id", truckId)
    .in("status", ["pending", "sent"])
    .gte("created_at", cutoff)
    .order("id", { ascending: true })
    .limit(10);
  const due = (data ?? []).filter(
    (c) => c.status === "pending" || !c.sent_at || nowMs - Date.parse(c.sent_at) >= REDELIVER_MS,
  );
  if (!due.length) return "";

  await db
    .from("commands")
    .update({ status: "sent", sent_at: nowIso })
    .in(
      "id",
      due.map((c) => c.id),
    );
  return due
    .map((c) => `${c.id}:${c.action === "all_off" ? -1 : c.output}:${c.action === "on" ? 1 : 0}`)
    .join(";");
}

// Lets the device (or you, from a browser) check the endpoint and read the server clock.
export function GET() {
  return NextResponse.json({ ok: true, time: Math.floor(Date.now() / 1000) });
}
