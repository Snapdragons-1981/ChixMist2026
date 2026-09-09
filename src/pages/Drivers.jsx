import { useState, useEffect } from 'react'
import { collection, query, onSnapshot, where, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import StatusBadge from '../components/ui/StatusBadge'
import TopBar from '../components/layout/TopBar'
import { useToast } from '../components/ui/Toast'
import { useTruck } from '../contexts/TruckContext'

function initialsOf(name) {
  return (name || '?').split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase()
}

export default function Drivers() {
  const { truck, driver, drivers, trucks, primaryTruckId } = useTruck()
  const [trips, setTrips] = useState([])
  const [editing, setEditing] = useState(false)
  const [editingDriver, setEditingDriver] = useState(null)
  const [form, setForm] = useState({ name: '', employee_id: '', phone: '', address: '', age: '', contact: '', id_no: '', email: '' })
  const toast = useToast()

  useEffect(() => {
    let q = query(collection(db, 'trips'), where('status', '==', 'active'))
    if (primaryTruckId) q = query(q, where('truck_id', '==', primaryTruckId))
    const unsubTrips = onSnapshot(q, (s) => setTrips(s.docs.map(d => ({ id: d.id, ...d.data() }))))
    return () => unsubTrips()
  }, [primaryTruckId])

  const truckName = (id) => {
    if (!id) return 'Unassigned'
    const t = trucks.find(x => x.id === id)
    return t?.plate_number || id
  }

  const isActive = driver ? trips.some(t => t.driver_id === driver.id) : false
  const plate = truck?.plate_number || truck?.id || '—'
  const others = driver ? drivers.filter(d => (d.id || d.user_id) !== driver.id) : drivers

  function startAdd() {
    setEditingDriver(null)
    setForm({ name: '', employee_id: '', phone: '', address: '', age: '', contact: '', id_no: '', email: '' })
    setEditing(true)
  }

  function startEdit(d) {
    setEditingDriver(d)
    setForm({
      name: d?.name || '',
      employee_id: d?.employee_id || '',
      phone: d?.phone || '',
      address: d?.address || '',
      age: d?.age || '',
      contact: d?.contact || '',
      id_no: d?.id_no || '',
      email: d?.email || '',
    })
    setEditing(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    try {
      if (editingDriver) {
        await updateDoc(doc(db, 'drivers', editingDriver.id), {
          name: form.name,
          employee_id: form.employee_id,
          phone: form.phone,
          address: form.address,
          age: parseInt(form.age) || 0,
          contact: form.contact,
          id_no: form.id_no,
          email: form.email,
          updated_at: serverTimestamp(),
        })
        toast.success('Driver updated')
      } else {
        await addDoc(collection(db, 'drivers'), {
          name: form.name,
          employee_id: form.employee_id,
          phone: form.phone,
          address: form.address,
          age: parseInt(form.age) || 0,
          contact: form.contact,
          id_no: form.id_no,
          email: form.email,
          assigned_truck_id: primaryTruckId || '',
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
          deleted: false,
        })
        toast.success('Driver added')
      }
      setEditing(false)
    } catch (err) { toast.error(err.message) }
  }

  async function handleAssign(d) {
    try {
      if (driver) {
        await updateDoc(doc(db, 'drivers', driver.id), { assigned_truck_id: '', updated_at: serverTimestamp() })
      }
      await updateDoc(doc(db, 'drivers', d.id), { assigned_truck_id: primaryTruckId, updated_at: serverTimestamp() })
      toast.success(`${d.name} assigned to ${plate}`)
    } catch (err) { toast.error(err.message) }
  }

  function DriverCard({ d, assigned, onAssign, onEdit }) {
    const active = assigned && trips.some(t => t.driver_id === d.id)
    return (
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-sm font-bold text-gray-500 dark:text-gray-300 flex-shrink-0">{initialsOf(d.name)}</div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold dark:text-white truncate">{d.name || '—'}</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">{d.employee_id || '—'} · {d.email || '—'}</p>
          </div>
          {assigned ? <StatusBadge status={active ? 'active' : 'inactive'} /> : <StatusBadge status="idle" />}
        </div>

        <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
          {assigned ? (
            <>Assigned to <span className="font-semibold text-gray-700 dark:text-gray-300">{plate}</span> · {active ? 'On trip' : 'At base'}</>
          ) : (
            <>Assigned to <span className="font-semibold text-gray-700 dark:text-gray-300">{truckName(d.assigned_truck_id)}</span></>
          )}
        </p>

        <div className="flex items-center justify-between gap-2 pt-1">
          {assigned ? (
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">✓ Currently assigned</span>
          ) : (
            <button
              onClick={() => onAssign(d)}
              disabled={!primaryTruckId}
              className="text-xs font-semibold text-white bg-primary-900 hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed px-3 py-1.5 rounded-lg transition-colors"
            >
              Assign to {plate}
            </button>
          )}
          <button onClick={() => onEdit(d)} className="text-xs font-medium text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 px-3 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
            Edit
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <TopBar title="Drivers" />
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold dark:text-white">Drivers — {plate}</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">{drivers.length} registered · {driver ? '1 assigned' : '0 assigned'}</p>
          </div>
          <button onClick={startAdd} className="bg-primary-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors">+ Add Driver</button>
        </div>

        {/* Assigned driver */}
        <div>
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Assigned to this truck</h3>
          {driver ? (
            <div className="max-w-2xl">
              <DriverCard d={driver} assigned onAssign={handleAssign} onEdit={startEdit} />
            </div>
          ) : (
            <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-6 text-center shadow-sm max-w-2xl">
              <p className="text-3xl mb-2">🚚</p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">No driver assigned to this truck yet.</p>
              <p className="text-xs text-gray-400 dark:text-gray-500">Sign-ups from the mobile app appear below — use "Assign to this truck" to link a driver.</p>
            </div>
          )}
        </div>

        {/* All drivers */}
        <div>
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">All Drivers</h3>
          {others.length === 0 ? (
            <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-8 text-center shadow-sm">
              <p className="text-3xl mb-2">👥</p>
              <p className="text-sm text-gray-500 dark:text-gray-400">No other drivers on file.</p>
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">Registered drivers from the ChixMist Driver app will show up here automatically.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {others.map(d => (
                <DriverCard key={d.id || d.user_id} d={d} assigned={false} onAssign={handleAssign} onEdit={startEdit} />
              ))}
            </div>
          )}
        </div>

        {/* Add/Edit Form */}
        {editing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
            <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              <h3 className="text-sm font-semibold mb-4 dark:text-white">{editingDriver ? 'Edit Driver' : 'Add Driver'}</h3>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Name</label>
                    <input type="text" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" required />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Employee ID</label>
                    <input type="text" value={form.employee_id} onChange={e => setForm({ ...form, employee_id: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Contact Number</label>
                    <input type="tel" value={form.contact} onChange={e => setForm({ ...form, contact: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Address</label>
                    <input type="text" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Age</label>
                    <input type="number" value={form.age} onChange={e => setForm({ ...form, age: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" min="18" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">ID No.</label>
                    <input type="text" value={form.id_no} onChange={e => setForm({ ...form, id_no: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" />
                  </div>
                  <div className="col-span-2 md:col-span-3">
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Email</label>
                    <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setEditing(false)} className="border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">Cancel</button>
                  <button type="submit" className="bg-primary-900 text-white px-6 py-2 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors">Save Driver</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </>
  )
}