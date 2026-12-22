import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { usePayments } from '../hooks/usePayments'
import { MONTHS_SHORT, toISODate } from '../utils/dateHelpers'
import { FIRST_TRACKED_YEAR, countsTowardOutstanding } from '../utils/paymentStatus'
import LogPaymentModal from '../components/modals/LogPaymentModal'
import EditTransactionModal from '../components/modals/EditTransactionModal'
import ExportStatementModal from '../components/modals/ExportStatementModal'
import { Plus, ChevronDown, ChevronUp, Receipt, Trash2, Pencil, X, Download, Coins, AlertCircle, XCircle, Clock } from 'lucide-react'

function StatusBadge({ status }) {
  const styles = {
    paid:    'bg-green-50 text-green-700',
    late:    'bg-amber-50 text-amber-700',
    partial: 'bg-blue-50 text-blue-700',
    unpaid:  'bg-red-50 text-red-600',
    due:     'bg-slate-100 text-slate-600',
    advance: 'bg-indigo-50 text-indigo-600',
    outOfTerm: 'bg-orange-50 text-orange-700',
    future:  'bg-gray-100 text-gray-400',
    noRent:  'bg-gray-100 text-gray-500',
  }
  const labels = { paid:'Paid', late:'Late', partial:'Partial', unpaid:'Unpaid', due:'Due', advance:'Advance', outOfTerm:'Out of term', future:'—', noRent:'No rent set' }
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${styles[status]||styles.unpaid}`}>
      {labels[status]||'Unpaid'}
    </span>
  )
}

const MAX_LISTED_MONTHS = 6

function AllTimeBalanceCard({ balance }) {
  const { status, total, months, from, noRentSet } = balance
  let value = '—'
  let valueColor = 'text-gray-400'
  let detail = 'Loading…'
  if (status === 'error') {
    detail = "Couldn't load balance"
  } else if (status === 'ready' && noRentSet) {
    detail = 'No rent set'
  } else if (status === 'ready') {
    value = `₱${total.toLocaleString()}`
    valueColor = total > 0 ? 'text-red-500' : 'text-green-600'
    const since = `${MONTHS_SHORT[from.getMonth()]} ${from.getFullYear()}`
    detail = total > 0
      ? `${months.length} month${months.length === 1 ? '' : 's'} with a balance since ${since}`
      : `All clear since ${since}`
  }
  const listed = months.slice(0, MAX_LISTED_MONTHS)
  const hidden = months.length - listed.length
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 mb-3 min-w-0">
      <div className="flex items-center gap-1.5 text-gray-400 mb-1"><AlertCircle size={14}/><span className="text-xs">Total outstanding (all time)</span></div>
      <div className={`text-xl font-semibold truncate ${valueColor}`}>{value}</div>
      <div className="text-xs text-gray-400 mt-0.5">{detail}</div>
      {listed.length > 0 && (
        <div className="text-xs text-gray-500 mt-1">
          {listed.map(m => `${MONTHS_SHORT[m.month - 1]} ${m.year}`).join(' · ')}
          {hidden > 0 && ` · +${hidden} more`}
        </div>
      )}
    </div>
  )
}

function SegmentedControl({ active }) {
  const navigate = useNavigate()
  return (
    <div className="inline-flex items-center bg-gray-100 rounded-full p-0.5">
      <button
        onClick={() => active !== 'income' && navigate('/payments')}
        className={`px-4 py-1.5 text-sm rounded-full font-medium transition-colors ${
          active === 'income' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
        }`}
      >
        Income
      </button>
      <button
        onClick={() => active !== 'expenses' && navigate('/expenses')}
        className={`px-4 py-1.5 text-sm rounded-full font-medium transition-colors ${
          active === 'expenses' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
        }`}
      >
        Expenses
      </button>
    </div>
  )
}

export default function Payments() {
  const {
    tenants, selectedTenant, setSelectedTenant,
    monthSummaries, transactions, allTimeBalance,
    loading, viewYear, setViewYear,
    saving, uploading, exporting,
    getAllocationLabel, getMonthSummariesForYear,
    savePayment, saveEdit, deleteTransaction, deleteAllocation, handleExport,
    addProof, deleteProof,
  } = usePayments()

  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const tid = location.state?.tenantId
    if (tid && tenants.length > 0) {
      const match = tenants.find(t => t.id === tid)
      if (match) setSelectedTenant(match)
      navigate(location.pathname, { replace: true, state: {} })
    }
  }, [location.state, tenants])

  const [showLogModal, setShowLogModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showExportModal, setShowExportModal] = useState(false)
  const [logStep, setLogStep] = useState(1)
  const [editingTxn, setEditingTxn] = useState(null)
  const [proofFiles, setProofFiles] = useState([])
  const [allocYear, setAllocYear] = useState(new Date().getFullYear())
  const [expandedMonth, setExpandedMonth] = useState(null)
  const [exportFrom, setExportFrom] = useState('')
  const [exportTo, setExportTo] = useState('')

  const emptyForm = { date_received: '', total_amount: '', ref_no: '', note: '' }
  const [form, setForm] = useState(emptyForm)
  const f = (k, v) => setForm(p => ({ ...p, [k]: v }))
  const [allocations, setAllocations] = useState({})

  const totalAllocated = Object.values(allocations).reduce((s, v) => s + (Number(v) || 0), 0)
  const remaining = (Number(form.total_amount) || 0) - totalAllocated

  function buildAllocKey(month, year) { return `${year}-${month}` }
  function setAlloc(month, year, value) {
    setAllocations(prev => ({ ...prev, [buildAllocKey(month, year)]: value }))
  }
  function applyCurrentMonth() {
    const now = new Date()
    setAllocations({ [buildAllocKey(now.getMonth() + 1, now.getFullYear())]: form.total_amount })
  }

  function openLog() {
    setForm(emptyForm)
    setAllocations({})
    setProofFiles([])
    setLogStep(1)
    setAllocYear(viewYear)
    setShowLogModal(true)
  }

  function openEdit(txn) {
    setEditingTxn(txn)
    setForm({ date_received: txn.date_received, total_amount: txn.total_amount, ref_no: txn.ref_no || '', note: txn.note || '' })
    setShowEditModal(true)
  }

  function openExportModal() {
    const now = new Date()
    setExportFrom(toISODate(new Date(now.getFullYear(), 0, 1)))
    setExportTo(toISODate(new Date(now.getFullYear(), 11, 31)))
    setShowExportModal(true)
  }

  function setPreset(preset) {
    const now = new Date()
    if (preset === 'thisYear') {
      setExportFrom(toISODate(new Date(now.getFullYear(), 0, 1)))
      setExportTo(toISODate(new Date(now.getFullYear(), 11, 31)))
    } else if (preset === 'last6') {
      setExportFrom(toISODate(new Date(now.getFullYear(), now.getMonth() - 5, 1)))
      setExportTo(toISODate(now))
    } else if (preset === 'last3') {
      setExportFrom(toISODate(new Date(now.getFullYear(), now.getMonth() - 2, 1)))
      setExportTo(toISODate(now))
    }
  }

  async function handleSavePayment() {
    const ok = await savePayment({ form, allocations, proofFiles })
    if (ok) {
      setShowLogModal(false)
      setForm(emptyForm)
      setAllocations({})
      setProofFiles([])
      setLogStep(1)
    }
  }

  async function handleSaveEdit() {
    const ok = await saveEdit({ editingTxn, form })
    if (ok) setShowEditModal(false)
  }

  async function handleDeleteTransaction(txn) {
    if (!confirm(`Delete ₱${Number(txn.total_amount).toLocaleString()} payment from ${txn.date_received}? This will permanently remove the payment and all its allocations. This cannot be undone.`)) return
    await deleteTransaction(txn)
  }

  async function handleDeleteAllocation(allocId) {
    if (!confirm('Remove this allocation?')) return
    await deleteAllocation(allocId)
  }

  async function handleExportAction() {
    const ok = await handleExport({ exportFrom, exportTo })
    if (ok) setShowExportModal(false)
  }

  const availableYears = Array.from({ length: (new Date().getFullYear() + 1) - FIRST_TRACKED_YEAR + 1 }, (_, i) => FIRST_TRACKED_YEAR + i)
  const allocMonthSummaries = showLogModal ? getMonthSummariesForYear(allocYear) : []

  const outstanding = monthSummaries.filter(countsTowardOutstanding).reduce((s, m) => s + Math.max(m.balance, 0), 0)
  const totalCollected = monthSummaries.reduce((s, m) => s + m.totalPaid, 0)
  const unpaidCount = monthSummaries.filter(m => m.status === 'unpaid').length
  const partialCount = monthSummaries.filter(m => m.status === 'partial').length

  if (loading) return <p className="p-4 md:p-6 text-sm text-gray-400">Loading...</p>

  return (
    <div className="p-4 md:p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="text-lg font-semibold text-gray-900">Payments</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={openExportModal}
            disabled={!selectedTenant}
            className="flex items-center gap-2 px-4 py-2 border border-gray-200 text-sm rounded-lg hover:bg-gray-50 text-gray-700 disabled:opacity-50">
            <Download size={16} /> Export PDF
          </button>
          <button onClick={openLog}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700">
            <Plus size={16} /> Log payment
          </button>
        </div>
      </div>

      <div className="mb-4">
        <SegmentedControl active="income" />
      </div>

      {tenants.length > 1 && (
        <div className="mb-4">
          <label className="block text-xs font-medium text-gray-500 mb-1">Tenant</label>
          <select
            className="w-full sm:max-w-sm border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
            value={selectedTenant?.id || ''}
            onChange={e => setSelectedTenant(tenants.find(t => t.id === e.target.value))}>
            {tenants.filter(t => !t.is_archived).map(t => (
              <option key={t.id} value={t.id}>
                {t.name}{t.unit_label ? ` — ${t.unit_label}` : t.properties?.address ? ` — ${t.properties.address}` : ''}
              </option>
            ))}
            {tenants.some(t => t.is_archived) && <>
              <option disabled>──────────────</option>
              {tenants.filter(t => t.is_archived).map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}{t.unit_label ? ` — ${t.unit_label}` : t.properties?.address ? ` — ${t.properties.address}` : ''} (Archived)
                </option>
              ))}
            </>}
          </select>
        </div>
      )}

      {selectedTenant && (
        <>
          {/* Tenant info card */}
          <div className="bg-white border border-gray-200 rounded-xl px-5 py-4 mb-4 overflow-hidden">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-gray-900 truncate">{selectedTenant.name}</div>
                <div className="flex items-baseline text-xs text-gray-400 mt-0.5 min-w-0 overflow-hidden">
                  <span className="truncate min-w-0">{selectedTenant.properties?.address}</span>
                  <span className="whitespace-nowrap flex-shrink-0"> · {Number(selectedTenant.rent) > 0 ? `₱${Number(selectedTenant.rent).toLocaleString()}/mo` : 'No rent set'} · Due day {selectedTenant.due_day}</span>
                </div>
              </div>
              <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
                <button onClick={() => setViewYear(y => y - 1)} className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">‹</button>
                <span className="text-sm font-medium w-12 text-center">{viewYear}</span>
                <button onClick={() => setViewYear(y => y + 1)} className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">›</button>
              </div>
            </div>
          </div>

          <div className="sm:hidden flex items-center justify-between mb-4">
            <span className="text-xs font-medium text-gray-500">Year</span>
            <div className="flex items-center gap-2">
              <button onClick={() => setViewYear(y => y - 1)} className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">‹</button>
              <span className="text-sm font-medium w-12 text-center">{viewYear}</span>
              <button onClick={() => setViewYear(y => y + 1)} className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">›</button>
            </div>
          </div>

          <AllTimeBalanceCard balance={allTimeBalance} />

          {/* Mobile stats */}
          <div className="sm:hidden grid grid-cols-2 gap-3 mb-4">
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <div className="flex items-center gap-1.5 text-gray-400 mb-1"><Coins size={14}/><span className="text-xs">Collected</span></div>
              <div className="text-xl font-semibold text-gray-900">₱{totalCollected.toLocaleString()}</div>
              <div className="text-xs text-gray-400 mt-0.5">in {viewYear}</div>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <div className="flex items-center gap-1.5 text-gray-400 mb-1"><AlertCircle size={14}/><span className="text-xs">Outstanding</span></div>
              <div className={`text-xl font-semibold ${outstanding > 0 ? 'text-red-500' : 'text-green-600'}`}>₱{outstanding.toLocaleString()}</div>
              <div className="text-xs text-gray-400 mt-0.5">{outstanding > 0 ? `balance due in ${viewYear}` : `all clear in ${viewYear}`}</div>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <div className="flex items-center gap-1.5 text-gray-400 mb-1"><XCircle size={14}/><span className="text-xs">Unpaid months</span></div>
              <div className={`text-xl font-semibold ${unpaidCount > 0 ? 'text-red-500' : 'text-gray-900'}`}>{unpaidCount}</div>
              <div className="text-xs text-gray-400 mt-0.5">{unpaidCount > 0 ? 'months unpaid' : 'all paid'}</div>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <div className="flex items-center gap-1.5 text-gray-400 mb-1"><Clock size={14}/><span className="text-xs">Partial months</span></div>
              <div className={`text-xl font-semibold ${partialCount > 0 ? 'text-amber-500' : 'text-gray-900'}`}>{partialCount}</div>
              <div className="text-xs text-gray-400 mt-0.5">{partialCount > 0 ? 'months partial' : 'all complete'}</div>
            </div>
          </div>

          {/* Desktop stats */}
          <div className="hidden sm:grid sm:grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            {[
              { label: `Collected ${viewYear}`, value: `₱${totalCollected.toLocaleString()}`, color: 'text-gray-900' },
              { label: `Outstanding ${viewYear}`, value: `₱${outstanding.toLocaleString()}`, color: outstanding > 0 ? 'text-red-500' : 'text-green-600' },
              { label: 'Unpaid months', value: unpaidCount, color: unpaidCount > 0 ? 'text-red-500' : 'text-gray-900' },
              { label: 'Partial months', value: partialCount, color: partialCount > 0 ? 'text-amber-500' : 'text-gray-900' },
            ].map(s => (
              <div key={s.label} className="bg-gray-50 rounded-xl p-4">
                <div className="text-xs text-gray-400 mb-1">{s.label}</div>
                <div className={`text-xl font-semibold ${s.color}`}>{s.value}</div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden mb-4">
            <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
              <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">Monthly breakdown — {viewYear}</span>
            </div>
            {monthSummaries.map(m => (
              <div key={m.month} className="border-b border-gray-100 last:border-0">
                <div
                  className="flex items-center justify-between px-4 md:px-5 py-3 hover:bg-gray-50 cursor-pointer"
                  onClick={() => setExpandedMonth(expandedMonth === m.month ? null : m.month)}>
                  <div className="flex items-center gap-3">
                    <div className="w-20 md:w-24 text-sm font-medium text-gray-900">{m.name}</div>
                    <StatusBadge status={m.status} />
                  </div>
                  <div className="flex items-center gap-3 md:gap-6">
                    <div className="text-right">
                      <div className="text-xs text-gray-400">Paid</div>
                      <div className="text-sm font-medium text-gray-900">
                        {m.totalPaid > 0 ? `₱${m.totalPaid.toLocaleString()}` : '—'}
                      </div>
                    </div>
                    <div className="text-right hidden sm:block">
                      <div className="text-xs text-gray-400">Balance</div>
                      <div className={`text-sm font-medium ${
                        m.balance > 0 && countsTowardOutstanding(m) ? 'text-red-500'
                        : m.status === 'due' ? 'text-gray-600'
                        : 'text-green-600'
                      }`}>
                        {m.notApplicable ? '—' : m.balance > 0 ? `₱${m.balance.toLocaleString()}` : '—'}
                      </div>
                    </div>
                    <div className="text-gray-400">
                      {expandedMonth === m.month ? <ChevronUp size={15}/> : <ChevronDown size={15}/>}
                    </div>
                  </div>
                </div>

                {expandedMonth === m.month && (
                  <div className="bg-gray-50 px-4 md:px-5 py-3 border-t border-gray-100">
                    {m.allocations.length === 0 ? (
                      <p className="text-xs text-gray-400">No payments recorded for this month.</p>
                    ) : (
                      <div className="space-y-2">
                        {m.allocations.map(a => (
                          <div key={a.id} className="flex items-center justify-between bg-white border border-gray-200 rounded-lg px-4 py-2.5 min-w-0 gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-gray-900 truncate">
                                ₱{Number(a.amount_allocated).toLocaleString()}
                                <span className="text-xs font-normal text-gray-400 ml-2">
                                  from ₱{Number(a.payments?.total_amount).toLocaleString()} on {a.payments?.date_received}
                                </span>
                              </div>
                              <div className="text-xs text-gray-400 mt-0.5 truncate">
                                {a.payments?.ref_no && <span>Ref: {a.payments.ref_no}</span>}
                                {a.payments?.note && <span> · {a.payments.note}</span>}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {(a.payments?.proofs || []).map(p => (
                                <a key={p.id} href={p.file_url} target="_blank" rel="noreferrer"
                                  className="text-xs text-green-600 hover:underline flex items-center gap-1">
                                  <Receipt size={12}/> Proof
                                </a>
                              ))}
                              <button onClick={() => handleDeleteAllocation(a.id)}
                                className="text-gray-300 hover:text-red-400 p-1">
                                <X size={14}/>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {m.lateFee > 0 && (
                      <div className="mt-2 flex items-center justify-between rounded-lg bg-amber-50 border border-amber-100 px-3 py-2 text-xs">
                        <span className="text-amber-700 font-medium">Late fee applicable</span>
                        <span className="text-amber-700 font-semibold">₱{m.lateFee.toLocaleString()}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
              <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">All transactions</span>
            </div>
            {transactions.length === 0 ? (
              <div className="text-center py-10 text-sm text-gray-400">No transactions yet.</div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block">
                  <table className="w-full text-sm">
                    <thead className="text-xs text-gray-500 uppercase tracking-wide border-b border-gray-100">
                      <tr>
                        <th className="text-left px-5 py-3">Date received</th>
                        <th className="text-left px-5 py-3">Amount</th>
                        <th className="text-left px-5 py-3">Reference</th>
                        <th className="text-left px-5 py-3">Allocated to</th>
                        <th className="text-left px-5 py-3">Note</th>
                        <th className="text-left px-5 py-3">Proof</th>
                        <th className="px-5 py-3"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map(t => (
                        <tr key={t.id} className="border-t border-gray-100 hover:bg-gray-50">
                          <td className="px-5 py-3 text-gray-900">{t.date_received}</td>
                          <td className="px-5 py-3 font-medium text-gray-900">₱{Number(t.total_amount).toLocaleString()}</td>
                          <td className="px-5 py-3 text-gray-500">{t.ref_no || '—'}</td>
                          <td className="px-5 py-3 text-gray-500 max-w-[200px]">
                            <div className="truncate">{getAllocationLabel(t.id) || <span className="text-gray-300">Not allocated</span>}</div>
                          </td>
                          <td className="px-5 py-3 text-gray-500 max-w-xs truncate">{t.note || '—'}</td>
                          <td className="px-5 py-3">
                            {t.proofs && t.proofs.length > 0 ? (
                              <div className="flex flex-col gap-1">
                                {t.proofs.map(p => (
                                  <a key={p.id} href={p.file_url} target="_blank" rel="noreferrer"
                                    className="flex items-center gap-1 text-xs text-green-600 hover:underline">
                                    <Receipt size={12}/> View
                                  </a>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400">—</span>
                            )}
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex items-center justify-end gap-2">
                              <button onClick={() => openEdit(t)}
                                className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600">
                                <Pencil size={12}/> Edit
                              </button>
                              <button onClick={() => handleDeleteTransaction(t)}
                                className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-red-100 rounded-lg hover:bg-red-50 text-red-400">
                                <Trash2 size={12}/> Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile cards */}
                <div className="md:hidden divide-y divide-gray-100">
                  {transactions.map(t => (
                    <div key={t.id} className="px-4 py-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-medium text-gray-900">₱{Number(t.total_amount).toLocaleString()}</div>
                          <div className="text-xs text-gray-400">{t.date_received}</div>
                        </div>
                        <div className="flex gap-2 flex-shrink-0">
                          <button onClick={() => openEdit(t)}
                            className="flex items-center gap-1 px-2.5 py-2 text-xs border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600">
                            <Pencil size={12}/> Edit
                          </button>
                          <button onClick={() => handleDeleteTransaction(t)}
                            className="flex items-center gap-1 px-2.5 py-2 text-xs border border-red-100 rounded-lg hover:bg-red-50 text-red-400">
                            <Trash2 size={12}/> Del
                          </button>
                        </div>
                      </div>
                      {t.ref_no && <div className="text-xs text-gray-500">Ref: {t.ref_no}</div>}
                      <div className="text-xs text-gray-500 truncate">
                        Applied to: {getAllocationLabel(t.id) || <span className="text-gray-300">Not allocated</span>}
                      </div>
                      {t.note && <div className="text-xs text-gray-500">{t.note}</div>}
                      {t.proofs && t.proofs.length > 0 && (
                        <div className="flex flex-col gap-1">
                          {t.proofs.map(p => (
                            <a key={p.id} href={p.file_url} target="_blank" rel="noreferrer"
                              className="flex items-center gap-1 text-xs text-green-600 hover:underline">
                              <Receipt size={12}/> View proof
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}

      <LogPaymentModal
        show={showLogModal}
        onClose={() => setShowLogModal(false)}
        form={form} f={f}
        proofFiles={proofFiles} setProofFiles={setProofFiles}
        logStep={logStep} setLogStep={setLogStep}
        allocations={allocations} setAlloc={setAlloc} applyCurrentMonth={applyCurrentMonth}
        remaining={remaining}
        allocYear={allocYear} setAllocYear={setAllocYear}
        availableYears={availableYears} allocMonthSummaries={allocMonthSummaries}
        saving={saving} uploading={uploading}
        onSave={handleSavePayment}
      />

      <EditTransactionModal
        show={showEditModal} editingTxn={editingTxn}
        onClose={() => setShowEditModal(false)}
        form={form} f={f}
        proofs={editingTxn?.proofs || []}
        uploading={uploading}
        saving={saving}
        onAddProof={(file) => addProof(editingTxn.id, file)}
        onDeleteProof={(proofId, fileUrl) => deleteProof(proofId, fileUrl, editingTxn.id)}
        onSave={handleSaveEdit}
      />

      <ExportStatementModal
        show={showExportModal} selectedTenant={selectedTenant}
        onClose={() => setShowExportModal(false)}
        exportFrom={exportFrom} setExportFrom={setExportFrom}
        exportTo={exportTo} setExportTo={setExportTo}
        exporting={exporting}
        onExport={handleExportAction}
        onPreset={setPreset}
      />
    </div>
  )
}
