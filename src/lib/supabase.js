import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://kdsjatkhkccmkhmfityq.supabase.co'
const supabaseKey = 'sb_publishable_UExu70nisC0xaJWk1-LyUQ_zpUGyX1V'

const _PREF = 'renttrack_storage_pref'
let _session = sessionStorage.getItem(_PREF) === '1'

export function setStorageMode(persistent) {
  _session = !persistent
  sessionStorage.setItem(_PREF, _session ? '1' : '0')
}

const storage = {
  getItem:    (key) => sessionStorage.getItem(key) ?? localStorage.getItem(key),
  setItem:    (key, value) => {
    if (_session) {
      sessionStorage.setItem(key, value)
      localStorage.removeItem(key)
    } else {
      localStorage.setItem(key, value)
      sessionStorage.removeItem(key)
    }
  },
  removeItem: (key) => {
    sessionStorage.removeItem(key)
    localStorage.removeItem(key)
  },
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { storage },
})
