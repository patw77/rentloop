import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { supabase, setStorageMode } from '../lib/supabase'
import { Mail, Lock, Eye, EyeOff, LogIn, Shield, Play, Building2, Users, CreditCard, BarChart2 } from 'lucide-react'

const FEATURES = [
  { icon: <Building2 size={15} />, title: 'Manage Properties', desc: 'Keep all your properties organized.' },
  { icon: <Users size={15} />,      title: 'Track Tenants',     desc: 'Store tenant information securely.' },
  { icon: <CreditCard size={15} />, title: 'Record Payments',   desc: 'Track rent payments and history.' },
  { icon: <BarChart2 size={15} />,  title: 'View Reports',      desc: 'Get insights with clean reports.' },
]

export default function Login() {
  const { user, signIn } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [loading, setLoading] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)
  const [demoStatus, setDemoStatus] = useState('')

  useEffect(() => {
    if (user) navigate('/', { replace: true })
  }, [user])

  useEffect(() => {
    if (sessionStorage.getItem('renttrack_auth_expired')) {
      sessionStorage.removeItem('renttrack_auth_expired')
      toast('Your session expired. Please log in again.')
    }
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!email || !password) {
      toast('Email and password are required.', 'error')
      return
    }
    setLoading(true)
    setStorageMode(rememberMe)
    const error = await signIn(email, password)
    setLoading(false)
    if (error) toast(error.message, 'error')
  }

  async function handleForgot(e) {
    e.preventDefault()
    if (!email) {
      toast('Enter your email above first, then click Forgot password.', 'error')
      return
    }
    setLoading(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + '/reset-password',
    })
    setLoading(false)
    if (error) toast(error.message, 'error')
    else toast('Reset link sent — check your inbox.')
  }

  async function handleTryDemo() {
    setDemoLoading(true)
    setDemoStatus('Setting up your demo…')
    try {
      const { data, error } = await supabase.functions.invoke('demo', {
        body: { action: 'create' },
      })
      if (error || !data?.email) {
        toast('Failed to start demo. Please try again.', 'error')
        setDemoLoading(false)
        setDemoStatus('')
        return
      }
      setDemoStatus('Signing in…')
      const signInError = await signIn(data.email, data.password)
      if (signInError) {
        toast('Demo sign-in failed. Please try again.', 'error')
        setDemoLoading(false)
        setDemoStatus('')
      }
    } catch (err) {
      toast('Demo setup failed. Please try again.', 'error')
      setDemoLoading(false)
      setDemoStatus('')
    }
  }

  return (
    <div className="min-h-screen flex">

      {/* ── Left panel — hidden on mobile/tablet ── */}
      <div className="hidden lg:flex lg:w-[45%] relative overflow-hidden flex-col justify-center p-10 bg-gradient-to-br from-blue-200 via-sky-100 to-emerald-100">

        {/* City skyline silhouette — bottom edge */}
        <svg
          viewBox="0 0 500 80"
          preserveAspectRatio="xMidYMax slice"
          className="absolute bottom-0 left-0 right-0 w-full h-28 pointer-events-none"
          aria-hidden="true"
          style={{ opacity: 0.13 }}
        >
          {/* Left cluster */}
          <rect x="0"   y="50" width="28" height="30" fill="#1e3a8a" />
          <rect x="30"  y="22" width="15" height="58" fill="#1e3a8a" />
          <line x1="37" y1="22" x2="37" y2="11" stroke="#1e3a8a" strokeWidth="2" />
          <line x1="33" y1="15" x2="41" y2="15" stroke="#1e3a8a" strokeWidth="1.2" />
          <rect x="47"  y="38" width="38" height="42" fill="#1e3a8a" />
          <rect x="87"  y="28" width="13" height="52" fill="#1e3a8a" />
          <rect x="102" y="46" width="30" height="34" fill="#1e3a8a" />
          {/* Center cluster */}
          <rect x="134" y="16" width="17" height="64" fill="#1e3a8a" />
          <rect x="153" y="33" width="42" height="47" fill="#1e3a8a" />
          <rect x="197" y="23" width="15" height="57" fill="#1e3a8a" />
          <rect x="214" y="43" width="27" height="37" fill="#1e3a8a" />
          <rect x="243" y="10" width="11" height="70" fill="#1e3a8a" />
          <line x1="248" y1="10" x2="248" y2="2"  stroke="#1e3a8a" strokeWidth="1.5" />
          <rect x="256" y="31" width="36" height="49" fill="#1e3a8a" />
          {/* Right cluster */}
          <rect x="295" y="26" width="17" height="54" fill="#1e3a8a" />
          <rect x="314" y="49" width="33" height="31" fill="#1e3a8a" />
          <rect x="349" y="19" width="19" height="61" fill="#1e3a8a" />
          <line x1="358" y1="19" x2="358" y2="9"  stroke="#1e3a8a" strokeWidth="2" />
          <rect x="370" y="36" width="37" height="44" fill="#1e3a8a" />
          <rect x="409" y="26" width="13" height="54" fill="#1e3a8a" />
          <rect x="424" y="41" width="40" height="39" fill="#1e3a8a" />
          <rect x="466" y="54" width="34" height="26" fill="#1e3a8a" />
        </svg>

        {/* Headline + feature list */}
        <div className="relative z-10 flex-1 flex flex-col justify-center pt-0 pb-16 pl-6">
          <h2 className="text-[2.6rem] font-bold text-slate-800 leading-tight mb-4">
            Manage your rentals<br />
            <span className="text-blue-600">smarter</span>, not harder.
          </h2>
          <p className="text-slate-500 text-base leading-relaxed mb-10 max-w-xs">
            Track payments, manage tenants, and keep your properties organized in one place.
          </p>

          <div className="space-y-5">
            {FEATURES.map(({ icon, title, desc }) => (
              <div key={title} className="flex items-start gap-4">
                <div className="flex-shrink-0 w-9 h-9 rounded-full bg-white shadow-sm flex items-center justify-center text-blue-600">
                  {icon}
                </div>
                <div>
                  <div className="text-base font-semibold text-slate-700">{title}</div>
                  <div className="text-sm text-slate-400 mt-0.5">{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Right panel — full width on mobile, flex-1 on desktop ── */}
      <div className="flex-1 bg-gradient-to-br from-blue-50 via-white to-emerald-50 flex flex-col items-center justify-center p-4">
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
          <div className="px-6 pt-4 pb-6">
            <h1 className="text-lg font-bold text-gray-900 text-center mb-0.5">Welcome back</h1>
            <p className="text-xs text-gray-400 text-center mb-4">Sign in to manage your properties.</p>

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
                <div className="flex items-baseline justify-between mb-1.5">
                  <label className="text-xs font-medium text-gray-500">Password</label>
                  <button type="button" onClick={handleForgot} className="text-xs text-blue-600 hover:underline">
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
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

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={e => setRememberMe(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <span className="text-xs text-gray-500">Remember me</span>
              </label>

              <button
                type="submit"
                disabled={loading || demoLoading}
                className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white rounded-lg bg-blue-600 hover:bg-blue-700 shadow-sm hover:shadow-md active:scale-[0.98] disabled:opacity-50 transition-all duration-150 mt-1"
              >
                {loading ? 'Please wait…' : <><LogIn size={14} /> Log In</>}
              </button>
            </form>

            {/* Try Demo */}
            <div className="mt-4">
              <div className="flex items-center gap-3 mb-3">
                <div className="h-px flex-1 bg-gray-100" />
                <span className="text-xs text-gray-300">or</span>
                <div className="h-px flex-1 bg-gray-100" />
              </div>
              <button
                type="button"
                onClick={handleTryDemo}
                disabled={loading || demoLoading}
                className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-gray-600 rounded-lg border border-gray-300 bg-gray-50 hover:bg-gray-100 hover:border-gray-400 active:scale-[0.98] disabled:opacity-50 transition-all duration-150"
              >
                {demoLoading
                  ? <span className="text-gray-400">{demoStatus}</span>
                  : <><Play size={13} className="fill-current" /> Try Demo</>
                }
              </button>
            </div>
          </div>

          <div className="px-6 pb-6 text-center border-t border-gray-50 pt-4">
            <p className="text-xs text-gray-400">
              Don't have an account?{' '}
              <Link to="/register" className="font-semibold text-blue-600 hover:underline">Create one</Link>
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

    </div>
  )
}
