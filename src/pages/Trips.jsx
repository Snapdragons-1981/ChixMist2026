import { useState, useEffect } from 'react'
import { collection, query, orderBy, onSnapshot, where, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import { formatDateTime, toDate } from '../utils/helpers'
import StatusBadge from '../components/ui/StatusBadge'
import DataTable from '../components/ui/DataTable'
import Modal from '../components/ui/Modal'
import ExportMenu from '../components/ui/ExportMenu'
import { useToast } from '../components/ui/Toast'
import TopBar from '../components/layout/TopBar'
import { useTruck } from '../contexts/TruckContext'
import { useAuth } from '../contexts/AuthContext'

const EMPTY_FORM = {
  start_time: '',
  end_time: '',
  chicken_count: '',
  departure_weight: '',
  arrival_weight: '',
  farm_start: '',
  destination: '',
  previous_origin: '',
  status: 'active',
}

export default function Trips() {
  const { truck, truckReadings, driver } = useTruck()
  const { userProfile } = useAuth()
  const [trips, setTrips] = useState([])
  const [filterStatus, setFilterStatus] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editId, setEditId] = useState(null)
  const [viewing, setViewing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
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

  const creatorName = userProfile
    ? `${userProfile.first_name || ''} ${userProfile.last_name || ''}`.trim() || userProfile.username || userProfile.id
    : ''

  function startAdd() {
    setEditing(false)
    setEditId(null)
    setForm(EMPTY_FORM)
    setShowModal(true)
  }

  function startEdit(trip) {
    setEditing(true)
    setEditId(trip.id)
    setForm({
      start_time: toDate(trip.start_time) ? toDateTimeLocal(toDate(trip.start_time)) : '',
      end_time: toDate(trip.end_time) ? toDateTimeLocal(toDate(trip.end_time)) : '',
      chicken_count: trip.chicken_count ?? '',
      departure_weight: trip.departure_weight ?? '',
      arrival_weight: trip.arrival_weight ?? '',
      farm_start: trip.farm_start || '',
      destination: trip.destination || '',
      previous_origin: trip.previous_origin || '',
      status: trip.status || 'active',
    })
    setShowModal(true)
  }

  function toDateTimeLocal(date) {
    const pad = n => String(n).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
  }

  async function handleSaveTrip(e) {
    e.preventDefault()
    if (!form.start_time) { toast.error('Start time required'); return }
    const payload = {
      truck_id: truck?.id || '',
      driver_id: driver?.id || '',
      start_time: new Date(form.start_time),
      end_time: form.end_time ? new Date(form.end_time) : null,
      chicken_count: parseInt(form.chicken_count) || 0,
      departure_weight: parseFloat(form.departure_weight) || 0,
      arrival_weight: parseFloat(form.arrival_weight) || 0,
      farm_start: form.farm_start || '',
      destination: form.destination || '',
      previous_origin: form.previous_origin || '',
      status: form.status,
      updated_at: serverTimestamp(),
    }
    try {
      if (editing) {
        await updateDoc(doc(db, 'trips', editId), payload)
        toast.success('Trip updated')
      } else {
        await addDoc(collection(db, 'trips'), {
          ...payload,
          offline_data_synced: false,
          created_at: serverTimestamp(),
          created_by: userProfile?.id || '',
          created_by_name: creatorName || 'Unknown',
          deleted: false,
        })
        toast.success('Trip added')
      }
      setShowModal(false)
      setForm(EMPTY_FORM)
    } catch (err) { toast.error(err.message) }
  }

  function handleView(trip) {
    setViewing(trip)
  }

  const columns = [
    { key: 'start_time', label: 'Start Time', render: (v) => formatDateTime(v) },
    { key: 'end_time', label: 'End Time', render: (v) => formatDateTime(v) },
    { key: 'farm_start', label: 'Farm / Start', render: (v) => v || '—' },
    { key: 'destination', label: 'Destination', render: (v) => v || '—' },
    { key: 'chicken_count', label: 'Number of Chickens', render: (v) => v || '—' },
    { key: 'departure_weight', label: 'Dep. Weight', render: (v) => v ? `${v} kg` : '—' },
    { key: 'arrival_weight', label: 'Arr. Weight', render: (v) => v ? `${v} kg` : '—' },
    { key: 'created_by_name', label: 'Created By', render: (v) => v || '—' },
    { key: 'status', label: 'Status', render: (_, r) => <StatusBadge status={r.status} /> },
  ]

  const exportRows = filtered.map(t => ({
    'Start Time': formatDateTime(t.start_time),
    'End Time': formatDateTime(t.end_time),
    'Farm / Starting Location': t.farm_start || '',
    'Destination': t.destination || '',
    'Previous / Origin Location': t.previous_origin || '',
    'Number of Chickens': t.chicken_count ?? '',
    'Departure Weight (kg)': t.departure_weight ?? '',
    'Arrival Weight (kg)': t.arrival_weight ?? '',
    'Created By': t.created_by_name || '',
    'Status': t.status || '',
  }))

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
            <ExportMenu rows={exportRows} filename={`trips-${plate}`} title={`Trips — ${plate}`} subtitle={`Driver: ${driver?.name || '—'} · Generated ${new Date().toLocaleString()}`} />
            <button onClick={startAdd} className="bg-primary-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors">+ Add New Trip</button>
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

        {/* Trip Actions hint */}
        <p className="text-xs text-gray-400 dark:text-gray-500">Click any row to view trip details.</p>

        {/* Table */}
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm">
          <DataTable columns={columns} data={filtered} onRowClick={handleView} emptyText="No trips recorded" />
        </div>

        {/* Add/Edit Trip Modal */}
        <Modal open={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Trip' : 'Add New Trip'}>
          <form onSubmit={handleSaveTrip} className="space-y-4">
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
            <div>
              <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Farm / Starting Location</label>
              <input type="text" value={form.farm_start} onChange={e => setForm({ ...form, farm_start: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" placeholder="e.g. Farm A" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Where to Go / Destination</label>
              <input type="text" value={form.destination} onChange={e => setForm({ ...form, destination: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" placeholder="e.g. Processing Plant" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Previous / Origin Location</label>
              <input type="text" value={form.previous_origin} onChange={e => setForm({ ...form, previous_origin: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" placeholder="e.g. Farm B" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Number of Chickens</label>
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
            {!editing && creatorName && (
              <p className="text-xs text-gray-400 dark:text-gray-500">This trip will be recorded as created by <span className="font-semibold dark:text-gray-300">{creatorName}</span>.</p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">Cancel</button>
              <button type="submit" className="bg-primary-900 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors">{editing ? 'Save Changes' : 'Add Trip'}</button>
            </div>
          </form>
        </Modal>

        {/* View Trip Details Modal */}
        <Modal open={!!viewing} onClose={() => setViewing(null)} title="Trip Details">
          {viewing && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="col-span-2">
                  <p className="text-xs text-gray-400 uppercase mb-1">Start</p>
                  <p className="text-gray-700 dark:text-gray-300">{formatDateTime(viewing.start_time)}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-gray-400 uppercase mb-1">End</p>
                  <p className="text-gray-700 dark:text-gray-300">{formatDateTime(viewing.end_time)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400 uppercase mb-1">Status</p>
                  <StatusBadge status={viewing.status} />
                </div>
                <div>
                  <p className="text-xs text-gray-400 uppercase mb-1">Created By</p>
                  <p className="text-gray-700 dark:text-gray-300">{viewing.created_by_name || '—'}</p>
                </div>
              </div>
              <div className="border-t border-gray-100 dark:border-gray-800 pt-3">
                <p className="text-xs text-gray-400 uppercase mb-2">Location</p>
                <div className="grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-gray-400 uppercase mb-1">Farm / Start</p>
                    <p className="text-gray-700 dark:text-gray-300">{viewing.farm_start || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 uppercase mb-1">Destination</p>
                    <p className="text-gray-700 dark:text-gray-300">{viewing.destination || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 uppercase mb-1">Previous / Origin</p>
                    <p className="text-gray-700 dark:text-gray-300">{viewing.previous_origin || '—'}</p>
                  </div>
                </div>
              </div>
              <div className="border-t border-gray-100 dark:border-gray-800 pt-3">
                <p className="text-xs text-gray-400 uppercase mb-2">Cargo</p>
                <div className="grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-gray-400 uppercase mb-1">Number of Chickens</p>
                    <p className="text-gray-700 dark:text-gray-300">{viewing.chicken_count || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 uppercase mb-1">Dep. Weight</p>
                    <p className="text-gray-700 dark:text-gray-300">{viewing.departure_weight ? `${viewing.departure_weight} kg` : '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 uppercase mb-1">Arr. Weight</p>
                    <p className="text-gray-700 dark:text-gray-300">{viewing.arrival_weight ? `${viewing.arrival_weight} kg` : '—'}</p>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setViewing(null)} className="border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">Close</button>
                <button onClick={() => { const t = viewing; setViewing(null); startEdit(t) }} className="bg-primary-900 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors">Edit Trip</button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </>
  )
}
