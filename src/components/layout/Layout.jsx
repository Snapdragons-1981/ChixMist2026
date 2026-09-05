import Sidebar from './Sidebar'
import { useAuth } from '../../contexts/AuthContext'
import { Navigate } from 'react-router-dom'

export default function Layout({ children }) {
  const { currentUser } = useAuth()

  if (!currentUser) {
    return <Navigate to="/login" replace />
  }

  return (
    <div className="min-h-screen bg-[#F5F6F8] dark:bg-[#111827]">
      <Sidebar />
      <main className="ml-[220px]">
        {children}
      </main>
    </div>
  )
}
