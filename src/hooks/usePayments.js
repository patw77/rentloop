import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { exportPaymentStatement } from '../lib/exportPdf'
import { MONTHS, getMonthsInRange, parseLocalDate } from '../utils/dateHelpers'
import { buildAllocationSummary, buildMonthSummary, computeAllTimeBalance, getRentForMonth, resolveMoveOutDate, resolveTenancyStart } from '../utils/paymentStatus'
import { fetchAllRows } from '../lib/fetchAllRows'
import { signStorageUrl, extractStoragePath } from '../lib/storage'

function buildLateFeeConfig(tenant) {
  if (!tenant?.properties) return null
  return {
    late_fee_enabled: tenant.properties.late_fee_enabled,
    late_fee_type: tenant.properties.late_fee_type,
    late_fee_amount: tenant.properties.late_fee_amount,
    late_fee_grace_days: tenant.properties.late_fee_grace_days,
  }
}

const ALL_TIME_LOADING = { status: 'loading', total: 0, months: [], from: null }

export function usePayments() {
  const toast = useToast()
  const { user } = useAuth()
  const [tenants, setTenants] = useState([])
  const [selectedTenant, setSelectedTenantState] = useState(null)
  const [allTimeBalance, setAllTimeBalance] = useState(ALL_TIME_LOADING)
  const requestRef = useRef(0)
  const [monthSummaries, setMonthSummaries] = useState([])
  const [transactions, setTransactions] = useState([])
  const [allocationSummary, setAllocationSummary] = useState({})
  const [allYearAllocations, setAllYearAllocations] = useState([])
  const [renewals, setRenewals] = useState([])
  const [loading, setLoading] = useState(true)
  const [viewYear, setViewYear] = useState(new Date().getFullYear())
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  function setSelectedTenant(tenant) {
    if (tenant?.id !== selectedTenant?.id) setAllTimeBalance(ALL_TIME_LOADING)
    setSelectedTenantState(tenant)
  }

  useEffect(() => { fetchTenants() }, [])
  useEffect(() => { if (selectedTenant) fetchPaymentData(selectedTenant) }, [selectedTenant, viewYear, reloadKey])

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
    const requestId = ++requestRef.current
    const isStale = () => requestId !== requestRef.current
    const [{ data: allocs }, { data: txns }, allYearResult, renewalsResult] = await Promise.all([
      supabase
        .from('payment_allocations')
        .select('*, payments(id, date_received, total_amount, ref_no, note)')
        .eq('tenant_id', tenant.id)
        .eq('year', viewYear),
      supabase
        .from('payments')
        .select('*')
        .eq('tenant_id', tenant.id)
        .order('date_received', { ascending: false }),
      fetchAllRows(() => supabase
        .from('payment_allocations')
        .select('*, payments(date_received)')
        .eq('tenant_id', tenant.id)),
      fetchAllRows(() => supabase
        .from('lease_renewals')
        .select('*')
        .eq('tenant_id', tenant.id)
        .order('new_start', { ascending: true }))
    ])
    if (isStale()) return

    const allYearAllocs = allYearResult.data || []
    const tenantRenewals = renewalsResult.data || []
    setAllocationSummary(buildAllocationSummary(allYearAllocs))
    setAllYearAllocations(allYearAllocs)
    setRenewals(tenantRenewals)
    if (allYearResult.error || renewalsResult.error) {
      setAllTimeBalance({ status: 'error', total: 0, months: [], from: null })
    } else {
      setAllTimeBalance({ status: 'ready', ...computeAllTimeBalance({ tenant, renewals: tenantRenewals, allocations: allYearAllocs }) })
    }

    const txnIds = (txns || []).map(t => t.id)
    let proofsByTxn = {}
    if (txnIds.length > 0) {
      const { data: proofsData } = await supabase
        .from('payment_proofs')
        .select('*')
        .in('payment_id', txnIds)
        .order('created_at', { ascending: true })
      const signedProofs = await Promise.all((proofsData || []).map(async p => {
        const signed = await signStorageUrl('payment-proofs', p.file_url)
        return { ...p, file_url: signed || p.file_url }
      }))
      if (isStale()) return
      for (const p of signedProofs) {
        if (!proofsByTxn[p.payment_id]) proofsByTxn[p.payment_id] = []
        proofsByTxn[p.payment_id].push(p)
      }
    }

    const dueDay = Number(tenant.due_day || 8)
    const tenancyStart = resolveTenancyStart(tenant, tenantRenewals)
    const lateFeeConfig = buildLateFeeConfig(tenant)

    const allocsWithProofs = (allocs || []).map(a => ({
      ...a,
      payments: a.payments ? { ...a.payments, proofs: proofsByTxn[a.payment_id] || [] } : null
    }))

    const summaries = MONTHS.map((name, i) => {
      const month = i + 1
      const monthAllocs = allocsWithProofs.filter(a => a.month === month)
      const monthRent = getRentForMonth(tenantRenewals, tenant, viewYear, month)
      const s = buildMonthSummary(month, viewYear, monthAllocs, monthRent, dueDay, tenancyStart, resolveMoveOutDate(tenant), lateFeeConfig)
      return { ...s, name }
    })

    setMonthSummaries(summaries)
    setTransactions((txns || []).map(t => ({ ...t, proofs: proofsByTxn[t.id] || [] })))
  }

  function getMonthSummariesForYear(year) {
    if (!selectedTenant) return []
    const dueDay = Number(selectedTenant.due_day || 8)
    const tenancyStart = resolveTenancyStart(selectedTenant, renewals)
    const lateFeeConfig = buildLateFeeConfig(selectedTenant)
    return MONTHS.map((name, i) => {
      const month = i + 1
      const monthAllocs = allYearAllocations.filter(a => a.year === year && a.month === month)
      const monthRent = getRentForMonth(renewals, selectedTenant, year, month)
      const s = buildMonthSummary(month, year, monthAllocs, monthRent, dueDay, tenancyStart, resolveMoveOutDate(selectedTenant), lateFeeConfig)
      return { ...s, name }
    })
  }

  async function fetchProofsForPayment(paymentId) {
    const { data } = await supabase
      .from('payment_proofs')
      .select('*')
      .eq('payment_id', paymentId)
      .order('created_at', { ascending: true })
    const withUrls = await Promise.all((data || []).map(async p => {
      const signed = await signStorageUrl('payment-proofs', p.file_url)
      return { ...p, file_url: signed || p.file_url }
    }))
    setTransactions(prev => prev.map(t => t.id === paymentId ? { ...t, proofs: withUrls } : t))
  }

  function getAllocationLabel(paymentId) {
    const list = allocationSummary[paymentId]
    if (!list || list.length === 0) return null
    return list
      .map(a => `${MONTHS[a.month - 1]} ${a.year} (₱${a.amount.toLocaleString()})`)
      .join(', ')
  }

  async function uploadProofFile(tenantId, file) {
    const ext = file.name.split('.').pop()
    const path = `${tenantId}/payment-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('payment-proofs').upload(path, file)
    if (error) { toast('Upload failed: ' + error.message, 'error'); return null }
    return path
  }

  async function addProof(paymentId, file) {
    setUploading(true)
    const path = await uploadProofFile(selectedTenant.id, file)
    if (!path) { setUploading(false); return false }
    const { error } = await supabase.from('payment_proofs').insert([{ payment_id: paymentId, file_url: path }])
    setUploading(false)
    if (error) { toast('Failed to save proof: ' + error.message, 'error'); return false }
    toast('Proof uploaded.')
    await fetchProofsForPayment(paymentId)
    return true
  }

  async function deleteProof(proofId, fileUrl, paymentId) {
    const path = extractStoragePath('payment-proofs', fileUrl)
    if (path) {
      const { error: removeErr } = await supabase.storage.from('payment-proofs').remove([path])
      if (removeErr) console.error('Failed to remove proof from storage:', removeErr)
    }
    const { error } = await supabase.from('payment_proofs').delete().eq('id', proofId)
    if (error) { toast('Error deleting proof: ' + error.message, 'error'); return }
    toast('Proof removed.')
    await fetchProofsForPayment(paymentId)
  }

  async function savePayment({ form, allocations, proofFiles = [] }) {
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

    const { data: pmt, error } = await supabase
      .from('payments')
      .insert([{
        tenant_id: selectedTenant.id,
        date_received: form.date_received,
        total_amount: Number(form.total_amount),
        ref_no: form.ref_no || null,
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

    if (proofFiles.length > 0) {
      setUploading(true)
      for (const file of proofFiles) {
        const path = await uploadProofFile(selectedTenant.id, file)
        if (path) await supabase.from('payment_proofs').insert([{ payment_id: pmt.id, file_url: path }])
      }
      setUploading(false)
    }

    setSaving(false)
    toast('Payment logged.')
    setReloadKey(k => k + 1)
    return true
  }

  async function saveEdit({ editingTxn, form }) {
    if (!form.date_received || !form.total_amount) {
      toast('Date and amount are required.', 'error')
      return false
    }
    setSaving(true)

    const { error } = await supabase
      .from('payments')
      .update({
        date_received: form.date_received,
        total_amount: Number(form.total_amount),
        ref_no: form.ref_no || null,
        note: form.note || null,
      })
      .eq('id', editingTxn.id)

    setSaving(false)
    if (error) { toast('Error: ' + error.message, 'error'); return false }
    toast('Transaction updated.')
    setReloadKey(k => k + 1)
    return true
  }

  async function deleteTransaction(txn) {
    const proofsForTxn = txn.proofs || []
    if (proofsForTxn.length > 0) {
      const paths = proofsForTxn.map(p => extractStoragePath('payment-proofs', p.file_url)).filter(Boolean)
      if (paths.length > 0) {
        const { error: removeErr } = await supabase.storage.from('payment-proofs').remove(paths)
        if (removeErr) console.error('Failed to remove proof files from storage:', removeErr)
      }
    }
    const { error } = await supabase.from('payments').delete().eq('id', txn.id)
    if (error) { toast('Error deleting payment: ' + error.message, 'error'); return }
    toast('Payment removed.')
    setReloadKey(k => k + 1)
  }

  async function deleteAllocation(allocId) {
    await supabase.from('payment_allocations').delete().eq('id', allocId)
    toast('Allocation removed.')
    setReloadKey(k => k + 1)
  }

  async function handleExport({ exportFrom, exportTo }) {
    if (!exportFrom || !exportTo) {
      toast('Please select a start and end date.', 'error')
      return false
    }
    const startDate = parseLocalDate(exportFrom)
    const endDate = parseLocalDate(exportTo)
    if (startDate > endDate) {
      toast('Start date must be before end date.', 'error')
      return false
    }

    setExporting(true)

    const [{ data: allAllocs }, { data: allTxns }, { data: exportRenewals }] = await Promise.all([
      supabase
        .from('payment_allocations')
        .select('*, payments(id, date_received, total_amount, ref_no, note)')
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

    const tenancyStart = resolveTenancyStart(selectedTenant, exportRenewals || [])
    const exportSummaries = monthsInRange.map(({ month, year }) => {
      const monthAllocs = (allAllocs || []).filter(a => a.month === month && a.year === year)
      const monthRent = getRentForMonth(exportRenewals || [], selectedTenant, year, month)
      const s = buildMonthSummary(month, year, monthAllocs, monthRent, dueDay, tenancyStart, resolveMoveOutDate(selectedTenant))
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
    monthSummaries, transactions, allocationSummary, allTimeBalance,
    loading, viewYear, setViewYear,
    saving, uploading, exporting,
    getAllocationLabel, getMonthSummariesForYear,
    savePayment, saveEdit, deleteTransaction, deleteAllocation, handleExport,
    addProof, deleteProof,
  }
}
