import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useToast } from '../components/Toast'

export default function ResetPassword() {
  const navigate = useNavigate()
  const toast = useToast()
  const [ready, setReady] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setReady(true)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) {
        setReady(true)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!password || !confirm) {
      toast('Please fill in both fields.', 'error')
      return
    }
    if (password !== confirm) {
      toast('Passwords do not match.', 'error')
      return
    }
    if (password.length < 6) {
      toast('Password must be at least 6 characters.', 'error')
      return
    }
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (error) {
      toast(error.message, 'error')
    } else {
      toast('Password updated. You are now logged in.')
      navigate('/')
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-gray-200 w-full max-w-sm">
        <div className="px-6 py-5 border-b border-gray-100">
          {/* Icon + wordmark centered, two-tone text */}
          <div className="flex items-center justify-center gap-2.5">
            <img src="/logo-2.png" alt="RentLoop icon" className="h-10 w-auto" />
            <span className="text-xl font-bold leading-none">
              <span className="text-gray-900">Rent</span><span className="text-blue-600">Loop</span>
            </span>
          </div>
          <h1 className="text-lg font-semibold text-gray-900 mt-3">Set new password</h1>
          <p className="text-xs text-gray-400 mt-0.5">Choose a new password for your account</p>
        </div>

        {!ready ? (
          <div className="p-6 text-sm text-gray-400 text-center">Verifying reset link…</div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">New password</label>
              <input
                type="password"
                autoComplete="new-password"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Confirm new password</label>
              <input
                type="password"
                autoComplete="new-password"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="••••••••"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 font-medium"
            >
              {loading ? 'Updating…' : 'Update password'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
