import { useAuth } from '../contexts/AuthContext'

export default function RequireAdmin({ children }) {
  const { isAdmin, loading } = useAuth()

  if (loading) return null
  if (!isAdmin) {
    return (
      <div className="p-6">
        <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-10 text-center max-w-lg mx-auto">
          <p className="text-4xl mb-3">🔒</p>
          <h3 className="text-base font-semibold mb-1 dark:text-white">Admin access required</h3>
          <p className="text-sm text-gray-400 mb-4">You need an admin account to view this page.</p>
        </div>
      </div>
    )
  }

  return children
}