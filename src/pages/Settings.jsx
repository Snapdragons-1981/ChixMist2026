import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, query, onSnapshot, where, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useTruck } from '../contexts/TruckContext'
import { useToast } from '../components/ui/Toast'
import ToggleSwitch from '../components/ui/ToggleSwitch'
import Modal from '../components/ui/Modal'
import TopBar from '../components/layout/TopBar'

export default function Settings() {
  const { userProfile, signOut } = useAuth()
  const { dark, toggleTheme } = useTheme()
  const { truck, driver } = useTruck()
  const toast = useToast()
  const navigate = useNavigate()

  async function handleLogout() {
    try {
      await signOut()
      navigate('/login')
    } catch (err) {
      toast.error(err.message || 'Logout failed')
    }
  }

  function handleChangePassword() {
    toast.warning('Use "Forgot password" on the sign-in screen to reset your password')
  }
  const [trucks, setTrucks] = useState([])
  const [prefs, setPrefs] = useState({ units: 'celsius', language: 'en', notifications: true })
  const [thresholds, setThresholds] = useState({ thi: 75, water: 20 })
  const [profile, setProfile] = useState({ name: '', address: '', age: '', contact: '', photoUrl: '' })
  const [showTruckModal, setShowTruckModal] = useState(false)
  const [editingTruck, setEditingTruck] = useState(false)
  const [truckForm, setTruckForm] = useState({ plate_number: '', name: '', capacity: '', type: '' })
  const fileInputRef = useRef(null)

  useEffect(() => {
    const unsubT = onSnapshot(query(collection(db, 'trucks'), where('deleted', '==', false)), (s) => setTrucks(s.docs.map(d => ({ id: d.id, ...d.data() }))))
    return () => unsubT()
  }, [])

  useEffect(() => {
    if (userProfile) {
      setProfile({
        name: `${userProfile.first_name || ''} ${userProfile.last_name || ''}`.trim(),
        address: userProfile.address || '',
        age: userProfile.age || '',
        contact: userProfile.contact_number || '',
        photoUrl: userProfile.photoUrl || '',
      })
    }
  }, [userProfile])

  function handlePhotoChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    // Validate it's an image and reasonably small
    if (!file.type.startsWith('image/')) { toast.error('Please choose an image file'); return }
    const reader = new FileReader()
    reader.onload = async () => {
      const dataUrl = await resizeImage(reader.result, 256)
      setProfile({ ...profile, photoUrl: dataUrl })
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  function resizeImage(src, maxSize) {
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      }
      img.onerror = () => resolve('')
      img.src = src
    })
  }

  function startEditTruck() {
    setTruckForm({
      plate_number: truck?.plate_number || '',
      name: truck?.name || '',
      capacity: truck?.capacity || '',
      type: truck?.type || '',
    })
    setEditingTruck(true)
    setShowTruckModal(true)
  }

  async function handleSaveTruck(e) {
    e.preventDefault()
    if (!truckForm.plate_number) { toast.error('Plate number required'); return }
    try {
      if (editingTruck && truck?.id) {
        // Mark existing truck non-monitored, then update the current one as monitored
        await Promise.all(trucks.filter(t => t.id !== truck.id).map(t => updateDoc(doc(db, 'trucks', t.id), { monitored: false, updated_at: serverTimestamp() })))
        await updateDoc(doc(db, 'trucks', truck.id), {
          plate_number: truckForm.plate_number,
          name: truckForm.name,
          capacity: truckForm.capacity,
          type: truckForm.type,
          monitored: true,
          updated_at: serverTimestamp(),
        })
        toast.success('Truck updated')
      } else {
        // Add a new truck and mark it as the single monitored truck
        await Promise.all(trucks.map(t => updateDoc(doc(db, 'trucks', t.id), { monitored: false, updated_at: serverTimestamp() })))
        await addDoc(collection(db, 'trucks'), {
          plate_number: truckForm.plate_number,
          name: truckForm.name,
          capacity: truckForm.capacity,
          type: truckForm.type,
          assigned_sensors: [],
          monitored: true,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
          deleted: false,
        })
        toast.success('Truck added')
      }
      setShowTruckModal(false)
      setEditingTruck(false)
      setTruckForm({ plate_number: '', name: '', capacity: '', type: '' })
    } catch (err) { toast.error(err.message) }
  }

  async function handleRemoveTruck() {
    if (!truck?.id) return
    if (!confirm('Remove this truck? This will remove it from monitoring.')) return
    try {
      await updateDoc(doc(db, 'trucks', truck.id), { deleted: true, monitored: false, updated_at: serverTimestamp() })
      toast.success('Truck removed')
    } catch (err) { toast.error(err.message) }
  }

  async function handleSave() {
    try {
      await addDoc(collection(db, 'settings'), {
        thiThreshold: thresholds.thi,
        lowWaterThreshold: thresholds.water,
        units: prefs.units,
        language: prefs.language,
        notifications: prefs.notifications,
        updated_at: serverTimestamp(),
      })
      if (userProfile?.id) {
        await updateDoc(doc(db, 'users', userProfile.id), {
          first_name: profile.name.split(' ')[0] || '',
          last_name: profile.name.split(' ').slice(1).join(' ') || '',
          address: profile.address,
          age: parseInt(profile.age) || 0,
          contact_number: profile.contact,
          photoUrl: profile.photoUrl || '',
          updated_at: serverTimestamp(),
        })
      }
      toast.success('Settings saved')
    } catch (err) { toast.error(err.message) }
  }

  return (
    <>
      <TopBar title="Settings" />
      <div className="p-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column */}
          <div className="lg:col-span-2 space-y-6">
            {/* Appearance / Dark Mode */}
            <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-semibold mb-4 dark:text-white">Appearance</h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-sm text-gray-600 dark:text-gray-300">Dark Mode</label>
                    <p className="text-xs text-gray-400 dark:text-gray-500">Switch to a dark color theme for the dashboard</p>
                  </div>
                  <ToggleSwitch checked={dark} onChange={toggleTheme} />
                </div>
              </div>
            </div>

            {/* Preferences */}
            <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-semibold mb-4 dark:text-white">Preferences</h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-sm text-gray-600 dark:text-gray-300">Temperature Units</label>
                  <select value={prefs.units} onChange={e => setPrefs({ ...prefs, units: e.target.value })} className="px-3 py-1.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm">
                    <option value="celsius">°C</option>
                    <option value="fahrenheit">°F</option>
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  <label className="text-sm text-gray-600 dark:text-gray-300">App Language</label>
                  <select value={prefs.language} onChange={e => setPrefs({ ...prefs, language: e.target.value })} className="px-3 py-1.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm">
                    <option value="en">English</option>
                    <option value="fil">Filipino</option>
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  <label className="text-sm text-gray-600 dark:text-gray-300">Push Notifications</label>
                  <ToggleSwitch checked={prefs.notifications} onChange={v => setPrefs({ ...prefs, notifications: v })} />
                </div>
              </div>
            </div>

            {/* Alert Thresholds */}
            <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-semibold mb-4 dark:text-white">Alert Thresholds</h3>
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <label className="text-sm text-gray-600 dark:text-gray-300 w-32">THI Threshold</label>
                  <input type="number" value={thresholds.thi} onChange={e => setThresholds({ ...thresholds, thi: +e.target.value })} className="w-24 px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" />
                  <span className="text-xs text-gray-400 dark:text-gray-500">alerts trigger above this value</span>
                </div>
                <div className="flex items-center gap-3">
                  <label className="text-sm text-gray-600 dark:text-gray-300 w-32">Low Water Level</label>
                  <input type="number" value={thresholds.water} onChange={e => setThresholds({ ...thresholds, water: +e.target.value })} className="w-24 px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" />
                  <span className="text-xs text-gray-400 dark:text-gray-500">% alerts trigger below warning level</span>
                </div>
              </div>
            </div>

            {/* Account */}
            <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-semibold mb-4 dark:text-white">Account</h3>
              <div className="flex gap-6">
                <div className="flex flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Change profile picture"
                    className="relative w-20 h-20 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center overflow-hidden hover:opacity-90 transition-opacity"
                  >
                    {profile.photoUrl ? (
                      <img src={profile.photoUrl} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="#9CA3AF" strokeWidth="1.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    )}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePhotoChange}
                  />
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="text-xs text-gray-500 dark:text-gray-400 underline">Change Photo</button>
                </div>
                <div className="flex-1 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Admin Name</label>
                    <input type="text" value={profile.name} onChange={e => setProfile({ ...profile, name: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Address</label>
                    <input type="text" value={profile.address} onChange={e => setProfile({ ...profile, address: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Age</label>
                      <input type="number" value={profile.age} onChange={e => setProfile({ ...profile, age: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Contact Number</label>
                      <input type="tel" value={profile.contact} onChange={e => setProfile({ ...profile, contact: e.target.value })} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" />
                    </div>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button onClick={handleChangePassword} className="flex-1 border border-gray-200 dark:border-gray-700 rounded-lg py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">Change Password</button>
                    <button onClick={handleLogout} className="flex-1 border border-gray-200 dark:border-gray-700 rounded-lg py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">Logout</button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column — My Truck */}
          <div className="space-y-6">
            <div className="bg-white dark:bg-[#1F2937] border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm h-fit sticky top-20">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold dark:text-white">Monitored Truck</h3>
                <button onClick={startEditTruck} className="bg-primary-900 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-primary-800 transition-colors">Edit</button>
              </div>
              {truck ? (
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-gray-500 dark:text-gray-400">Plate Number</span><span className="font-semibold dark:text-white">{truck.plate_number || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500 dark:text-gray-400">Name</span><span className="font-semibold dark:text-white">{truck.name || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500 dark:text-gray-400">Capacity</span><span className="font-semibold dark:text-white">{truck.capacity || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500 dark:text-gray-400">Type</span><span className="font-semibold dark:text-white">{truck.type || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500 dark:text-gray-400">Assigned Driver</span><span className="font-semibold dark:text-white">{driver?.name || '—'}</span></div>
                  <div className="pt-3 border-t border-gray-100 dark:border-gray-700 mt-3">
                    <button onClick={handleRemoveTruck} className="w-full border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 rounded-lg py-2 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors">Remove Truck</button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-6">
                  <p className="text-sm text-gray-400 mb-4">No monitored truck set yet.</p>
                  <button onClick={() => { setEditingTruck(false); setShowTruckModal(true) }} className="bg-primary-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors">+ Add Truck</button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end">
          <button onClick={handleSave} className="bg-primary-900 text-white px-8 py-2.5 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors">Save Changes</button>
        </div>

        {/* Add/Edit Truck Modal */}
        <Modal open={showTruckModal} onClose={() => setShowTruckModal(false)} title={editingTruck ? 'Edit Truck' : 'Add Truck'}>
          <form onSubmit={handleSaveTruck} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Plate Number</label>
              <input type="text" value={truckForm.plate_number} onChange={e => setTruckForm({ ...truckForm, plate_number: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" placeholder="e.g. TRK-0587" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Truck Name</label>
              <input type="text" value={truckForm.name} onChange={e => setTruckForm({ ...truckForm, name: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" placeholder="e.g. Eagle 1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Capacity</label>
                <input type="text" value={truckForm.capacity} onChange={e => setTruckForm({ ...truckForm, capacity: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" placeholder="e.g. 4000 birds" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Type</label>
                <input type="text" value={truckForm.type} onChange={e => setTruckForm({ ...truckForm, type: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-white rounded-lg text-sm" placeholder="e.g. Poultry van" />
              </div>
            </div>
            <p className="text-xs text-gray-400 dark:text-gray-500">This will be set as the sole monitored truck for the system.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowTruckModal(false)} className="border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">Cancel</button>
              <button type="submit" className="bg-primary-900 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors">{editingTruck ? 'Save' : 'Add Truck'}</button>
            </div>
          </form>
        </Modal>
      </div>
    </>
  )
}
