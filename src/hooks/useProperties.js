import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'

export function useProperties() {
  const toast = useToast()
  const { user } = useAuth()
  const [properties, setProperties] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => { fetchProperties() }, [])

  async function fetchProperties() {
    setLoading(true)
    const { data } = await supabase
      .from('properties')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
    setProperties(data || [])
    setLoading(false)
  }

  async function addProperty(form) {
    if (!form.address) {
      toast('Please fill in address.', 'error')
      return false
    }
    setSaving(true)
    const { error } = await supabase.from('properties').insert([{
      user_id: user.id,
      address: form.address,
      type: form.type,
      notes: form.notes,
      late_fee_enabled: form.late_fee_enabled || false,
      late_fee_type: form.late_fee_type || 'fixed',
      late_fee_amount: form.late_fee_enabled ? Number(form.late_fee_amount || 0) : 0,
      late_fee_grace_days: Number(form.late_fee_grace_days || 0),
    }])
    setSaving(false)
    if (error) { toast('Error adding property: ' + error.message, 'error'); return false }
    toast('Property added.')
    fetchProperties()
    return true
  }

  async function saveProperty({ selectedProperty, form }) {
    if (!form.address) {
      toast('Please fill in address.', 'error')
      return false
    }
    setSaving(true)
    const { error } = await supabase.from('properties').update({
      address: form.address,
      type: form.type,
      notes: form.notes,
      late_fee_enabled: form.late_fee_enabled || false,
      late_fee_type: form.late_fee_type || 'fixed',
      late_fee_amount: form.late_fee_enabled ? Number(form.late_fee_amount || 0) : 0,
      late_fee_grace_days: Number(form.late_fee_grace_days || 0),
    }).eq('id', selectedProperty.id)
    setSaving(false)
    if (error) { toast('Error saving changes: ' + error.message, 'error'); return false }
    toast('Property updated.')
    fetchProperties()
    return true
  }

  async function deleteProperty(selectedProperty) {
    const { count } = await supabase
      .from('tenants')
      .select('id', { count: 'exact', head: true })
      .eq('property_id', selectedProperty.id)
    if (count > 0) {
      toast(`Cannot delete — this property has ${count} tenant${count === 1 ? '' : 's'} assigned. Please reassign or remove them first.`, 'error')
      return false
    }
    const { error } = await supabase.from('properties').delete().eq('id', selectedProperty.id)
    if (error) { toast('Error deleting property: ' + error.message, 'error'); return false }
    toast('Property removed.')
    fetchProperties()
    return true
  }

  return { properties, loading, saving, addProperty, saveProperty, deleteProperty }
}
