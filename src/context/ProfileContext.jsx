import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'
import { useToast } from '../components/Toast'

const ProfileContext = createContext(null)

export function ProfileProvider({ children }) {
  const { user } = useAuth()
  const toast = useToast()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [savingName, setSavingName] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)

  useEffect(() => {
    if (user) fetchProfile()
    else setProfile(null)
  }, [user?.id])

  async function fetchProfile() {
    setLoading(true)
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle()
    setProfile(data || null)
    setLoading(false)
  }

  async function saveDisplayName(displayName) {
    setSavingName(true)
    const { error } = await supabase
      .from('profiles')
      .upsert({ user_id: user.id, display_name: displayName?.trim() || null }, { onConflict: 'user_id' })
    setSavingName(false)
    if (error) { toast('Error saving display name: ' + error.message, 'error'); return false }
    toast('Display name updated.')
    await fetchProfile()
    return true
  }

  async function changePassword(currentPassword, newPassword) {
    setSavingPassword(true)
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    })
    if (authError) {
      toast('Current password is incorrect.', 'error')
      setSavingPassword(false)
      return false
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    setSavingPassword(false)
    if (error) { toast('Error updating password: ' + error.message, 'error'); return false }
    toast('Password updated.')
    return true
  }

  return (
    <ProfileContext.Provider value={{ profile, loading, savingName, savingPassword, saveDisplayName, changePassword }}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile() {
  return useContext(ProfileContext)
}
