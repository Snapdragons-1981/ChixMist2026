import { classNames } from '../../utils/helpers'

const STYLES = {
  optimal: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  caution: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  moderate: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  warning: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  extreme: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  critical: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  high: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  normal: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300',
  completed: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300',
  inactive: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300',
  idle: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300',
  info: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
}

export default function StatusBadge({ status, className = '' }) {
  const style = STYLES[status] || 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1) : '—'
  return (
    <span className={classNames('inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold', style, className)}>
      {label}
    </span>
  )
}
