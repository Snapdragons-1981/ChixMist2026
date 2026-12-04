"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Modal, StatCard } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { initials } from "@/lib/format";
import type { Profile, Role } from "@/lib/types";

export default function DriversPage() {
  const { profiles, trucks, isAdmin, isStaff, me, reload, loading } = useApp();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [roleFilter, setRoleFilter] = useState<"driver" | "all">("driver");

  if (loading) return <div className="text-xs text-muted">Loading…</div>;

  const isOperator = me?.role === "operator";
  const people = Object.values(profiles).filter((p) => {
    if (!isStaff) return p.id === me?.id || (me?.role === "driver" && p.id === me.operator_id);
    if (roleFilter === "driver") return p.role === "driver";
    return true;
  });
  const truckOf = (id: string) => trucks.find((t) => t.driver_id === id);
  const operatorName = (id: string | null | undefined) => (id ? profiles[id]?.full_name || profiles[id]?.email || "—" : "—");
  const canEdit = (p: Profile) => isAdmin || p.id === me?.id || (isOperator && p.role === "driver" && p.operator_id === me?.id);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Drivers</h2>
          <p className="text-[11px] text-muted">{people.length} shown · truck assignment and driver information</p>
        </div>
        {isStaff && (
          <div className="flex gap-2">
            <select className="filter-select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}>
              <option value="driver">Drivers</option>
              <option value="all">All users</option>
            </select>
            {isAdmin && (
              <button className="btn-primary" onClick={() => setAdding(true)}>
                <Plus className="size-3.5" /> Add Driver
              </button>
            )}
          </div>
        )}
      </div>

      <div className="kpi-row">
        <StatCard label="Total Drivers" value={people.filter((p) => p.role === "driver").length} />
        <StatCard label="Assigned to Truck" value={people.filter((p) => p.role === "driver" && truckOf(p.id)).length} />
        <StatCard label="Unassigned" value={people.filter((p) => p.role === "driver" && !truckOf(p.id)).length} />
      </div>

      <div className="card overflow-hidden">
        <div className="table-wrapper">
          <table className="data-table min-w-[920px]">
            <thead>
            <tr>
              <th className="th">Name</th>
              <th className="th">Role</th>
              <th className="th">Employee ID</th>
              <th className="th">Contact Number</th>
              <th className="th">Assigned Truck</th>
              <th className="th">Assigned Operator</th>
              <th className="th">Plate Number</th>
              <th className="th"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {people.length === 0 && (
              <tr>
                <td colSpan={8} className="td py-10 text-center text-xs text-muted">
                  No users found.
                </td>
              </tr>
            )}
            {people.map((p) => {
              const t = truckOf(p.id);
              return (
                <tr key={p.id}>
                  <td className="td">
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-8 place-items-center rounded-full bg-panel-2 text-[11px] font-semibold">
                        {initials(p.full_name)}
                      </span>
                      <div>
                        <div className="font-medium">{p.full_name || "—"}</div>
                        <div className="text-[11px] text-muted">{p.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="td">
                    <span className="rounded bg-info/15 px-2 py-0.5 text-[10px] font-medium capitalize text-info">{p.role}</span>
                  </td>
                  <td className="td">{p.employee_id || "—"}</td>
                  <td className="td">{p.contact_number || "—"}</td>
                  <td className="td">{t ? `${t.code}${t.name ? ` · ${t.name}` : ""}` : "—"}</td>
                  <td className="td">{p.role === "driver" ? operatorName(p.operator_id) : "—"}</td>
                  <td className="td">{t?.plate_number || "—"}</td>
                  <td className="td text-right">
                    {canEdit(p) && (
                      <button className="btn" onClick={() => setEditing(p)}>
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          </table>
        </div>
      </div>

      {adding && <AddDriver onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />}
      {editing && <EditDriver p={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); reload(); }} />}
    </>
  );
}

function AddDriver({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ full_name: "", email: "", password: "", role: "driver", employee_id: "", contact_number: "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/drivers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const j = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return setError(j.error ?? "Failed");
    onDone();
  };

  return (
    <Modal title="Add Driver / User" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Full name</label>
          <input className="input" value={f.full_name} onChange={set("full_name")} required />
        </div>
        <div>
          <label className="label">Email (used to log in)</label>
          <input type="email" className="input" value={f.email} onChange={set("email")} required />
        </div>
        <div>
          <label className="label">Temporary password</label>
          <input type="text" className="input" value={f.password} onChange={set("password")} minLength={8} required />
        </div>
        <div>
          <label className="label">Employee ID</label>
          <input className="input" value={f.employee_id} onChange={set("employee_id")} />
        </div>
        <div>
          <label className="label">Contact number</label>
          <input className="input" value={f.contact_number} onChange={set("contact_number")} />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Role</label>
          <select className="input" value={f.role} onChange={set("role")}>
            <option value="driver">Driver — sees only the assigned truck</option>
            <option value="operator">Operator — sees all trucks, manages trips</option>
            <option value="admin">Admin — full access</option>
          </select>
        </div>
        {error && <p className="text-xs text-bad sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? "Creating…" : "Create"}</button>
        </div>
      </form>
    </Modal>
  );
}

function EditDriver({ p, onClose, onDone }: { p: Profile; onClose: () => void; onDone: () => void }) {
  const { isAdmin, me, trucks, profiles } = useApp();
  const isOperator = me?.role === "operator";
  const current = trucks.find((t) => t.driver_id === p.id);
  const operators = Object.values(profiles).filter((x) => x.role === "operator" || x.role === "admin");
  const canManageAssignments = isAdmin || (isOperator && p.role === "driver");
  const [f, setF] = useState({
    full_name: p.full_name ?? "",
    employee_id: p.employee_id ?? "",
    contact_number: p.contact_number ?? "",
    address: p.address ?? "",
    age: p.age?.toString() ?? "",
    id_number: p.id_number ?? "",
    role: p.role as Role,
    truck_id: current?.id ?? "",
    operator_id: p.operator_id ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const supabase = supabaseBrowser();
    const patch: Partial<Profile> = {
      full_name: f.full_name || null,
      employee_id: f.employee_id || null,
      contact_number: f.contact_number || null,
      address: f.address || null,
      age: f.age ? Number(f.age) : null,
      id_number: f.id_number || null,
    };
    if (isAdmin) patch.role = f.role;
    if (canManageAssignments && p.role === "driver") patch.operator_id = f.operator_id || null;
    const { data: updated, error: e1 } = await supabase
      .from("profiles")
      .update(patch)
      .eq("id", p.id)
      .select("id")
      .maybeSingle();
    if (e1) {
      setSaving(false);
      return setError(e1.message);
    }
    if (!updated) {
      setSaving(false);
      return setError("Save blocked: missing permission or profile not found. Run the latest Supabase schema/RLS SQL.");
    }
    if (isAdmin && f.truck_id !== (current?.id ?? "")) {
      if (current) await supabase.from("trucks").update({ driver_id: null }).eq("id", current.id);
      if (f.truck_id) {
        const { error: e2 } = await supabase.from("trucks").update({ driver_id: p.id }).eq("id", f.truck_id);
        if (e2) {
          setSaving(false);
          return setError(e2.message);
        }
      }
    }
    setSaving(false);
    onDone();
  };

  return (
    <Modal title={`Edit ? ${p.full_name || p.email}`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Full name</label>
          <input className="input" value={f.full_name} onChange={set("full_name")} />
        </div>
        <div>
          <label className="label">Employee ID</label>
          <input className="input" value={f.employee_id} onChange={set("employee_id")} />
        </div>
        <div>
          <label className="label">Contact number</label>
          <input className="input" value={f.contact_number} onChange={set("contact_number")} />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Address</label>
          <input className="input" value={f.address} onChange={set("address")} />
        </div>
        <div>
          <label className="label">Age</label>
          <input type="number" min={16} max={99} className="input" value={f.age} onChange={set("age")} />
        </div>
        <div>
          <label className="label">ID number</label>
          <input className="input" value={f.id_number} onChange={set("id_number")} />
        </div>
        {isAdmin && (
          <div>
            <label className="label">Role</label>
            <select className="input" value={f.role} onChange={set("role")}>
              <option value="driver">Driver</option>
              <option value="operator">Operator</option>
              <option value="admin">Admin</option>
            </select>
          </div>
        )}
        {canManageAssignments && p.role === "driver" && (
          <div>
            <label className="label">Operator assigned to this driver</label>
            <select className="input" value={f.operator_id} onChange={set("operator_id")}>
              <option value="">? None ?</option>
              {operators.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.full_name || o.email} ({o.role})
                </option>
              ))}
            </select>
          </div>
        )}
        {isAdmin && (
          <div>
            <label className="label">Assigned truck</label>
            <select className="input" value={f.truck_id} onChange={set("truck_id")}>
              <option value="">? None ?</option>
              {trucks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code}
                  {t.driver_id && t.driver_id !== p.id ? " (has a driver)" : ""}
                </option>
              ))}
            </select>
          </div>
        )}
        {error && <p className="text-xs text-bad sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? "Saving?" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}
