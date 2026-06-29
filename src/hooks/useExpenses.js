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
  const [receipts, setReceipts] = useState([])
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

    const expenseIds = (data || []).map(e => e.id)
    let countMap = {}
    if (expenseIds.length > 0) {
      const { data: rcpts } = await supabase
        .from('expense_receipts')
        .select('expense_id')
        .in('expense_id', expenseIds)
      for (const r of rcpts || []) {
        countMap[r.expense_id] = (countMap[r.expense_id] || 0) + 1
      }
    }

    setExpenses((data || []).map(e => ({ ...e, receipt_count: countMap[e.id] || 0 })))
    setLoading(false)
  }

  async function fetchReceipts(expenseId) {
    const { data } = await supabase
      .from('expense_receipts')
      .select('*')
      .eq('expense_id', expenseId)
      .order('created_at', { ascending: true })
    const withUrls = await Promise.all((data || []).map(async r => {
      const signed = await signStorageUrl('expense-receipts', r.file_url)
      return { ...r, file_url: signed || r.file_url }
    }))
    setReceipts(withUrls)
  }

  async function addReceipt(expenseId, file, silent = false) {
    setUploading(true)
    const ext = file.name.split('.').pop()
    const path = `${expenseId}/receipt-${Date.now()}.${ext}`
    const { error: upErr } = await supabase.storage.from('expense-receipts').upload(path, file)
    if (upErr) {
      if (!silent) toast('Upload failed: ' + upErr.message, 'error')
      setUploading(false)
      return false
    }
    const { error: insErr } = await supabase.from('expense_receipts').insert([{ expense_id: expenseId, file_url: path }])
    setUploading(false)
    if (insErr) {
      if (!silent) toast('Failed to save receipt: ' + insErr.message, 'error')
      return false
    }
    if (!silent) toast('Receipt uploaded.')
    await fetchReceipts(expenseId)
    return true
  }

  async function deleteReceipt(receiptId, fileUrl, expenseId) {
    const path = extractStoragePath('expense-receipts', fileUrl)
    if (path) {
      const { error: removeErr } = await supabase.storage.from('expense-receipts').remove([path])
      if (removeErr) console.error('Failed to remove receipt from storage:', removeErr)
    }
    const { error } = await supabase.from('expense_receipts').delete().eq('id', receiptId)
    if (error) { toast('Error deleting receipt: ' + error.message, 'error'); return }
    toast('Receipt removed.')
    await fetchReceipts(expenseId)
  }

  async function addExpense(form, receiptFiles = []) {
    if (!form.property_id || !form.date || !form.amount || !form.category) {
      toast('Property, date, category, and amount are required.', 'error')
      return false
    }
    setSaving(true)

    const { data: newExpense, error } = await supabase.from('expenses').insert([{
      property_id: form.property_id,
      date: form.date,
      category: form.category,
      amount: Number(form.amount),
      note: form.note || null,
    }]).select().single()

    if (error) { toast('Error adding expense: ' + error.message, 'error'); setSaving(false); return false }

    if (receiptFiles.length > 0) {
      setUploading(true)
      for (const file of receiptFiles) {
        const ext = file.name.split('.').pop()
        const path = `${newExpense.id}/receipt-${Date.now()}.${ext}`
        const { error: upErr } = await supabase.storage.from('expense-receipts').upload(path, file)
        if (!upErr) {
          await supabase.from('expense_receipts').insert([{ expense_id: newExpense.id, file_url: path }])
        }
      }
      setUploading(false)
    }

    setSaving(false)
    toast('Expense added.')
    await fetchExpenses()
    return true
  }

  async function editExpense(id, form) {
    if (!form.property_id || !form.date || !form.amount || !form.category) {
      toast('Property, date, category, and amount are required.', 'error')
      return false
    }
    setSaving(true)
    const { error } = await supabase.from('expenses').update({
      property_id: form.property_id,
      date: form.date,
      category: form.category,
      amount: Number(form.amount),
      note: form.note || null,
    }).eq('id', id)
    setSaving(false)
    if (error) { toast('Error updating expense: ' + error.message, 'error'); return false }
    toast('Expense updated.')
    await fetchExpenses()
    return true
  }

  async function deleteExpense(id) {
    const { data: expReceipts } = await supabase
      .from('expense_receipts')
      .select('file_url')
      .eq('expense_id', id)
    if (expReceipts && expReceipts.length > 0) {
      const paths = expReceipts.map(r => extractStoragePath('expense-receipts', r.file_url)).filter(Boolean)
      if (paths.length > 0) {
        const { error: removeErr } = await supabase.storage.from('expense-receipts').remove(paths)
        if (removeErr) console.error('Failed to remove receipt files from storage:', removeErr)
      }
    }
    const { error } = await supabase.from('expenses').delete().eq('id', id)
    if (error) { toast('Error deleting expense: ' + error.message, 'error'); return false }
    toast('Expense deleted.')
    await fetchExpenses()
    return true
  }

  return {
    expenses, properties, receipts, loading, saving, uploading,
    fetchReceipts, addExpense, editExpense, deleteExpense, addReceipt, deleteReceipt,
  }
}
