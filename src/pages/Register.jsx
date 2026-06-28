import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Mail, Lock, Eye, EyeOff, UserPlus, Shield } from 'lucide-react'

export default function Register() {
  const { user, signUp } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (user) navigate('/', { replace: true })
  }, [user])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!email || !password) {
      toast('Email and password are required.', 'error')
      return
    }
    setLoading(true)
    const error = await signUp(email, password)
    setLoading(false)
    if (error) {
      toast(error.message, 'error')
    } else {
      toast('Account created! You can now log in.')
      navigate('/login')
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-emerald-50 flex flex-col items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xl w-full max-w-sm">

        {/* Brand mark */}
        <div className="px-6 pt-8 pb-5 border-b border-gray-100 flex flex-col items-center">
          <div className="flex items-center gap-2.5 mb-1">
            <img src="/logo-2.png" alt="RentLoop icon" className="h-10 w-auto" />
            <span className="text-2xl font-bold leading-none">
              <span className="text-gray-900">Rent</span><span className="text-blue-600">Loop</span>
            </span>
          </div>
          <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold">Rental Management System</p>
        </div>

        {/* Form */}
        <div className="px-6 py-6">
          <h1 className="text-lg font-bold text-gray-900 text-center mb-0.5">Create your account</h1>
          <p className="text-xs text-gray-400 text-center mb-6">Start managing your properties in minutes.</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email */}
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1.5">Email</label>
              <div className="relative">
                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type="email"
                  autoComplete="email"
                  className="w-full pl-9 pr-3 py-2.5 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="you@email.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1.5">Password</label>
              <div className="relative">
                <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="w-full pl-9 pr-10 py-2.5 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(v => !v)}
                  tabIndex={-1}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white rounded-lg bg-blue-600 hover:bg-blue-700 shadow-sm hover:shadow-md active:scale-[0.98] disabled:opacity-50 transition-all duration-150 mt-1"
            >
              {loading ? 'Please wait…' : <><UserPlus size={14} /> Create Account</>}
            </button>
          </form>
        </div>

        <div className="px-6 pb-6 text-center">
          <p className="text-xs text-gray-400">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-blue-600 hover:underline">Log in →</Link>
          </p>
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-col items-center gap-1 mt-5 text-xs text-gray-500">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1"><Shield size={11} className="text-emerald-500" /> Secure and encrypted</span>
          <span>·</span>
          <span>© {new Date().getFullYear()} RentLoop</span>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/privacy" className="hover:text-gray-700 hover:underline">Privacy Policy</Link>
          <span>·</span>
          <Link to="/terms" className="hover:text-gray-700 hover:underline">Terms of Use</Link>
          <span>·</span>
          <a href="https://github.com/patw77" target="_blank" rel="noopener noreferrer" className="hover:text-gray-700 hover:underline">GitHub</a>
        </div>
      </div>
    </div>
  )
}
