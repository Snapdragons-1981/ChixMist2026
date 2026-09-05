import { NavLink } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { classNames } from '../../utils/helpers'

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: '📊' },
  { to: '/fleet', label: 'THI Monitoring', icon: '🌡️' },
  { to: '/alerts', label: 'Alerts', icon: '🔔' },
  { to: '/trips', label: 'Trips', icon: '🗺️' },
  { to: '/drivers', label: 'Drivers', icon: '👤' },
  { to: '/settings', label: 'Settings', icon: '⚙️' },
]

export default function Sidebar() {
  const { signOut } = useAuth()

  return (
    <aside className="w-[220px] bg-white dark:bg-[#1F2937] border-r border-gray-200 dark:border-gray-700 fixed top-0 left-0 bottom-0 flex flex-col z-40">
      <div className="px-5 py-5 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-2.5">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" className="text-primary-900">
            <rect x="2" y="4" width="20" height="16" rx="2"/>
            <path d="M22 4L12 13L2 4"/>
          </svg>
          <span className="text-[17px] font-bold tracking-wide text-primary-900">CHIXMIST</span>
        </div>
      </div>

      <nav className="flex-1 py-3 px-2">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              classNames(
                'flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors mb-0.5',
                isActive
                  ? 'bg-gray-100 dark:bg-gray-700 text-primary-900 dark:text-white font-semibold'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700/50'
              )
            }
          >
            <span className="text-base">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="p-2 border-t border-gray-100 dark:border-gray-700">
        <button
          onClick={signOut}
          className="flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-sm font-medium text-gray-500 hover:text-red-600 hover:bg-red-50 w-full transition-colors"
        >
          <span>🚪</span>
          <span>Logout</span>
        </button>
      </div>
    </aside>
  )
}
