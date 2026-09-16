import { useState } from 'react'
import { Link } from 'react-router-dom'
import { classifyTHI } from '../utils/thi'
import { timeAgo, toDate } from '../utils/helpers'
import KPICard from '../components/ui/KPICard'
import StatusBadge from '../components/ui/StatusBadge'
import DataTable from '../components/ui/DataTable'
import TopBar from '../components/layout/TopBar'
import { useTruck } from '../contexts/TruckContext'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'

const CHART_COLOR = '#111827'

export default function Dashboard() {
  const { truck, driver, truckReadings, zones, zoneLatest, avgTHI, avgTemp, avgHum } = useTruck()
  const [chartMetric, setChartMetric] = useState('thi')

  // Chart data — group readings into minute buckets
  const chartData = []
  const timeBuckets = {}
  for (const r of truckReadings) {
    const d = toDate(r.timestamp)
    if (!d) continue
    const minute = d.toISOString().substring(0, 16)
    if (!timeBuckets[minute]) timeBuckets[minute] = []
    timeBuckets[minute].push(r[chartMetric === 'thi' ? 'THI' : chartMetric])
  }
  for (const [time, vals] of Object.entries(timeBuckets)) {
    chartData.push({ time, value: vals.reduce((a, b) => a + b, 0) / vals.length })
  }

  const tableColumns = [
    { key: 'zone', label: 'Zone' },
    { key: 'THI', label: 'Current THI', render: (v) => v?.toFixed(1) ?? '—' },
    { key: 'temp', label: 'Temp (°C)', render: (v) => v?.toFixed(1) ?? '—' },
    { key: 'humidity', label: 'Humidity (%)', render: (v) => v ? Math.round(v) : '—' },
    { key: 'status', label: 'THI Status', render: (_, row) => <StatusBadge status={classifyTHI(row.THI)} /> },
    { key: 'timestamp', label: 'Last Updated', render: (v) => timeAgo(v) },
  ]

  const tableData = zones.map(r => ({
    id: r.zone,
    zone: (r.zone || 'zone1').replace('zone', 'Zone '),
    THI: r.THI,
    temp: r.temp,
    humidity: r.humidity,
    status: classifyTHI(r.THI),
    timestamp: r.timestamp,
  }))

  const plate = truck?.plate_number || truck?.id || '—'
  const statusCls = classifyTHI(avgTHI)
  const cardCls = statusCls === 'extreme'
    ? 'border-l-red-500'
    : statusCls === 'caution'
      ? 'border-l-amber-500'
      : 'border-l-emerald-500'

  if (!truck) {
    return (
      <>
        <TopBar title="Dashboard" />
        <div className="p-6 space-y-6">
          <Link
            to="/trips"
            className="inline-flex items-center gap-3 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl px-5 py-3.5 shadow-sm hover:border-primary-800 hover:shadow-md transition-all"
          >
            <span className="text-2xl">🗺️</span>
            <span className="text-sm font-semibold dark:text-white">Trips</span>
          </Link>
          <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-10 text-center">
            <p className="text-4xl mb-3">🚚</p>
            <h3 className="text-base font-semibold mb-1">No truck configured yet</h3>
            <p className="text-sm text-gray-400 mb-4">Add your truck in Settings to start monitoring.</p>
            <a href="/settings" className="inline-block bg-primary-900 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors">Go to Settings</a>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <TopBar title="Dashboard" />
      <div className="p-6 space-y-6">
      {/* Quick navigation */}
      <div className="flex flex-wrap gap-3">
        <Link
          to="/trips"
          className="group flex items-center gap-3 bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl px-5 py-3.5 shadow-sm hover:border-primary-800 hover:shadow-md transition-all"
        >
          <span className="text-2xl">🗺️</span>
          <span className="text-left">
            <span className="block text-sm font-semibold dark:text-white group-hover:text-primary-900 dark:group-hover:text-primary-400">Trips</span>
            <span className="block text-xs text-gray-400 dark:text-gray-500">Manage &amp; export trips</span>
          </span>
        </Link>
      </div>

      {/* Truck header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold dark:text-white">{plate}</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Driver: {driver?.name || '—'} · {zones.length}/4 zones reporting
          </p>
        </div>
        <StatusBadge status={statusCls} />
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KPICard
          icon="🌡️"
          label="THI (Temperature-Humidity Index)"
          value={avgTHI > 0 ? Math.round(avgTHI) : '—'}
          className={cardCls}
          sub={
            avgTHI > 0 ? (
              <span className="flex items-center gap-2 mt-1">
                <span className={`inline-block w-2 h-2 rounded-full ${statusCls === 'optimal' ? 'bg-emerald-500' : statusCls === 'caution' ? 'bg-amber-500' : 'bg-red-500'}`} />
                <span className="font-medium">{statusCls.charAt(0).toUpperCase() + statusCls.slice(1)}</span>
                <span className="text-gray-400 dark:text-gray-500">Stress</span>
              </span>
            ) : 'No data'
          }
        />
        <KPICard
          icon="🌡️"
          label="Temperature"
          value={avgTemp > 0 ? `${avgTemp.toFixed(1)} °C` : '—'}
          sub={avgTemp > 0 ? `avg across ${zones.length} zones` : ''}
        />
        <KPICard
          icon="💧"
          label="Humidity"
          value={avgHum > 0 ? `${Math.round(avgHum)} %` : '—'}
          sub={avgHum > 0 ? `avg across ${zones.length} zones` : ''}
        />
      </div>

      {/* THI Legend */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-6 text-xs text-gray-500 dark:text-gray-400">
          <span className="font-medium text-gray-700 dark:text-gray-300">THI Classification (Table 3):</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Optimal (&lt; 26)</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Caution (26 – 29)</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Extreme (&gt; 29)</span>
        </div>
      </div>

      {/* Chart */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold dark:text-white">THI Monitoring Over Time — {plate}</h3>
          <div className="flex gap-1">
            {['thi', 'temp', 'humidity'].map(m => (
              <button
                key={m}
                onClick={() => setChartMetric(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${chartMetric === m ? 'bg-primary-900 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'}`}
              >
                {m === 'thi' ? 'THI' : m === 'temp' ? 'Temp (°C)' : 'Humidity (%)'}
              </button>
            ))}
          </div>
        </div>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" className="dark:opacity-30" />
            <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#9CA3AF' }} tickFormatter={(v) => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} />
            <YAxis tick={{ fontSize: 10, fill: '#9CA3AF' }} />
            <Tooltip
              labelFormatter={(v) => new Date(v).toLocaleString()}
              contentStyle={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8 }}
            />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line type="monotone" dataKey="value" name={chartMetric === 'thi' ? 'THI' : chartMetric === 'temp' ? 'Temp (°C)' : 'Humidity (%)'} stroke={CHART_COLOR} strokeWidth={2} dot={false} connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Sensor Table */}
      <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm">
        <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-sm font-semibold dark:text-white">Sensor Table — {plate}</h3>
        </div>
        <DataTable columns={tableColumns} data={tableData} emptyText="No sensor data yet" />
      </div>
      </div>
    </>
  )
}
