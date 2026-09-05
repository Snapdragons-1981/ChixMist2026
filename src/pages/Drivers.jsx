import { useState, useEffect } from 'react'
import { collection, query, orderBy, onSnapshot, where, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import StatusBadge from '../components/ui/StatusBadge'
import TopBar from '../components/layout/TopBar'
import { useToast } from '../components/ui/Toast'
import { useTruck } from '../contexts/TruckContext'

export default function Drivers() {
  const { truck, driver, drivers, trucks, primaryTruckId } = useTruck()
  const [trips, setTrips] = useState([])
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ name: '', employee_id: '', phone: '', address: '', age: '', contact: '', id_no: '', email: '' })
  const toast = useToast()

  useEffect(() => {
    let q = query(collection(db, 'trips'), where('status', '==', 'active'))
    if (primaryTruckId) q = query(q, where('truck_id', '==', primaryTruckId))
    const unsubTrips = onSnapshot(q, (s) => setTrips(s.docs.map(d => ({ id: d.id, ...d.data() }))))
    return () => unsubTrips()
  }, [primaryTruckId])

  const isActive = driver ? trips.some(t => t.driver_id === driver.id) : false
  const plate = truck?.plate_number || truck?.id || '—'

  function startEdit() {
    setForm({
      name: driver?.name || '',
      employee_id: driver?.employee_id || '',
      phone: driver?.phone || '',
      address: driver?.address || '',
      age: driver?.age || '',
      contact: driver?.contact || '',
      id_no: driver?.id_no || '',
      email: driver?.email || '',
    })
    setEditing(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    try {
      if (driver?.id) {
        await updateDoc(doc(db, 'drivers', driver.id), {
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

  const initials = (driver?.name || '?').split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase()

  return (
    <>
      <TopBar title="Drivers" />
      <div className="p-6 space-y-6">
        {/* Driver Card */}
        {!editing ? (
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-sm max-w-2xl">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-16 h-16 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-xl font-bold text-gray-500 dark:text-gray-300 flex-shrink-0">{initials}</div>
              <div>
                <h2 className="text-lg font-bold dark:text-white">{driver?.name || 'No driver assigned'}</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">{driver?.employee_id || '—'} · Assigned to {plate}</p>
              </div>
              <StatusBadge status={isActive ? 'active' : 'inactive'} className="ml-auto" />
            </div>

            {driver ? (
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-gray-400 uppercase mb-1">Address</p>
                  <p className="text-gray-700 dark:text-gray-300">{driver.address || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400 uppercase mb-1">Contact Number</p>
                  <p className="text-gray-700 dark:text-gray-300">{driver.contact || driver.phone || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400 uppercase mb-1">Age</p>
                  <p className="text-gray-700 dark:text-gray-300">{driver.age || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400 uppercase mb-1">ID No.</p>
                  <p className="text-gray-700 dark:text-gray-300">{driver.id_no || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400 uppercase mb-1">Email</p>
                  <p className="text-gray-700 dark:text-gray-300">{driver.email || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400 uppercase mb-1">Status</p>
                  <p className="text-gray-700 dark:text-gray-300">{isActive ? 'On trip' : 'At base'}</p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-400 dark:text-gray-500 mb-4">No driver is currently assigned to the monitored truck. Add one below.</p>
            )}

            <button onClick={startEdit} className="mt-5 bg-primary-900 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors">
              {driver ? 'Edit Driver' : 'Add Driver'}
            </button>
          </div>
        ) : (
          /* Edit/Add Form */
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-sm max-w-2xl">
            <h3 className="text-sm font-semibold mb-4 dark:text-white">{driver ? 'Edit Driver' : 'Add Driver'}</h3>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Name</label>
                  <input type="text" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Employee ID</label>
                  <input type="text" value={form.employee_id} onChange={e => setForm({ ...form, employee_id: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" required />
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
                <div>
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
        )}
      </div>
    </>
  )
}
