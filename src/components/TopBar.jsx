import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useProfile } from '../context/ProfileContext'
import { deleteDemoAccount } from '../lib/demoMode'

export default function TopBar() {
  const { user, signOut } = useAuth()
  const { profile } = useProfile()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  const displayName = profile?.display_name
  const initial = displayName
    ? displayName[0].toUpperCase()
    : (user?.email?.[0]?.toUpperCase() || '?')

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  async function handleLogout() {
    setOpen(false)
    if (profile?.is_demo) await deleteDemoAccount()
    await signOut()
    navigate('/login')
  }

  return (
    <header className={`fixed left-0 right-0 z-30 h-12 bg-white border-b border-gray-200 flex items-center justify-between px-4 ${profile?.is_demo ? 'top-10' : 'top-0'}`}>
      {/* Icon + wordmark in top bar, two-tone text */}
      <div className="flex items-center gap-2">
        <img src="/logo-2.png" alt="RentLoop icon" className="h-7 w-auto" />
        <span className="text-base font-bold leading-none">
          <span className="text-gray-900">Rent</span><span className="text-blue-600">Loop</span>
        </span>
      </div>
      <div className="relative" ref={ref}>
        <button
          onClick={() => setOpen(o => !o)}
          className="w-8 h-8 rounded-full bg-green-600 text-white text-sm font-semibold flex items-center justify-center hover:bg-green-700 transition-colors"
        >
          {initial}
        </button>
        {open && (
          <div className="absolute right-0 top-10 w-52 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden z-50">
            <div className="px-4 py-3 border-b border-gray-100">
              {displayName && (
                <p className="text-sm font-medium text-gray-900 truncate">{displayName}</p>
              )}
              <p className="text-xs text-gray-400 truncate">{user?.email}</p>
            </div>
            <button
              onClick={() => { setOpen(false); navigate('/account') }}
              className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Account
            </button>
            <button
              onClick={handleLogout}
              className="w-full text-left px-4 py-2.5 text-sm text-red-500 hover:bg-red-50 transition-colors"
            >
              Log out
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
