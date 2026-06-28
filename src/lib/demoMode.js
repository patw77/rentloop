import { supabase } from './supabase'

export async function deleteDemoAccount() {
  try {
    await supabase.functions.invoke('demo', { body: { action: 'delete' } })
  } catch (err) {
    console.error('Demo account cleanup failed:', err)
  }
}
