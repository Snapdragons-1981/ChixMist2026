import { Routes, Route } from 'react-router-dom'
import Layout from './components/layout/Layout'
import RequireAdmin from './components/RequireAdmin'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import FleetMonitoring from './pages/FleetMonitoring'
import Alerts from './pages/Alerts'
import Trips from './pages/Trips'
import Drivers from './pages/Drivers'
import Settings from './pages/Settings'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Layout><Dashboard /></Layout>} />
      <Route path="/fleet" element={<Layout><FleetMonitoring /></Layout>} />
      <Route path="/alerts" element={<Layout><Alerts /></Layout>} />
      <Route path="/trips" element={<Layout><Trips /></Layout>} />
      <Route path="/drivers" element={<Layout><RequireAdmin><Drivers /></RequireAdmin></Layout>} />
      <Route path="/settings" element={<Layout><RequireAdmin><Settings /></RequireAdmin></Layout>} />
    </Routes>
  )
}
