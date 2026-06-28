import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { useProfile } from '../context/ProfileContext'
import { useToast } from '../components/Toast'
import { exportAllData } from '../lib/exportData'
import { Eye, EyeOff } from 'lucide-react'

function SectionCard({ title, children }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden mb-4">
      <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
        <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">{title}</span>
      </div>
      <div className="p-5">{children}</div>
    </div>
  )
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
      {children}
    </div>
  )
}

export default function Account() {
  const { user } = useAuth()
  const { profile, savingName, savingPassword, saveDisplayName, changePassword } = useProfile()
  const toast = useToast()

  const [displayName, setDisplayName] = useState('')
  const nameInitRef = useRef(false)
  useEffect(() => {
    if (!nameInitRef.current && profile !== null) {
      setDisplayName(profile?.display_name || '')
      nameInitRef.current = true
    }
  }, [profile])

  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)

  const [exporting, setExporting] = useState(false)

  async function handleSaveName(e) {
    e.preventDefault()
    await saveDisplayName(displayName)
  }

  async function handleChangePassword(e) {
    e.preventDefault()
    if (!currentPw || !newPw || !confirmPw) {
      toast('All password fields are required.', 'error')
      return
    }
    if (newPw.length < 6) {
      toast('New password must be at least 6 characters.', 'error')
      return
    }
    if (newPw !== confirmPw) {
      toast('New passwords do not match.', 'error')
      return
    }
    const ok = await changePassword(currentPw, newPw)
    if (ok) {
      setCurrentPw('')
      setNewPw('')
      setConfirmPw('')
    }
  }

  async function handleExport() {
    setExporting(true)
    try {
      const data = await exportAllData(user.id)
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `rentloop-backup-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      toast('Export failed: ' + err.message, 'error')
    } finally {
      setExporting(false)
    }
  }

  const inputClass = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500'

  return (
    <div className="p-4 md:p-6 max-w-lg">
      <h1 className="text-lg font-semibold text-gray-900 mb-5">Account</h1>

      {/* Profile */}
      <SectionCard title="Profile">
        <form onSubmit={handleSaveName} className="space-y-4">
          <Field label="Email">
            <input
              type="email"
              value={user?.email || ''}
              disabled
              className={`${inputClass} bg-gray-50 text-gray-400 cursor-not-allowed`}
            />
          </Field>
          <Field label="Display name">
            <input
              type="text"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              placeholder="e.g. John"
              className={inputClass}
            />
            <p className="text-xs text-gray-400 mt-1">Shown as your avatar initial in the top bar.</p>
          </Field>
          <button
            type="submit"
            disabled={savingName}
            className="px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 font-medium transition-colors"
          >
            {savingName ? 'Saving…' : 'Save'}
          </button>
        </form>
      </SectionCard>

      {/* Change password */}
      <SectionCard title="Change Password">
        <form onSubmit={handleChangePassword} className="space-y-4">
          <Field label="Current password">
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                value={currentPw}
                onChange={e => setCurrentPw(e.target.value)}
                placeholder="••••••••"
                className={`${inputClass} pr-9`}
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowCurrent(v => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showCurrent ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </Field>
          <Field label="New password">
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                value={newPw}
                onChange={e => setNewPw(e.target.value)}
                placeholder="Min. 6 characters"
                className={`${inputClass} pr-9`}
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowNew(v => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showNew ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </Field>
          <Field label="Confirm new password">
            <input
              type="password"
              value={confirmPw}
              onChange={e => setConfirmPw(e.target.value)}
              placeholder="••••••••"
              className={inputClass}
            />
          </Field>
          <button
            type="submit"
            disabled={savingPassword}
            className="px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 font-medium transition-colors"
          >
            {savingPassword ? 'Updating…' : 'Update password'}
          </button>
        </form>
      </SectionCard>

      {/* Data export */}
      <SectionCard title="Data">
        <p className="text-xs text-gray-500 mb-3">
          Download all your data as a JSON file — properties, tenants, payments, expenses, and document metadata.
        </p>
        <button
          type="button"
          onClick={handleExport}
          disabled={exporting}
          className="px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 font-medium transition-colors"
        >
          {exporting ? 'Exporting…' : 'Export all data'}
        </button>
      </SectionCard>
    </div>
  )
}
