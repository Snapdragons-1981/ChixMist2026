import { useState, useEffect } from 'react'
import { collection, query, orderBy, onSnapshot, where, doc, writeBatch, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import StatusBadge from '../components/ui/StatusBadge'
import TopBar from '../components/layout/TopBar'
import { useTruck } from '../contexts/TruckContext'
import { useToast } from '../components/ui/Toast'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { formatTime, toDate } from '../utils/helpers'
import ExportMenu from '../components/ui/ExportMenu'

export default function Alerts() {
  const { truck, primaryTruckId } = useTruck()
  const [warnings, setWarnings] = useState([])
  const [events, setEvents] = useState([])
  const [filterLevel, setFilterLevel] = useState('')
  const toast = useToast()

  useEffect(() => {
    let q = query(collection(db, 'warnings'), orderBy('timestamp', 'desc'))
    let qe = query(collection(db, 'events'), orderBy('timestamp', 'desc'))
    if (primaryTruckId) {
      q = query(q, where('truck_id', '==', primaryTruckId))
      qe = query(qe, where('truck_id', '==', primaryTruckId))
    }
    const unsubW = onSnapshot(q, (s) => setWarnings(s.docs.map(d => ({ id: d.id, ...d.data() }))))
    const unsubE = onSnapshot(qe, (s) => setEvents(s.docs.map(d => ({ id: d.id, ...d.data() }))))
    return () => { unsubW(); unsubE() }
  }, [primaryTruckId])

  async function handleMarkAllRead() {
    const unread = warnings.filter(w => !w.acked && !w.read)
    if (unread.length === 0) { toast.warning('No unread alerts'); return }
    try {
      const batch = writeBatch(db)
      for (const w of unread) {
        batch.update(doc(db, 'warnings', w.id), { acked: true, read: true, acked_at: serverTimestamp(), acked_by: 'admin' })
      }
      await batch.commit()
      toast.success(`${unread.length} alert${unread.length > 1 ? 's' : ''} marked as read`)
    } catch (err) {
      toast.error(err.message || 'Failed to update alerts')
    }
  }

  const allAlerts = [...warnings.map(w => ({ ...w, _src: 'warning' })), ...events.map(e => ({ ...e, _src: 'event', level: e.type === 'misting_auto' ? 'caution' : 'extreme' }))]
  allAlerts.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0))

  let filtered = allAlerts
  if (filterLevel) filtered = filtered.filter(a => a.level === filterLevel)

  const critical = allAlerts.filter(a => a.level === 'extreme').length
  const warningCount = allAlerts.filter(a => a.level === 'caution').length
  const info = allAlerts.filter(a => a.level === 'optimal').length

  // Chart data — alerts per 3h bucket
  const chartBuckets = {}
  for (const a of allAlerts) {
    const d = toDate(a.timestamp)
    if (!d) continue
    const h = `${Math.floor(d.getHours() / 3) * 3}:00`
    chartBuckets[h] = (chartBuckets[h] || 0) + 1
  }
  const chartData = Object.entries(chartBuckets).map(([time, count]) => ({ time, alerts: count })).sort((a, b) => parseInt(a.time) - parseInt(b.time))

  const exportRows = filtered.map(a => ({
    'Level': a.level || '',
    'Type': a.type || 'Warning',
    'Details': a._src === 'warning'
      ? `Zones: ${(a.zones_affected || []).join(', ')}${a.percentage != null ? ` · ${a.percentage}%` : ''}`
      : `Duration: ${a.duration_seconds || 0}s`,
    'Date': formatTime(a.timestamp),
  }))

  return (
    <>
      <TopBar title="Alerts" />
      <div className="p-6 space-y-6">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full border border-gray-200 dark:border-gray-700 overflow-hidden">
            {[{ l: '', t: 'All' }, { l: 'extreme', t: 'Critical' }, { l: 'caution', t: 'Warning' }, { l: 'optimal', t: 'Info' }].map(f => (
              <button key={f.l} onClick={() => setFilterLevel(f.l)} className={`px-4 py-2 text-xs font-medium ${filterLevel === f.l ? 'bg-primary-900 text-white' : 'bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'}`}>
                {f.t}
              </button>
            ))}
          </div>
          <div className="ml-auto flex gap-2">
            <button onClick={handleMarkAllRead} className="border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-2 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">Mark All as Read</button>
            <ExportMenu rows={exportRows} filename="alerts" title="Alerts" subtitle={`${truck?.plate_number || 'All trucks'} · Generated ${new Date().toLocaleString()}`} />
          </div>
        </div>

        <p className="text-sm text-gray-500 dark:text-gray-400">Showing {filtered.length} alerts for {truck?.plate_number || '—'} · {critical} Critical · {warningCount} Warning · {info} Info</p>

        {/* KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm border-l-4 border-l-red-500">
            <p className="text-xs font-medium text-gray-400 uppercase mb-1">Critical Alerts</p>
            <p className="text-3xl font-bold text-red-600 dark:text-red-400">{critical}</p>
          </div>
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm border-l-4 border-l-amber-500">
            <p className="text-xs font-medium text-gray-400 uppercase mb-1">Warning Alerts</p>
            <p className="text-3xl font-bold text-amber-600 dark:text-amber-400">{warningCount}</p>
          </div>
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm border-l-4 border-l-blue-500">
            <p className="text-xs font-medium text-gray-400 uppercase mb-1">Info Alerts</p>
            <p className="text-3xl font-bold text-blue-600 dark:text-blue-400">{info}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Feed */}
          <div className="lg:col-span-2 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm">
            <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-sm font-semibold dark:text-white">Alerts Feed</h3>
            </div>
            <div className="max-h-[400px] overflow-y-auto">
              {filtered.length === 0 && <p className="text-center text-gray-400 dark:text-gray-500 text-sm py-8">No alerts</p>}
              {filtered.map(a => (
                <div key={a.id} className="px-5 py-3 border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50/50 dark:hover:bg-gray-800/50">
                  <div className="flex items-start gap-3">
                    <span className="text-lg mt-0.5">{a.level === 'extreme' ? '🔴' : a.level === 'caution' ? '🟡' : '🔵'}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        {!a.acked && !a.read && <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" title="Unread" />}
                        <span className="text-sm font-semibold dark:text-white">{a.type || 'Warning'}</span>
                        <StatusBadge status={a.level} className="text-[10px]" />
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {a._src === 'warning' ? `Zones: ${(a.zones_affected || []).join(', ')} · ${a.percentage ?? ''}%` : `Duration: ${a.duration_seconds || 0}s`}
                      </p>
                      <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5">{formatTime(a.timestamp)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Analytics */}
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-5">
            <h3 className="text-sm font-semibold mb-3 dark:text-white">Alert Analytics</h3>
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" className="dark:opacity-30" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                <YAxis tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                <Tooltip contentStyle={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8 }} />
                <Bar dataKey="alerts" fill="#D1D5DB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <h4 className="text-xs font-semibold text-gray-600 dark:text-gray-300 mt-4 mb-2">Alerts This Period</h4>
            <p className="text-xs text-gray-500 dark:text-gray-400">{allAlerts.length} total alerts</p>
          </div>
        </div>
      </div>
    </>
  )
}
