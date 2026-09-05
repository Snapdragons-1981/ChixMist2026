export default function KPICard({ icon, label, value, sub, trend, className = '' }) {
  return (
    <div className={`bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm ${className}`}>
      <div className="flex items-start gap-4">
        {icon && <span className="text-2xl flex-shrink-0">{icon}</span>}
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-1">{label}</p>
          <p className="text-3xl font-bold leading-tight dark:text-white">{value ?? '—'}</p>
          {sub && <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{sub}</p>}
          {trend && (
            <p className={`text-xs mt-1 flex items-center gap-1 ${trend.startsWith('↑') ? 'text-emerald-600' : 'text-red-500'}`}>
              {trend}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
