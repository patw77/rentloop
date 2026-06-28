import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { exportPaymentStatement } from '../lib/exportPdf'
import { MONTHS, getMonthsInRange } from '../utils/dateHelpers'
import { buildMonthSummary, getRentForMonth } from '../utils/paymentStatus'
import { signStorageUrl } from '../lib/storage'

export function usePayments() {
  const toast = useToast()
  const { user } = useAuth()
  const [tenants, setTenants] = useState([])
  const [selectedTenant, setSelectedTenant] = useState(null)
  const [monthSummaries, setMonthSummaries] = useState([])
  const [transactions, setTransactions] = useState([])
  const [allocationSummary, setAllocationSummary] = useState({})
  const [loading, setLoading] = useState(true)
  const [viewYear, setViewYear] = useState(new Date().getFullYear())
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [exporting, setExporting] = useState(false)

  useEffect(() => { fetchTenants() }, [])
  useEffect(() => { if (selectedTenant) fetchPaymentData(selectedTenant) }, [selectedTenant, viewYear])

  async function fetchTenants() {
    const [{ data: allTenants }, { data: props }] = await Promise.all([
      supabase.from('tenants').select('*, properties(address, late_fee_enabled, late_fee_type, late_fee_amount, late_fee_grace_days)').order('created_at', { ascending: false }),
      supabase.from('properties').select('id').eq('user_id', user.id)
    ])
    const propIds = new Set((props || []).map(p => p.id))
    const data = (allTenants || []).filter(t => propIds.has(t.property_id))
    const sorted = [...data].sort((a, b) => (a.is_archived ? 1 : 0) - (b.is_archived ? 1 : 0))
    setTenants(sorted)
    if (sorted.length > 0) setSelectedTenant(sorted[0])
    setLoading(false)
  }

  async function fetchPaymentData(tenant) {
    const [{ data: allocs }, { data: txns }, { data: allYearAllocs }, { data: tenantRenewals }] = await Promise.all([
      supabase
        .from('payment_allocations')
        .select('*, payments(id, date_received, total_amount, ref_no, note, proof_url)')
        .eq('tenant_id', tenant.id)
        .eq('year', viewYear),
      supabase
        .from('payments')
        .select('*')
        .eq('tenant_id', tenant.id)
        .order('date_received', { ascending: false }),
      supabase
        .from('payment_allocations')
        .select('*')
        .eq('tenant_id', tenant.id),
      supabase
        .from('lease_renewals')
        .select('*')
        .eq('tenant_id', tenant.id)
        .order('new_start', { ascending: true })
    ])

    const allocSummary = {}
    for (const a of (allYearAllocs || [])) {
      if (!allocSummary[a.payment_id]) allocSummary[a.payment_id] = []
      allocSummary[a.payment_id].push({ month: a.month, year: a.year, amount: Number(a.amount_allocated) })
    }
    setAllocationSummary(allocSummary)

    const dueDay = Number(tenant.due_day || 8)

    const [allocsWithUrls, txnsWithUrls] = await Promise.all([
      Promise.all((allocs || []).map(async a => {
        if (!a.payments?.proof_url) return a
        const signed = await signStorageUrl('payment-proofs', a.payments.proof_url)
        return signed ? { ...a, payments: { ...a.payments, proof_url: signed } } : a
      })),
      Promise.all((txns || []).map(async t => {
        if (!t.proof_url) return t
        const signed = await signStorageUrl('payment-proofs', t.proof_url)
        return signed ? { ...t, proof_url: signed } : t
      }))
    ])

    const tenancyStart = tenant.lease_start || tenant.move_in || null
    const lateFeeConfig = tenant.properties ? {
      late_fee_enabled: tenant.properties.late_fee_enabled,
      late_fee_type: tenant.properties.late_fee_type,
      late_fee_amount: tenant.properties.late_fee_amount,
      late_fee_grace_days: tenant.properties.late_fee_grace_days,
    } : null
    const summaries = MONTHS.map((name, i) => {
      const month = i + 1
      const monthAllocs = allocsWithUrls.filter(a => a.month === month)
      const monthRent = getRentForMonth(tenantRenewals || [], tenant, viewYear, month)
      const s = buildMonthSummary(month, viewYear, monthAllocs, monthRent, dueDay, tenancyStart, tenant.move_out_date || null, lateFeeConfig)
      return { ...s, name }
    })

    setMonthSummaries(summaries)
    setTransactions(txnsWithUrls)
  }

  function getAllocationLabel(paymentId) {
    const list = allocationSummary[paymentId]
    if (!list || list.length === 0) return null
    return list
      .map(a => `${MONTHS[a.month - 1]} ${a.year} (₱${a.amount.toLocaleString()})`)
      .join(', ')
  }

  async function uploadProof(tenantId, proofFile) {
    if (!proofFile) return null
    setUploading(true)
    const ext = proofFile.name.split('.').pop()
    const path = `${tenantId}/payment-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('payment-proofs').upload(path, proofFile)
    if (error) { setUploading(false); toast('Upload failed: ' + error.message, 'error'); return null }
    setUploading(false)
    return path
  }

  async function savePayment({ form, allocations, proofFile }) {
    if (!form.date_received || !form.total_amount) {
      toast('Date and amount are required.', 'error')
      return false
    }
    const totalAllocated = Object.values(allocations).reduce((s, v) => s + (Number(v) || 0), 0)
    if ((Number(form.total_amount) || 0) - totalAllocated < 0) {
      toast('Allocated amount exceeds total payment.', 'error')
      return false
    }
    setSaving(true)

    let proofPath = null
    if (proofFile) proofPath = await uploadProof(selectedTenant.id, proofFile)

    const { data: pmt, error } = await supabase
      .from('payments')
      .insert([{
        tenant_id: selectedTenant.id,
        date_received: form.date_received,
        total_amount: Number(form.total_amount),
        ref_no: form.ref_no || null,
        proof_url: proofPath,
        note: form.note || null
      }])
      .select()
      .single()

    if (error) {
      toast('Error saving payment: ' + error.message, 'error')
      setSaving(false)
      return false
    }

    const allocRows = Object.entries(allocations)
      .filter(([, v]) => Number(v) > 0)
      .map(([key, v]) => {
        const [year, month] = key.split('-').map(Number)
        return { payment_id: pmt.id, tenant_id: selectedTenant.id, month, year, amount_allocated: Number(v) }
      })

    if (allocRows.length > 0) {
      const { error: allocError } = await supabase.from('payment_allocations').insert(allocRows)
      if (allocError) toast('Payment saved but allocations failed: ' + allocError.message, 'error')
    }

    setSaving(false)
    toast('Payment logged.')
    fetchPaymentData(selectedTenant)
    return true
  }

  async function saveEdit({ editingTxn, form, proofFile }) {
    if (!form.date_received || !form.total_amount) {
      toast('Date and amount are required.', 'error')
      return false
    }
    setSaving(true)

    const updateData = {
      date_received: form.date_received,
      total_amount: Number(form.total_amount),
      ref_no: form.ref_no || null,
      note: form.note || null,
    }
    if (proofFile) {
      const newPath = await uploadProof(selectedTenant.id, proofFile)
      if (newPath) updateData.proof_url = newPath
    }

    const { error } = await supabase
      .from('payments')
      .update(updateData)
      .eq('id', editingTxn.id)

    if (error) {
      toast('Error: ' + error.message, 'error')
      setSaving(false)
      return false
    }

    setSaving(false)
    toast('Transaction updated.')
    fetchPaymentData(selectedTenant)
    return true
  }

  async function deleteTransaction(txn) {
    const { error } = await supabase.from('payments').delete().eq('id', txn.id)
    if (error) { toast('Error deleting payment: ' + error.message, 'error'); return }
    toast('Payment removed.')
    fetchPaymentData(selectedTenant)
  }

  async function deleteAllocation(allocId) {
    await supabase.from('payment_allocations').delete().eq('id', allocId)
    toast('Allocation removed.')
    fetchPaymentData(selectedTenant)
  }

  async function handleExport({ exportFrom, exportTo }) {
    if (!exportFrom || !exportTo) {
      toast('Please select a start and end date.', 'error')
      return false
    }
    const startDate = new Date(exportFrom)
    const endDate = new Date(exportTo)
    if (startDate > endDate) {
      toast('Start date must be before end date.', 'error')
      return false
    }

    setExporting(true)

    const [{ data: allAllocs }, { data: allTxns }, { data: exportRenewals }] = await Promise.all([
      supabase
        .from('payment_allocations')
        .select('*, payments(id, date_received, total_amount, ref_no, note, proof_url)')
        .eq('tenant_id', selectedTenant.id),
      supabase
        .from('payments')
        .select('*')
        .eq('tenant_id', selectedTenant.id),
      supabase
        .from('lease_renewals')
        .select('*')
        .eq('tenant_id', selectedTenant.id)
        .order('new_start', { ascending: true })
    ])

    const dueDay = Number(selectedTenant.due_day || 8)
    const monthsInRange = getMonthsInRange(startDate, endDate)

    const tenancyStart = selectedTenant.lease_start || selectedTenant.move_in || null
    const exportSummaries = monthsInRange.map(({ month, year }) => {
      const monthAllocs = (allAllocs || []).filter(a => a.month === month && a.year === year)
      const monthRent = getRentForMonth(exportRenewals || [], selectedTenant, year, month)
      const s = buildMonthSummary(month, year, monthAllocs, monthRent, dueDay, tenancyStart, selectedTenant.move_out_date || null)
      return { ...s, label: `${MONTHS[month - 1]} ${year}` }
    })

    const allocSummaryForExport = {}
    for (const a of (allAllocs || [])) {
      if (!allocSummaryForExport[a.payment_id]) allocSummaryForExport[a.payment_id] = []
      allocSummaryForExport[a.payment_id].push({ month: a.month, year: a.year, amount: Number(a.amount_allocated) })
    }

    const rangeTxns = (allTxns || [])
      .filter(t => t.date_received >= exportFrom && t.date_received <= exportTo)
      .map(t => {
        const list = allocSummaryForExport[t.id]
        const allocationLabel = list && list.length > 0
          ? list.map(a => `${MONTHS[a.month - 1]} ${a.year} (PHP ${a.amount.toLocaleString()})`).join(', ')
          : null
        return { ...t, allocationLabel }
      })

    const fromLabel = `${MONTHS[startDate.getMonth()]} ${startDate.getFullYear()}`
    const toLabel = `${MONTHS[endDate.getMonth()]} ${endDate.getFullYear()}`
    const periodLabel = fromLabel === toLabel ? fromLabel : `${fromLabel} - ${toLabel}`

    exportPaymentStatement({
      tenant: selectedTenant,
      property: selectedTenant.properties,
      periodLabel,
      monthSummaries: exportSummaries,
      transactions: rangeTxns
    })

    setExporting(false)
    toast('Statement exported.')
    return true
  }

  return {
    tenants, selectedTenant, setSelectedTenant,
    monthSummaries, transactions, allocationSummary,
    loading, viewYear, setViewYear,
    saving, uploading, exporting,
    getAllocationLabel,
    savePayment, saveEdit, deleteTransaction, deleteAllocation, handleExport,
  }
}
