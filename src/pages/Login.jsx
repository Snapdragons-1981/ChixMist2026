import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../components/ui/Toast'
import { classNames } from '../utils/helpers'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [token, setToken] = useState('')
  const [mode, setMode] = useState('password') // 'password' | 'token'
  const [loading, setLoading] = useState(false)
  const { signIn } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    try {
      if (mode === 'token') {
        if (!token.trim()) { toast.error('Please enter your access token'); return }
        const snap = await getDoc(doc(db, 'admin_tokens', token.trim()))
        if (!snap.exists() || !snap.data().email) {
          toast.error('Invalid or expired access token')
          return
        }
        const { email: tokEmail, password: tokPassword } = snap.data()
        if (!tokPassword) {
          toast.error('This token has no password linked. Please renew it.')
          return
        }
        await signIn(tokEmail, tokPassword)
      } else {
        if (!email || !password) { toast.error('Email and password required'); return }
        await signIn(email, password)
      }
      toast.success('Logged in successfully')
      navigate('/')
    } catch (err) {
      toast.error(err.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F6F8] flex items-center justify-center">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 w-full max-w-sm p-8">
        <div className="flex items-center gap-2.5 mb-6 justify-center">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" className="text-primary-900">
            <rect x="2" y="4" width="20" height="16" rx="2"/>
            <path d="M22 4L12 13L2 4"/>
          </svg>
          <span className="text-xl font-bold tracking-wide text-primary-900">CHIXMIST</span>
        </div>
        <h2 className="text-center text-sm text-gray-500 mb-6">Environmental & THI Monitoring</h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'password' ? (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-900/20 focus:border-primary-900"
                  placeholder="admin@chixmist.com"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-900/20 focus:border-primary-900"
                  placeholder="••••••••"
                  required
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Access Token</label>
              <input
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-900/20 focus:border-primary-900 font-mono"
                placeholder="Paste your admin access token"
                required
                autoComplete="off"
              />
              <p className="text-xs text-gray-400 mt-1.5">Admin tokens provide instant sign-in without a password.</p>
            </div>
          )}

          {mode === 'password' && (
            <button
              type="button"
              onClick={() => { setMode('token'); setToken('') }}
              className="w-full flex items-center justify-center gap-2 border border-gray-200 rounded-lg py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
            >
              🔑 Login with Access Token
            </button>
          )}
          {mode === 'token' && (
            <button
              type="button"
              onClick={() => { setMode('password'); setEmail(''); setPassword('') }}
              className="w-full text-xs font-medium text-gray-400 hover:text-gray-600 transition-colors"
            >
              ← Back to email & password
            </button>
          )}

          <button
            type="submit"
            disabled={loading}
            className={classNames(
              'w-full text-white py-2.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50',
              mode === 'token' ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-primary-900 hover:bg-primary-800'
            )}
          >
            {loading ? 'Signing in...' : mode === 'token' ? 'Instant Sign In' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  )
}