import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { signStorageUrl, extractStoragePath } from '../lib/storage'

export const EXPENSE_CATEGORIES = ['Repairs', 'Maintenance', 'Property tax', 'Insurance', 'Utilities', 'Other']

export function useExpenses() {
  const toast = useToast()
  const { user } = useAuth()
  const [expenses, setExpenses] = useState([])
  const [properties, setProperties] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => { fetchExpenses() }, [])

  async function fetchExpenses() {
    setLoading(true)
    const { data: props } = await supabase
      .from('properties')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    setProperties(props || [])

    const propIds = (props || []).map(p => p.id)
    if (propIds.length === 0) {
      setExpenses([])
      setLoading(false)
      return
    }

    const { data } = await supabase
      .from('expenses')
      .select('*, properties(address)')
      .in('property_id', propIds)
      .order('date', { ascending: false })

    const withUrls = await Promise.all((data || []).map(async e => {
      if (!e.receipt_url) return e
      const signed = await signStorageUrl('expense-receipts', e.receipt_url)
      return { ...e, receipt_url: signed || e.receipt_url }
    }))

    setExpenses(withUrls)
    setLoading(false)
  }

  async function uploadReceipt(propertyId, file) {
    if (!file) return null
    setUploading(true)
    const ext = file.name.split('.').pop()
    const path = `${propertyId}/receipt-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('expense-receipts').upload(path, file)
    setUploading(false)
    if (error) { toast('Upload failed: ' + error.message, 'error'); return null }
    return path
  }

  async function addExpense(form, receiptFile) {
    if (!form.property_id || !form.date || !form.amount || !form.category) {
      toast('Property, date, category, and amount are required.', 'error')
      return false
    }
    setSaving(true)
    let receiptPath = null
    if (receiptFile) receiptPath = await uploadReceipt(form.property_id, receiptFile)

    const { error } = await supabase.from('expenses').insert([{
      property_id: form.property_id,
      date: form.date,
      category: form.category,
      amount: Number(form.amount),
      note: form.note || null,
      receipt_url: receiptPath,
    }])
    setSaving(false)
    if (error) { toast('Error adding expense: ' + error.message, 'error'); return false }
    toast('Expense added.')
    await fetchExpenses()
    return true
  }

  async function editExpense(id, form, receiptFile) {
    if (!form.property_id || !form.date || !form.amount || !form.category) {
      toast('Property, date, category, and amount are required.', 'error')
      return false
    }
    setSaving(true)

    const updateData = {
      property_id: form.property_id,
      date: form.date,
      category: form.category,
      amount: Number(form.amount),
      note: form.note || null,
    }
    if (receiptFile) {
      const path = await uploadReceipt(form.property_id, receiptFile)
      if (path) updateData.receipt_url = path
    }

    const { error } = await supabase.from('expenses').update(updateData).eq('id', id)
    setSaving(false)
    if (error) { toast('Error updating expense: ' + error.message, 'error'); return false }
    toast('Expense updated.')
    await fetchExpenses()
    return true
  }

  async function deleteExpense(id, receiptUrl) {
    if (receiptUrl) {
      const path = extractStoragePath('expense-receipts', receiptUrl)
      if (path) await supabase.storage.from('expense-receipts').remove([path])
    }
    const { error } = await supabase.from('expenses').delete().eq('id', id)
    if (error) { toast('Error deleting expense: ' + error.message, 'error'); return false }
    toast('Expense deleted.')
    await fetchExpenses()
    return true
  }

  return { expenses, properties, loading, saving, uploading, addExpense, editExpense, deleteExpense }
}
