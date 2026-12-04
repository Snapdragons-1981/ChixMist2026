"use client";

import { useEffect, useState } from "react";
import { Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Modal } from "@/components/ui";
import { DeviceControl } from "@/components/DeviceControl";
import { supabaseBrowser } from "@/lib/supabase/client";
import { fmtDateTime } from "@/lib/format";
import { ORANGE_AT_ZONES, RED_AT_ZONES, THI_CAUTION_MIN, THI_EXTREME_ABOVE, ZONE_STALE_S } from "@/lib/thi";
import { TRUCK_COLUMNS, type Truck } from "@/lib/types";
import { useCommands, useDeviceStatus } from "@/lib/useDevice";

export default function SettingsPage() {
  const { me, isAdmin, loading } = useApp();
  if (loading) return <div className="text-xs text-muted">Loading…</div>;
  return (
    <>
      <h2 className="text-base font-semibold">Settings</h2>
      <div className="grid gap-5 lg:grid-cols-2">
        {me && <ProfileCard />}
        <PasswordCard />
      </div>
      {isAdmin && <PumpControlsCard />}
      {isAdmin && <TrucksCard />}
      <ThresholdsCard />
    </>
  );
}

function ProfileCard() {
  const { me, reload } = useApp();
  const [name, setName] = useState(me?.full_name ?? "");
  const [contact, setContact] = useState(me?.contact_number ?? "");
  const [msg, setMsg] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabaseBrowser()
      .from("profiles")
      .update({ full_name: name || null, contact_number: contact || null })
      .eq("id", me!.id);
    setMsg(error ? error.message : "Saved");
    reload();
  };

  return (
    <form onSubmit={save} className="card space-y-3 p-5">
      <div>
        <h3 className="text-[15px] font-semibold">My Profile</h3>
        <p className="text-[11px] text-muted">
          {me?.email} · <span className="capitalize">{me?.role}</span>
        </p>
      </div>
      <div>
        <label className="label">Full name</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="label">Contact number</label>
        <input className="input" value={contact} onChange={(e) => setContact(e.target.value)} />
      </div>
      <div className="flex items-center justify-end gap-3">
        {msg && <span className="text-[11px] text-muted">{msg}</span>}
        <button className="btn-primary">Save</button>
      </div>
    </form>
  );
}

function PasswordCard() {
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    setMsg(error ? error.message : "Password updated");
    setPw("");
  };
  return (
    <form onSubmit={save} className="card space-y-3 p-5">
      <h3 className="text-[15px] font-semibold">Change Password</h3>
      <div>
        <label className="label">New password</label>
        <input type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} minLength={8} required />
      </div>
      <div className="flex items-center justify-end gap-3">
        {msg && <span className="text-[11px] text-muted">{msg}</span>}
        <button className="btn-primary">Update</button>
      </div>
    </form>
  );
}

function PumpControlsCard() {
  const { truck, isAdmin } = useApp();
  const device = useDeviceStatus(truck?.id);
  const { commands, send } = useCommands(truck?.id);

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-[15px] font-semibold">Pump Controls</h3>
        <p className="text-[11px] text-muted">
          {truck ? `Remote controls for ${truck.code}. Select a different truck from the top bar if needed.` : "Select a truck to control its pumps."}
        </p>
      </div>
      {truck ? (
        <DeviceControl status={device.status} online={device.online} commands={commands} send={send} canControl={isAdmin} />
      ) : (
        <div className="card px-4 py-6 text-center text-xs text-muted">No truck selected.</div>
      )}
    </div>
  );
}

function TrucksCard() {
  const { trucks, reload, driverName } = useApp();
  const [adding, setAdding] = useState(false);
  const [keyFor, setKeyFor] = useState<Truck | null>(null);

  const remove = async (t: Truck) => {
    if (!window.confirm(`Delete ${t.code}? This also deletes all its trips, readings and alerts.`)) return;
    await supabaseBrowser().from("trucks").delete().eq("id", t.id);
    reload();
  };

  return (
    <div className="card overflow-hidden">
      <div className="card-header border-b border-line px-5 py-4">
        <div>
          <h3 className="text-[15px] font-semibold">Trucks &amp; Devices</h3>
          <p className="text-[11px] text-muted">Each truck&apos;s main controller uploads with its own device key.</p>
        </div>
        <button className="btn-primary" onClick={() => setAdding(true)}>
          <Plus className="size-3.5" /> Add Truck
        </button>
      </div>
      <div className="table-wrapper">
        <table className="data-table min-w-[720px]">
          <thead>
            <tr>
              <th className="th">Code</th>
              <th className="th">Name</th>
              <th className="th">Plate Number</th>
              <th className="th">Driver</th>
              <th className="th">Zones</th>
              <th className="th">Last Upload</th>
              <th className="th"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {trucks.length === 0 && (
              <tr>
                <td colSpan={7} className="td py-8 text-center text-xs text-muted">
                  No trucks yet — add one to get a device key.
                </td>
              </tr>
            )}
            {trucks.map((t) => (
              <tr key={t.id}>
                <td className="td font-medium">{t.code}</td>
                <td className="td">{t.name || "—"}</td>
                <td className="td">{t.plate_number || "—"}</td>
                <td className="td">{driverName(t.driver_id)}</td>
                <td className="td">{t.zones}</td>
                <td className="td text-xs text-muted">{fmtDateTime(t.last_seen_at)}</td>
                <td className="td">
                  <div className="flex justify-end gap-2">
                    <button className="btn" onClick={() => setKeyFor(t)}>
                      <KeyRound className="size-3.5" /> Device key
                    </button>
                    <button className="btn text-bad" onClick={() => remove(t)} aria-label={`Delete ${t.code}`}>
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {adding && <AddTruck onClose={() => setAdding(false)} onDone={(t) => { setAdding(false); reload(); setKeyFor(t); }} />}
      {keyFor && <DeviceKey truck={keyFor} onClose={() => setKeyFor(null)} />}
    </div>
  );
}

function AddTruck({ onClose, onDone }: { onClose: () => void; onDone: (t: Truck) => void }) {
  const [f, setF] = useState({ code: "", name: "", plate_number: "", zones: "4" });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data, error } = await supabaseBrowser()
      .from("trucks")
      .insert({ code: f.code.trim(), name: f.name || null, plate_number: f.plate_number || null, zones: Number(f.zones) || 4 })
      .select(TRUCK_COLUMNS)
      .single();
    if (error) return setError(error.message);
    onDone(data as Truck);
  };

  return (
    <Modal title="Add Truck" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Truck code</label>
          <input className="input" value={f.code} onChange={set("code")} placeholder="TRK-0123" required />
        </div>
        <div>
          <label className="label">Plate number</label>
          <input className="input" value={f.plate_number} onChange={set("plate_number")} />
        </div>
        <div>
          <label className="label">Truck name</label>
          <input className="input" value={f.name} onChange={set("name")} />
        </div>
        <div>
          <label className="label">Sensor zones</label>
          <input type="number" min={1} max={8} className="input" value={f.zones} onChange={set("zones")} />
        </div>
        {error && <p className="text-xs text-bad sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn-primary">Add</button>
        </div>
      </form>
    </Modal>
  );
}

function DeviceKey({ truck, onClose }: { truck: Truck; onClose: () => void }) {
  const [key, setKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    supabaseBrowser()
      .rpc("truck_device_key", { t: truck.id })
      .then(({ data, error }) => (error ? setError(error.message) : setKey(data as string)));
  }, [truck.id]);

  const rotate = async () => {
    if (!window.confirm("Issue a new key? The controller stops uploading until you put the new key in its config.")) return;
    const { data, error } = await supabaseBrowser().rpc("rotate_device_key", { t: truck.id });
    if (error) setError(error.message);
    else setKey(data as string);
  };

  const url = `${origin}/api/ingest`;
  const copy = (s: string) => navigator.clipboard?.writeText(s);

  return (
    <Modal title={`Device key — ${truck.code}`} onClose={onClose}>
      <div className="space-y-3 text-xs">
        <p className="text-muted">
          Put these in the main controller firmware. It uploads the lines of <code>/queue.jsonl</code> as the request body.
        </p>
        <div>
          <div className="label">Upload URL</div>
          <div className="flex gap-2">
            <code className="input truncate">POST {url}</code>
            <button className="btn" onClick={() => copy(url)} aria-label="Copy URL"><Copy className="size-3.5" /></button>
          </div>
        </div>
        <div>
          <div className="label">Header</div>
          <div className="flex gap-2">
            <code className="input truncate">Authorization: Bearer {key ?? "…"}</code>
            <button className="btn" onClick={() => key && copy(key)} aria-label="Copy key"><Copy className="size-3.5" /></button>
          </div>
        </div>
        {error && <p className="text-bad">{error}</p>}
        <div className="flex justify-between">
          <button className="btn text-bad" onClick={rotate}>Generate new key</button>
          <button className="btn-primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </Modal>
  );
}

function ThresholdsCard() {
  return (
    <div className="card p-5 text-xs">
      <h3 className="mb-2 text-[15px] font-semibold">System Rules (from the proposal)</h3>
      <ul className="list-disc space-y-1 pl-5 text-muted">
        <li>THI = Tdb − (0.31 − 0.31·RH)(Tdb − 14.4), RH as a fraction.</li>
        <li>Optimal THI &lt; {THI_CAUTION_MIN} · Caution {THI_CAUTION_MIN}–{THI_EXTREME_ABOVE} · Extreme &gt; {THI_EXTREME_ABOVE}. A zone is &quot;hot&quot; at THI ≥ {THI_CAUTION_MIN}.</li>
        <li>Truck status: Green 0–1 hot zones · Orange {ORANGE_AT_ZONES} · Red {RED_AT_ZONES}+ (Critical alert).</li>
        <li>Readings are recorded every 15 s on the controller; a zone with no reading for {ZONE_STALE_S} s shows as offline here.</li>
        <li>
          Misting runs in cycles: when enough zones reach the &quot;Mist ON&quot; THI for the start delay, the pumps mist
          for the misting duration, then rest for the cooldown (even if the THI is still extreme), and repeat until the THI
          falls to the &quot;Mist OFF&quot; level. The THI levels, start delay, duration, cooldown, zones needed and the THI
          formula are all set on the controller (Wi-Fi page at 192.168.4.1/settings).
        </li>
      </ul>
    </div>
  );
}
