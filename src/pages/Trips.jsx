import { useState, useEffect } from 'react'
import { collection, query, orderBy, onSnapshot, where, addDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import { formatDate, toDate } from '../utils/helpers'
import StatusBadge from '../components/ui/StatusBadge'
import DataTable from '../components/ui/DataTable'
import Modal from '../components/ui/Modal'
import { useToast } from '../components/ui/Toast'
import TopBar from '../components/layout/TopBar'
import { useTruck } from '../contexts/TruckContext'

export default function Trips() {
  const { truck, truckReadings, driver } = useTruck()
  const [trips, setTrips] = useState([])
  const [filterStatus, setFilterStatus] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({ start_time: '', end_time: '', chicken_count: '', departure_weight: '', arrival_weight: '', status: 'active' })
  const toast = useToast()

  useEffect(() => {
    let q = query(collection(db, 'trips'), orderBy('created_at', 'desc'))
    const truckId = truck?.id
    if (truckId) q = query(q, where('truck_id', '==', truckId))
    const unsubTrips = onSnapshot(q, (s) => setTrips(s.docs.map(d => ({ id: d.id, ...d.data() }))))
    return () => unsubTrips()
  }, [truck?.id])

  const today = new Date().toDateString()
  const todayTrips = trips.filter(t => {
    const d = toDate(t.start_time)
    return d && d.toDateString() === today
  })

  let filtered = [...trips]
  if (filterStatus) filtered = filtered.filter(t => t.status === filterStatus)

  async function handleAddTrip(e) {
    e.preventDefault()
    if (!form.start_time) { toast.error('Start time required'); return }
    try {
      await addDoc(collection(db, 'trips'), {
        truck_id: truck?.id || '',
        driver_id: driver?.id || '',
        start_time: new Date(form.start_time),
        end_time: form.end_time ? new Date(form.end_time) : null,
        chicken_count: parseInt(form.chicken_count) || 0,
        departure_weight: parseFloat(form.departure_weight) || 0,
        arrival_weight: parseFloat(form.arrival_weight) || 0,
        status: form.status,
        offline_data_synced: false,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
        deleted: false,
      })
      toast.success('Trip added')
      setShowModal(false)
      setForm({ start_time: '', end_time: '', chicken_count: '', departure_weight: '', arrival_weight: '', status: 'active' })
    } catch (err) { toast.error(err.message) }
  }

  const columns = [
    { key: 'start_time', label: 'Start Time', render: (v) => formatDate(v) },
    { key: 'end_time', label: 'End Time', render: (v) => formatDate(v) },
    { key: 'chicken_count', label: 'Chickens', render: (v) => v || '—' },
    { key: 'departure_weight', label: 'Dep. Weight', render: (v) => v ? `${v} kg` : '—' },
    { key: 'arrival_weight', label: 'Arr. Weight', render: (v) => v ? `${v} kg` : '—' },
    { key: 'status', label: 'Status', render: (_, r) => <StatusBadge status={r.status} /> },
  ]

  const plate = truck?.plate_number || truck?.id || '—'

  return (
    <>
      <TopBar title="Trips" />
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold dark:text-white">Trips — {plate}</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">Driver: {driver?.name || '—'}</p>
          </div>
          <div className="flex items-center gap-2">
            <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="px-3 py-2 rounded-full border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white text-sm text-gray-600">
              <option value="">All Status</option>
              <option value="active">In Progress</option>
              <option value="completed">Completed</option>
              <option value="idle">Cancelled</option>
            </select>
            <button onClick={() => setShowModal(true)} className="bg-primary-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors">+ Add New Trip</button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm text-center">
            <p className="text-xs font-medium text-gray-400 uppercase mb-1">Trips Today</p>
            <p className="text-3xl font-bold dark:text-white">{todayTrips.length}</p>
          </div>
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm text-center">
            <p className="text-xs font-medium text-gray-400 uppercase mb-1">In Progress</p>
            <p className="text-3xl font-bold dark:text-white">{todayTrips.filter(t => t.status === 'active').length}</p>
          </div>
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm text-center">
            <p className="text-xs font-medium text-gray-400 uppercase mb-1">Completed</p>
            <p className="text-3xl font-bold dark:text-white">{todayTrips.filter(t => t.status === 'completed').length}</p>
          </div>
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm text-center">
            <p className="text-xs font-medium text-gray-400 uppercase mb-1">Zones Reporting</p>
            <p className="text-3xl font-bold dark:text-white">{truckReadings.length ? new Set(truckReadings.map(r => r.zone)).size : 0}</p>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm">
          <DataTable columns={columns} data={filtered} emptyText="No trips recorded" />
        </div>

        {/* Add Trip Modal */}
        <Modal open={showModal} onClose={() => setShowModal(false)} title="Add New Trip">
          <form onSubmit={handleAddTrip} className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600 dark:text-gray-300">Truck</span>
              <span className="font-semibold dark:text-white">{plate}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600 dark:text-gray-300">Driver</span>
              <span className="font-semibold dark:text-white">{driver?.name || '—'}</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Start Time</label>
                <input type="datetime-local" value={form.start_time} onChange={e => setForm({ ...form, start_time: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" required />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">End Time</label>
                <input type="datetime-local" value={form.end_time} onChange={e => setForm({ ...form, end_time: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Chickens</label>
                <input type="number" value={form.chicken_count} onChange={e => setForm({ ...form, chicken_count: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" min="0" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Dep. Weight (kg)</label>
                <input type="number" value={form.departure_weight} onChange={e => setForm({ ...form, departure_weight: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" min="0" step="0.1" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Arr. Weight (kg)</label>
                <input type="number" value={form.arrival_weight} onChange={e => setForm({ ...form, arrival_weight: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" min="0" step="0.1" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Status</label>
              <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm">
                <option value="active">In Progress</option>
                <option value="completed">Completed</option>
                <option value="idle">Cancelled</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">Cancel</button>
              <button type="submit" className="bg-primary-900 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors">Add Trip</button>
            </div>
          </form>
        </Modal>
      </div>
    </>
  )
}
