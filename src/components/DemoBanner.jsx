import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useProfile } from '../context/ProfileContext'
import { deleteDemoAccount } from '../lib/demoMode'
import { FlaskConical } from 'lucide-react'

export default function DemoBanner() {
  const { signOut } = useAuth()
  const { profile } = useProfile()
  const navigate = useNavigate()
  const [exiting, setExiting] = useState(false)

  if (!profile?.is_demo) return null

  async function handleExit() {
    if (!window.confirm('Exit demo? This will sign you out and delete all demo data immediately.')) return
    setExiting(true)
    await deleteDemoAccount()
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="fixed top-0 left-0 right-0 z-40 h-10 bg-amber-50 border-b border-amber-200 px-4 flex items-center justify-between gap-4">
      <span className="flex items-center gap-2 text-xs text-amber-800 min-w-0">
        <FlaskConical size={13} className="flex-shrink-0" />
        <span className="truncate">
          You're in <strong>Demo Mode</strong> — data resets automatically after ~3 hours.
        </span>
      </span>
      <button
        onClick={handleExit}
        disabled={exiting}
        className="flex-shrink-0 text-xs font-semibold text-amber-700 border border-amber-300 bg-white hover:bg-amber-100 px-3 py-1 rounded-lg disabled:opacity-50 transition-colors"
      >
        {exiting ? 'Exiting…' : 'Exit Demo'}
      </button>
    </div>
  )
}
