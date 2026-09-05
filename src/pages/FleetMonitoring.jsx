import { useState } from 'react'
import { classifyTHI } from '../utils/thi'
import { timeAgo, toDate } from '../utils/helpers'
import StatusBadge from '../components/ui/StatusBadge'
import DataTable from '../components/ui/DataTable'
import TopBar from '../components/layout/TopBar'
import { useTruck } from '../contexts/TruckContext'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'

const COLOR = '#111827'

export default function FleetMonitoring() {
  const { truck, truckReadings, zones, zoneLatest, avgTHI } = useTruck()
  const [metric, setMetric] = useState('thi')

  const zoneVals = Object.values(zoneLatest).filter(z => typeof z.THI === 'number')
  const highestReading = zoneVals.reduce((a, b) => (a.THI > b.THI ? a : b), { THI: 0 })

  // Chart data — single truck, metric over time
  const chartData = []
  const buckets = {}
  for (const r of truckReadings) {
    const t = toDate(r.timestamp)
    if (!t) continue
    const min = t.toISOString().substring(0, 16)
    if (!buckets[min]) buckets[min] = []
    buckets[min].push(r[metric === 'thi' ? 'THI' : metric])
  }
  for (const [time, vals] of Object.entries(buckets)) {
    chartData.push({ time, value: vals.reduce((a, c) => a + c, 0) / vals.length })
  }

  const columns = [
    { key: 'zone', label: 'Zone', render: (v) => `Zone ${v}` },
    { key: 'THI', label: 'Current THI', render: (v) => v?.toFixed(1) },
    { key: 'temp', label: 'Temp (°C)', render: (v) => v?.toFixed(1) },
    { key: 'humidity', label: 'Humidity (%)', render: (v) => Math.round(v) },
    { key: 'status', label: 'THI Status', render: (_, r) => <StatusBadge status={classifyTHI(r.THI)} /> },
    { key: 'timestamp', label: 'Last Updated', render: (v) => timeAgo(v) },
  ]

  const tableData = zones.map(r => ({
    ...r,
    status: classifyTHI(r.THI),
  }))

  const plate = truck?.plate_number || truck?.id || '—'

  const mistingStatus =
    avgTHI >= 29
      ? { text: 'ACTIVE — Severe heat stress detected', color: 'text-red-600 dark:text-red-400' }
      : avgTHI >= 26
        ? { text: 'STANDBY — Caution range, misting triggers on Red', color: 'text-amber-600 dark:text-amber-400' }
        : { text: 'OFF — Conditions optimal', color: 'text-emerald-600 dark:text-emerald-400' }

  return (
    <>
      <TopBar title="THI Monitoring" />
      <div className="p-6 space-y-6">
        {/* Truck header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold dark:text-white">{plate}</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">{zones.length}/4 zones reporting</p>
          </div>
          <div className="flex gap-0">
            {['thi', 'temp', 'humidity'].map((m, i) => (
              <button
                key={m}
                onClick={() => setMetric(m)}
                className={`px-3 py-2 text-xs font-medium border ${metric === m ? 'bg-primary-900 text-white border-primary-900' : 'bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-300 border-gray-200 dark:border-gray-700'} ${m === 'thi' ? 'rounded-l-full' : m === 'humidity' ? 'rounded-r-full' : ''}`}
              >
                {m === 'thi' ? 'THI' : m === 'temp' ? 'Temperature' : 'Humidity'}
              </button>
            ))}
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm">
            <p className="text-xs font-medium text-gray-400 uppercase mb-1">Average THI</p>
            <p className="text-3xl font-bold dark:text-white">{avgTHI > 0 ? Math.round(avgTHI) : '—'}</p>
            {avgTHI > 0 && <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${classifyTHI(avgTHI) === 'optimal' ? 'bg-emerald-500' : classifyTHI(avgTHI) === 'caution' ? 'bg-amber-500' : 'bg-red-500'}`} /> {classifyTHI(avgTHI)}</p>}
          </div>
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm">
            <p className="text-xs font-medium text-gray-400 uppercase mb-1">Highest THI Recorded</p>
            <p className="text-3xl font-bold dark:text-white">{highestReading.THI > 0 ? highestReading.THI.toFixed(1) : '—'}</p>
            {highestReading.THI > 0 && <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Zone {highestReading.zone}</p>}
          </div>
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm">
            <p className="text-xs font-medium text-gray-400 uppercase mb-1">Zones In Caution/Extreme</p>
            <p className="text-3xl font-bold dark:text-white">{zones.filter(z => classifyTHI(z.THI) !== 'optimal').length}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">of {zones.length} reporting zones</p>
          </div>
        </div>

        {/* THI Classification Info */}
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold mb-2 dark:text-white">THI Classification (Table 3 — Section 3.2.3)</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
            The system computes the Temperature-Humidity Index (THI) using temperature and humidity values collected by the sensors.
            THI serves as the primary basis for determining poultry heat-stress conditions during transportation.
          </p>
          <p className="text-xs text-gray-400 dark:text-gray-500 mb-3 font-mono">
            THI = (1.8 × Tdb + 32) − [(0.55 − 0.0055 × RH) × (1.8 × Tdb − 26.8)]
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
            <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-100 dark:border-emerald-800">
              <span className="w-3 h-3 rounded-full bg-emerald-500 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Optimal (&lt; 26)</p>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Thermoneutral and generally safe environmental condition for poultry.</p>
              </div>
            </div>
            <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/30 border border-amber-100 dark:border-amber-800">
              <span className="w-3 h-3 rounded-full bg-amber-500 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Caution (26 – 29)</p>
                <p className="text-[11px] text-amber-700 dark:text-amber-400">Increasing environmental heat stress. <strong>Trigger range for misting intervention.</strong></p>
              </div>
            </div>
            <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-100 dark:border-red-800">
              <span className="w-3 h-3 rounded-full bg-red-500 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs font-semibold text-red-800 dark:text-red-300">Extreme (&gt; 29)</p>
                <p className="text-[11px] text-red-700 dark:text-red-400">Severe heat-stress conditions requiring immediate environmental intervention.</p>
              </div>
            </div>
          </div>
          {/* Misting Status */}
          <div className="flex items-center gap-2 p-3 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
            <span className="text-sm">💧</span>
            <span className="text-xs font-medium text-gray-700 dark:text-gray-300">Misting/Intervention Status:</span>
            <span className={`text-xs font-semibold ${mistingStatus.color}`}>
              {mistingStatus.text}
            </span>
          </div>
        </div>

        {/* Chart */}
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold mb-4 dark:text-white">THI Monitoring Over Time — {plate}</h3>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" className="dark:opacity-30" />
              <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#9CA3AF' }} tickFormatter={v => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} />
              <YAxis tick={{ fontSize: 10, fill: '#9CA3AF' }} />
              <Tooltip labelFormatter={v => new Date(v).toLocaleString()} contentStyle={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="value" name={metric === 'thi' ? 'THI' : metric === 'temp' ? 'Temp (°C)' : 'Humidity (%)'} stroke={COLOR} strokeWidth={2} dot={false} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Table */}
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm">
          <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700">
            <h3 className="text-sm font-semibold dark:text-white">Sensor Table — {plate}</h3>
          </div>
          <DataTable columns={columns} data={tableData} emptyText="No sensor data" />
        </div>
      </div>
    </>
  )
}
