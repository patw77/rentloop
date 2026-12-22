import { useState, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTenants } from '../hooks/useTenants'
import { formatDate, formatTimestampDate, nextDay, parseLocalDate } from '../utils/dateHelpers'
import { checkLeaseDates, checkRenewalDates, latestRenewal, renewalWarningMessage, undoConfirmMessage } from '../utils/renewals'
import RenewLeaseModal from '../components/modals/RenewLeaseModal'
import { useToast } from '../components/Toast'
import { useLockBodyScroll } from '../hooks/useLockBodyScroll'
import { Users, Plus, Eye, Trash2, Pencil, Upload, FileText, X, RefreshCw, Archive, RotateCcw } from 'lucide-react'

function DateInput({ label, value, onChange }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
      <input
        type="date"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
      />
    </div>
  )
}

function InfoRow({ label, value }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
      <div className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-gray-50 text-gray-800 min-h-[36px] truncate">
        {value || '—'}
      </div>
    </div>
  )
}

function initials(name) {
  if (!name) return '?'
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

function leaseStatus(t) {
  if (!t.lease_end) return 'active'
  const diff = (parseLocalDate(t.lease_end) - new Date()) / (1000 * 60 * 60 * 24)
  if (diff < 0) return 'expired'
  if (diff <= 30) return 'expiring'
  return 'active'
}

function LeaseBadge({ tenant }) {
  const s = leaseStatus(tenant)
  const styles = { active: 'bg-green-50 text-green-700', expiring: 'bg-blue-50 text-blue-700', expired: 'bg-amber-50 text-amber-700' }
  const labels = { active: 'Active', expiring: 'Expiring soon', expired: 'Expired' }
  return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${styles[s]}`}>{labels[s]}</span>
}

function ArchiveBadge() {
  return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500">Archived</span>
}

const ID_TYPES = ['PhilSys', 'Passport', "Driver's license", 'SSS', 'GSIS', "Voter's ID", 'TIN', 'Other']
const DOC_TYPES = ['Signed contract', 'Lease agreement', 'Renewal agreement', 'Acknowledgment receipt', 'House rules', 'Other']

export default function Tenants() {
  const toast = useToast()
  const {
    tenants, properties, documents, idProofs, renewals, tenantNotes,
    loading, saving, uploading,
    fetchDocs, fetchIdProofs, fetchRenewals, fetchTenantNotes,
    addTenant, saveTenant, deleteTenant, returnDeposit,
    addIdProof, deleteIdProof, doUploadDoc, deleteDoc,
    saveRenewal, undoRenewal, getTenantCounts,
    archiveTenant, reactivateTenant,
    addTenantNote, deleteTenantNote,
  } = useTenants()

  const location = useLocation()
  const navigate = useNavigate()
  const pendingAdd = useRef(location.state?.openAdd ? (location.state.propertyId || true) : null)

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [showAddModal, setShowAddModal] = useState(false)
  const [showViewModal, setShowViewModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showRenewModal, setShowRenewModal] = useState(false)
  const [selected, setSelected] = useState(null)

  const [idFiles, setIdFiles] = useState([])
  const [editIdFiles, setEditIdFiles] = useState([])
  const [docFiles, setDocFiles] = useState([])
  const [editDocFiles, setEditDocFiles] = useState([])
  const [docName, setDocName] = useState('')
  const [docType, setDocType] = useState('Signed contract')

  const [renewForm, setRenewForm] = useState({ new_start: '', new_end: '', new_rent: '', note: '' })
  const [showReturnModal, setShowReturnModal] = useState(false)
  const [returnForm, setReturnForm] = useState({ deposit_return_date: '', deposit_deduction_amount: '', deposit_deduction_note: '' })

  const [showMoveOutModal, setShowMoveOutModal] = useState(false)
  const [moveOutForm, setMoveOutForm] = useState({ move_out_date: '', move_out_note: '' })

  useLockBodyScroll(showAddModal || showViewModal || showEditModal || showRenewModal || showReturnModal || showMoveOutModal)

  const [newNoteContent, setNewNoteContent] = useState('')

  const [form, setForm] = useState({
    name: '', phone: '', email: '', property_id: '',
    id_type: 'PhilSys', move_in: '', lease_start: '', lease_end: '',
    deposit_amount: '', deposit_date: '',
    rent: '', due_day: '', unit_label: '',
  })

  function updateForm(key, value) {
    setForm(prev => ({ ...prev, [key]: value }))
  }

  function openAdd(presetPropertyId = null) {
    setForm({ name: '', phone: '', email: '', property_id: presetPropertyId || properties[0]?.id || '', id_type: 'PhilSys', move_in: '', lease_start: '', lease_end: '', deposit_amount: '', deposit_date: '', rent: '', due_day: '', unit_label: '' })
    setIdFiles([])
    setDocFiles([])
    setDocName('')
    setDocType('Signed contract')
    setShowAddModal(true)
  }

  useEffect(() => {
    if (pendingAdd.current && !loading && properties.length > 0) {
      const pid = pendingAdd.current === true ? null : pendingAdd.current
      pendingAdd.current = null
      navigate(location.pathname, { replace: true, state: {} })
      openAdd(pid)
    }
  }, [loading, properties])

  async function openView(t) {
    setSelected(t)
    setNewNoteContent('')
    await Promise.all([
      fetchIdProofs(t.id),
      fetchDocs(t.id),
      fetchRenewals(t.id),
      fetchTenantNotes(t.id),
    ])
    setShowViewModal(true)
  }

  function openEdit() {
    setForm({
      name: selected.name, phone: selected.phone, email: selected.email || '',
      property_id: selected.property_id || '', id_type: selected.id_type || 'PhilSys',
      move_in: selected.move_in || '', lease_start: selected.lease_start || '',
      lease_end: selected.lease_end || '',
      deposit_amount: selected.deposit_amount || '', deposit_date: selected.deposit_date || '',
      rent: selected.rent || '', due_day: selected.due_day || '', unit_label: selected.unit_label || '',
    })
    setEditIdFiles([])
    setEditDocFiles([])
    setDocName('')
    setDocType('Signed contract')
    setShowViewModal(false)
    setShowEditModal(true)
  }

  function openRenew() {
    setRenewForm({
      new_start: nextDay(selected.lease_end),
      new_end: '',
      new_rent: selected.rent || '',
      note: ''
    })
    setShowRenewModal(true)
  }

  function validateTenantAmounts(f) {
    const rent = Number(f.rent)
    const dep = Number(f.deposit_amount)
    if (f.rent !== '' && (rent < 0 || rent > 100_000_000)) {
      toast('Monthly rent must be between ₱0 and ₱100,000,000.', 'error')
      return false
    }
    if (f.deposit_amount !== '' && (dep < 0 || dep > 100_000_000)) {
      toast('Deposit amount must be between ₱0 and ₱100,000,000.', 'error')
      return false
    }
    return true
  }

  function validateProperty(f) {
    if (f.property_id) return true
    toast(properties.length === 0 ? 'Add a property first, then add the tenant.' : 'Please select a property.', 'error')
    return false
  }

  function validateLeaseDates(f) {
    const error = checkLeaseDates(f.lease_start, f.lease_end)
    if (error) toast(error, 'error')
    return !error
  }

  async function handleAddTenant() {
    if (!validateProperty(form) || !validateTenantAmounts(form) || !validateLeaseDates(form)) return
    const ok = await addTenant({ form, idFiles, docFiles, docName, docType })
    if (ok) { setShowAddModal(false); setIdFiles([]); setDocFiles([]) }
  }

  async function handleSaveTenant() {
    if (!validateProperty(form) || !validateTenantAmounts(form) || !validateLeaseDates(form)) return
    const ok = await saveTenant({ selected, form })
    if (ok) setShowEditModal(false)
  }

  async function handleDeleteTenant() {
    const { paymentCount, docCount } = await getTenantCounts(selected.id)
    const removeParts = ['their profile']
    if (paymentCount > 0) removeParts.push(`${paymentCount} payment record${paymentCount === 1 ? '' : 's'}`)
    if (docCount > 0) removeParts.push(`${docCount} document${docCount === 1 ? '' : 's'}`)
    const lastPart = removeParts.pop()
    const removeStr = removeParts.length > 0 ? `${removeParts.join(', ')} and ${lastPart}` : lastPart
    if (!confirm(`Delete ${selected.name}? This will permanently remove ${removeStr}. This cannot be undone.`)) return
    const ok = await deleteTenant(selected)
    if (ok) setShowViewModal(false)
  }

  async function handleDeleteDoc(docId, fileUrl) {
    if (!confirm('Delete this document?')) return
    await deleteDoc(docId, fileUrl, selected.id)
  }

  async function handleDeleteIdProof(proofId, fileUrl) {
    if (!confirm('Remove this ID proof?')) return
    await deleteIdProof(proofId, fileUrl, selected.id)
  }

  async function handleUploadIdProof() {
    if (!editIdFiles.length) return
    for (const file of editIdFiles) {
      await addIdProof(selected.id, file, false)
    }
    setEditIdFiles([])
  }

  async function handleReturnDeposit() {
    const ok = await returnDeposit(selected.id, returnForm)
    if (ok) {
      setShowReturnModal(false)
      setSelected({
        ...selected,
        deposit_returned: true,
        deposit_return_date: returnForm.deposit_return_date,
        deposit_deduction_amount: returnForm.deposit_deduction_amount ? Number(returnForm.deposit_deduction_amount) : null,
        deposit_deduction_note: returnForm.deposit_deduction_note || null,
      })
    }
  }

  async function handleSaveRenewal() {
    if (renewForm.new_rent !== '') {
      const rent = Number(renewForm.new_rent)
      if (rent < 0 || rent > 100_000_000) {
        toast('New monthly rent must be between ₱0 and ₱100,000,000.', 'error')
        return
      }
    }
    const { errors, warnings } = checkRenewalDates({
      currentStart: selected.lease_start,
      currentEnd: selected.lease_end,
      newStart: renewForm.new_start,
      newEnd: renewForm.new_end,
    })
    if (errors.length > 0) { toast(errors[0], 'error'); return }
    if (warnings.length > 0 && !confirm(renewalWarningMessage(warnings))) return
    const row = await saveRenewal({ selected, renewForm })
    if (row) {
      setShowRenewModal(false)
      setSelected({ ...selected, ...row })
    }
    await fetchRenewals(selected.id)
  }

  async function handleUndoRenewal(renewal) {
    if (renewal.tenant_id !== selected.id) return
    if (!confirm(undoConfirmMessage(selected, renewal))) return
    const row = await undoRenewal({ tenantId: selected.id, renewal })
    if (row) setSelected({ ...selected, ...row })
    await fetchRenewals(selected.id)
  }

  async function handleArchive() {
    const ok = await archiveTenant(selected.id, moveOutForm.move_out_date, moveOutForm.move_out_note)
    if (ok) {
      setShowMoveOutModal(false)
      setSelected({ ...selected, is_archived: true, move_out_date: moveOutForm.move_out_date, move_out_note: moveOutForm.move_out_note || null })
    }
  }

  async function handleReactivate() {
    if (!confirm(`Reactivate ${selected.name}? This will remove their archived status and move-out record.`)) return
    const ok = await reactivateTenant(selected.id)
    if (ok) setSelected({ ...selected, is_archived: false, move_out_date: null, move_out_note: null })
  }

  async function handleAddNote() {
    if (!newNoteContent.trim()) return
    const ok = await addTenantNote(selected.id, newNoteContent)
    if (ok) setNewNoteContent('')
  }

  async function handleDeleteNote(noteId) {
    if (!confirm('Delete this note?')) return
    await deleteTenantNote(noteId, selected.id)
  }

  const filteredTenants = tenants.filter(t => {
    const matchesSearch = !searchQuery || (t.name || '').toLowerCase().includes(searchQuery.toLowerCase())
    if (statusFilter === 'archived') return t.is_archived && matchesSearch
    if (t.is_archived) return false
    const matchesStatus = statusFilter === 'all' || leaseStatus(t) === statusFilter
    return matchesSearch && matchesStatus
  })

  const selectedRenewals = selected ? renewals.filter(r => r.tenant_id === selected.id) : []

  const formFields = (
    <div className="p-5 space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Full name</label>
          <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
            placeholder="Juan dela Cruz" value={form.name} onChange={e => updateForm('name', e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Phone</label>
          <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
            placeholder="09xx xxx xxxx" value={form.phone} onChange={e => updateForm('phone', e.target.value)} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Email (optional)</label>
          <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
            placeholder="juan@email.com" value={form.email} onChange={e => updateForm('email', e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Property</label>
          <select className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
            value={form.property_id} onChange={e => updateForm('property_id', e.target.value)}>
            <option value="">— Select property —</option>
            {properties.map(p => <option key={p.id} value={p.id}>{p.address}</option>)}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Monthly rent (₱)</label>
          <input type="number" placeholder="0" min="0" max="100000000"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
            value={form.rent} onChange={e => updateForm('rent', e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Due day of month</label>
          <input type="number" min="1" max="31" placeholder="e.g. 5"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
            value={form.due_day} onChange={e => updateForm('due_day', e.target.value)} />
        </div>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1">Unit label (optional, e.g. Unit A)</label>
        <input
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
          placeholder="Unit A"
          value={form.unit_label} onChange={e => updateForm('unit_label', e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Valid ID type</label>
          <select className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
            value={form.id_type} onChange={e => updateForm('id_type', e.target.value)}>
            {ID_TYPES.map(t => <option key={t}>{t}</option>)}
          </select>
        </div>
        <DateInput label="Move-in date" value={form.move_in} onChange={v => updateForm('move_in', v)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <DateInput label="Lease start" value={form.lease_start} onChange={v => updateForm('lease_start', v)} />
        <DateInput label="Lease end" value={form.lease_end} onChange={v => updateForm('lease_end', v)} />
      </div>
      <div className="border-t border-gray-100 pt-4">
        <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">Security deposit</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Amount (₱)</label>
            <input type="number" placeholder="0" min="0" max="100000000"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
              value={form.deposit_amount} onChange={e => updateForm('deposit_amount', e.target.value)} />
          </div>
          <DateInput label="Date collected" value={form.deposit_date} onChange={v => updateForm('deposit_date', v)} />
        </div>
      </div>
    </div>
  )

  const uploadFieldsAdd = (
    <div className="px-5 pb-5 space-y-4 border-t border-gray-100 pt-4">
      <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Attachments (optional)</p>
      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1">ID proof(s)</label>
        <input type="file" accept="image/*,application/pdf" multiple
          className="w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-gray-200 file:text-xs file:bg-gray-50 file:text-gray-700 hover:file:bg-gray-100"
          onChange={e => setIdFiles(Array.from(e.target.files))} />
        {idFiles.length > 0 && <p className="text-xs text-green-600 mt-1">✓ {idFiles.length} file(s) selected</p>}
      </div>
      <div className="space-y-2">
        <label className="block text-xs font-medium text-gray-500">Document (contract, agreement, etc.)</label>
        <select className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
          value={docType} onChange={e => setDocType(e.target.value)}>
          {DOC_TYPES.map(t => <option key={t}>{t}</option>)}
        </select>
        <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
          placeholder="Document name (e.g. Signed lease June 2026)"
          value={docName} onChange={e => setDocName(e.target.value)} />
        <input type="file" accept="image/*,application/pdf" multiple
          className="w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-gray-200 file:text-xs file:bg-gray-50 file:text-gray-700 hover:file:bg-gray-100"
          onChange={e => setDocFiles(Array.from(e.target.files))} />
        {docFiles.length > 0 && <p className="text-xs text-green-600 mt-1">✓ {docFiles.length} file(s) selected</p>}
      </div>
    </div>
  )

  return (
    <div className="p-4 md:p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="text-lg font-semibold text-gray-900">Tenants</h1>
        <button onClick={() => openAdd()} disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 disabled:opacity-50">
          <Plus size={16} /> Add tenant
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <input
          className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
          placeholder="Search by name..."
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
        />
        <select
          className="sm:w-44 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="active">Active lease</option>
          <option value="expiring">Expiring soon</option>
          <option value="expired">Lease expired</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-gray-400">Loading...</p>
      ) : tenants.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Users size={36} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No tenants yet. Add your first one.</p>
        </div>
      ) : filteredTenants.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Users size={36} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No tenants match your search or filter.</p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block bg-white border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
                <tr>
                  <th className="text-left px-5 py-3">Tenant</th>
                  <th className="text-left px-5 py-3">Phone</th>
                  <th className="text-left px-5 py-3">Property</th>
                  <th className="text-left px-5 py-3">Lease end</th>
                  <th className="text-left px-5 py-3">Status</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {filteredTenants.map(t => (
                  <tr key={t.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="px-5 py-3 max-w-[220px]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-green-50 flex items-center justify-center text-xs font-medium text-green-700 flex-shrink-0">
                          {initials(t.name)}
                        </div>
                        <span className="font-medium text-gray-900 truncate">{t.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-gray-500 whitespace-nowrap">{t.phone}</td>
                    <td className="px-5 py-3 text-gray-500 max-w-[200px]"><div className="truncate">{t.properties?.address || '—'}</div></td>
                    <td className="px-5 py-3 text-gray-500">{formatDate(t.lease_end)}</td>
                    <td className="px-5 py-3">{t.is_archived ? <ArchiveBadge /> : <LeaseBadge tenant={t} />}</td>
                    <td className="px-5 py-3 text-right">
                      <button onClick={() => openView(t)}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600 ml-auto">
                        <Eye size={13} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {filteredTenants.map(t => (
              <div key={t.id} className="bg-white border border-gray-200 rounded-xl px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-green-50 flex items-center justify-center text-xs font-medium text-green-700 flex-shrink-0 mt-0.5">
                      {initials(t.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium text-gray-900 text-sm truncate">{t.name}</div>
                      <div className="text-xs text-gray-500 mt-0.5">{t.phone}</div>
                      <div className="text-xs text-gray-400 mt-0.5 truncate">{t.properties?.address || '—'}</div>
                      <div className="mt-1.5 flex items-center gap-2">
                        {t.is_archived ? <ArchiveBadge /> : <LeaseBadge tenant={t} />}
                        {!t.is_archived && t.lease_end && <span className="text-xs text-gray-400">until {formatDate(t.lease_end)}</span>}
                      </div>
                    </div>
                  </div>
                  <button onClick={() => openView(t)}
                    className="flex items-center gap-1 px-3 py-2 text-xs border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600 flex-shrink-0">
                    <Eye size={13} /> View
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white flex flex-col w-full absolute inset-0 md:relative md:inset-auto md:max-w-lg md:max-h-[90vh] md:rounded-xl md:border md:border-gray-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
              <h2 className="font-semibold text-gray-900">Add tenant</h2>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
            </div>
            <div className="overflow-y-auto flex-1">
              {formFields}
              {uploadFieldsAdd}
            </div>
            <div className="flex gap-2 px-5 py-4 border-t border-gray-100 flex-shrink-0">
              <button onClick={() => setShowAddModal(false)} className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleAddTenant} disabled={saving}
                className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
                {saving ? 'Saving...' : 'Add tenant'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Modal */}
      {showViewModal && selected && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white flex flex-col w-full absolute inset-0 md:relative md:inset-auto md:max-w-lg md:max-h-[90vh] md:rounded-xl md:border md:border-gray-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
              <h2 className="font-semibold text-gray-900">Tenant details</h2>
              <button onClick={() => setShowViewModal(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
            </div>
            <div className="overflow-y-auto flex-1">
              <div className="p-5 space-y-4">
                <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
                  <div className="w-12 h-12 rounded-full bg-green-50 flex items-center justify-center text-lg font-medium text-green-700 flex-shrink-0">
                    {initials(selected.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-gray-900 truncate">{selected.name}</div>
                    <div className="text-xs text-gray-400 truncate">{selected.properties?.address || 'No property assigned'}</div>
                    <div className="mt-1">{selected.is_archived ? <ArchiveBadge /> : <LeaseBadge tenant={selected} />}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <InfoRow label="Full name" value={selected.name} />
                  <InfoRow label="Phone" value={selected.phone} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <InfoRow label="Email" value={selected.email} />
                  <InfoRow label="Property" value={selected.properties?.address} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <InfoRow label="Valid ID type" value={selected.id_type} />
                  <InfoRow label="Move-in date" value={formatDate(selected.move_in)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <InfoRow label="Lease start" value={formatDate(selected.lease_start)} />
                  <InfoRow label="Lease end" value={formatDate(selected.lease_end)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <InfoRow label="Monthly rent" value={selected.rent ? `₱${Number(selected.rent).toLocaleString()}/mo` : null} />
                  <InfoRow label="Due day" value={selected.due_day ? `Day ${selected.due_day} of month` : null} />
                </div>
                {selected.deposit_amount ? (
                  <div className="border-t border-gray-100 pt-4 space-y-3">
                    <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Security deposit</p>
                    <div className="grid grid-cols-2 gap-3">
                      <InfoRow label="Amount" value={`₱${Number(selected.deposit_amount).toLocaleString()}`} />
                      <InfoRow label="Date collected" value={formatDate(selected.deposit_date)} />
                    </div>
                    {selected.deposit_returned ? (
                      <div className="bg-green-50 border border-green-100 rounded-lg px-4 py-3 text-sm">
                        <div className="font-medium text-green-800">Returned on {formatDate(selected.deposit_return_date)}</div>
                        {selected.deposit_deduction_amount > 0 && (
                          <div className="text-green-700 text-xs mt-1">
                            Deduction: ₱{Number(selected.deposit_deduction_amount).toLocaleString()}
                            {selected.deposit_deduction_note && ` — ${selected.deposit_deduction_note}`}
                          </div>
                        )}
                      </div>
                    ) : (
                      <button
                        onClick={() => { setReturnForm({ deposit_return_date: '', deposit_deduction_amount: '', deposit_deduction_note: '' }); setShowReturnModal(true) }}
                        className="flex items-center gap-1.5 px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-700"
                      >
                        Return deposit
                      </button>
                    )}
                  </div>
                ) : null}

                <div className="border-t border-gray-100 pt-4 flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500">Lease</span>
                  <div className="flex items-center gap-2">
                    {selected.is_archived ? (
                      <button onClick={handleReactivate}
                        className="flex items-center gap-1 text-xs text-gray-700 border border-gray-200 rounded-lg px-3 py-2 hover:bg-gray-50">
                        <RotateCcw size={12} /> Reactivate
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => { setMoveOutForm({ move_out_date: '', move_out_note: '' }); setShowMoveOutModal(true) }}
                          className="flex items-center gap-1 text-xs text-gray-700 border border-gray-200 rounded-lg px-3 py-2 hover:bg-gray-50">
                          <Archive size={12} /> End tenancy
                        </button>
                        <button onClick={openRenew}
                          className="flex items-center gap-1 text-xs text-gray-700 border border-gray-200 rounded-lg px-3 py-2 hover:bg-gray-50">
                          <RefreshCw size={12} /> Renew lease
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {selected.is_archived && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <InfoRow label="Move-out date" value={formatDate(selected.move_out_date)} />
                    </div>
                    {selected.move_out_note && <InfoRow label="Move-out note" value={selected.move_out_note} />}
                  </div>
                )}

                {selectedRenewals.length > 0 && (
                  <div className="space-y-2">
                    {selectedRenewals.map(r => (
                      <div key={r.id} className="bg-gray-50 rounded-lg px-3 py-2 text-xs text-gray-600">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-medium text-gray-800">
                            {formatDate(r.new_start)} → {formatDate(r.new_end)}
                          </div>
                          {r.id === latestRenewal(selectedRenewals)?.id && (
                            <button onClick={() => handleUndoRenewal(r)} disabled={saving}
                              className="text-xs text-red-600 hover:underline whitespace-nowrap disabled:opacity-50">
                              Undo renewal
                            </button>
                          )}
                        </div>
                        {r.new_rent && <div>New rent: ₱{Number(r.new_rent).toLocaleString()}</div>}
                        {r.note && <div className="text-gray-400 mt-0.5">{r.note}</div>}
                        <div className="text-gray-400 mt-0.5">{formatTimestampDate(r.created_at)}</div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-gray-500">ID proof(s)</label>
                  {idProofs.length === 0 ? (
                    <div className="border border-dashed border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-400">No ID proofs uploaded</div>
                  ) : (
                    <div className="space-y-2">
                      {idProofs.map(p => (
                        <a key={p.id} href={p.file_url} target="_blank" rel="noreferrer"
                          className="flex items-center gap-2 border border-gray-200 rounded-lg px-3 py-2 text-sm text-green-600 hover:bg-gray-50">
                          <FileText size={14} /> {p.file_name || 'View ID proof'}
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-gray-500">Documents</label>
                  {documents.length === 0 ? (
                    <div className="border border-dashed border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-400">No documents uploaded</div>
                  ) : (
                    <div className="space-y-2">
                      {documents.map(doc => (
                        <a key={doc.id} href={doc.file_url} target="_blank" rel="noreferrer"
                          className="flex items-center gap-2 border border-gray-200 rounded-lg px-3 py-2 text-sm text-green-600 hover:bg-gray-50">
                          <FileText size={14} />
                          <div>
                            <div>{doc.name}</div>
                            <div className="text-xs text-gray-400">{doc.type} · {doc.created_at?.slice(0, 10)}</div>
                          </div>
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border-t border-gray-100 pt-4 space-y-3">
                  <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Activity log</p>
                  <div className="flex gap-2">
                    <input
                      className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                      placeholder="Add a note..."
                      value={newNoteContent}
                      onChange={e => setNewNoteContent(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAddNote() } }}
                    />
                    <button onClick={handleAddNote} disabled={!newNoteContent.trim() || saving}
                      className="px-3 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 whitespace-nowrap">
                      Add
                    </button>
                  </div>
                  {tenantNotes.length === 0 ? (
                    <p className="text-sm text-gray-400">No notes yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {tenantNotes.map(note => (
                        <div key={note.id} className="flex items-start gap-2 bg-gray-50 rounded-lg px-3 py-2.5">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-gray-800">{note.content}</p>
                            <p className="text-xs text-gray-400 mt-0.5">{note.created_at?.slice(0, 10)}</p>
                          </div>
                          <button onClick={() => handleDeleteNote(note.id)}
                            className="text-gray-300 hover:text-red-400 mt-0.5 flex-shrink-0">
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between px-5 py-4 border-t border-gray-100 flex-shrink-0">
              <button onClick={handleDeleteTenant}
                className="flex items-center gap-1.5 px-4 py-3 sm:py-2 text-sm border border-red-100 text-red-500 rounded-lg hover:bg-red-50">
                <Trash2 size={14} /> Delete
              </button>
              <div className="flex gap-2">
                <button onClick={() => setShowViewModal(false)}
                  className="px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Close</button>
                <button onClick={openEdit}
                  className="flex items-center gap-1.5 px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700">
                  <Pencil size={14} /> Edit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && selected && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white flex flex-col w-full absolute inset-0 md:relative md:inset-auto md:max-w-lg md:max-h-[90vh] md:rounded-xl md:border md:border-gray-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
              <h2 className="font-semibold text-gray-900">Edit tenant</h2>
              <button onClick={() => setShowEditModal(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
            </div>
            <div className="overflow-y-auto flex-1">
              {formFields}
              <div className="px-5 pb-5 space-y-4 border-t border-gray-100 pt-4">
                <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Attachments</p>

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-gray-500">ID proof(s)</label>
                  {idProofs.length > 0 && (
                    <div className="space-y-2">
                      {idProofs.map(p => (
                        <div key={p.id} className="flex items-center justify-between border border-gray-200 rounded-lg px-3 py-2">
                          <a href={p.file_url} target="_blank" rel="noreferrer"
                            className="flex items-center gap-2 text-sm text-green-600 hover:underline">
                            <FileText size={14} /> {p.file_name || 'ID proof'}
                          </a>
                          <button onClick={() => handleDeleteIdProof(p.id, p.file_url)} className="text-gray-300 hover:text-red-400 ml-3">
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <input type="file" accept="image/*,application/pdf" multiple
                      className="flex-1 text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-gray-200 file:text-xs file:bg-gray-50 file:text-gray-700 hover:file:bg-gray-100"
                      onChange={e => setEditIdFiles(Array.from(e.target.files))} />
                    {editIdFiles.length > 0 && (
                      <button onClick={handleUploadIdProof} disabled={uploading}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 whitespace-nowrap">
                        <Upload size={12} /> {uploading ? 'Uploading...' : `Upload ${editIdFiles.length > 1 ? `(${editIdFiles.length})` : ''}`}
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-gray-500">Documents</label>
                  {documents.length > 0 && (
                    <div className="space-y-2">
                      {documents.map(doc => (
                        <div key={doc.id} className="flex items-center justify-between border border-gray-200 rounded-lg px-3 py-2">
                          <a href={doc.file_url} target="_blank" rel="noreferrer"
                            className="flex items-center gap-2 text-sm text-green-600 hover:underline">
                            <FileText size={14} />
                            <div>
                              <div>{doc.name}</div>
                              <div className="text-xs text-gray-400">{doc.type} · {doc.created_at?.slice(0, 10)}</div>
                            </div>
                          </a>
                          <button onClick={() => handleDeleteDoc(doc.id, doc.file_url)} className="text-gray-300 hover:text-red-400 ml-3">
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <select className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                    value={docType} onChange={e => setDocType(e.target.value)}>
                    {DOC_TYPES.map(t => <option key={t}>{t}</option>)}
                  </select>
                  <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                    placeholder="Document name"
                    value={docName} onChange={e => setDocName(e.target.value)} />
                  <div className="flex items-center gap-2">
                    <input type="file" accept="image/*,application/pdf" multiple
                      className="flex-1 text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-gray-200 file:text-xs file:bg-gray-50 file:text-gray-700 hover:file:bg-gray-100"
                      onChange={e => setEditDocFiles(Array.from(e.target.files))} />
                    {editDocFiles.length > 0 && (
                      <button onClick={async () => {
                        for (const file of editDocFiles) {
                          await doUploadDoc(selected.id, file, docName || file.name, docType, false)
                        }
                        setEditDocFiles([])
                      }} disabled={uploading}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 whitespace-nowrap">
                        <Upload size={12} /> {uploading ? 'Uploading...' : editDocFiles.length > 1 ? `Upload (${editDocFiles.length})` : 'Upload'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div className="flex gap-2 px-5 py-4 border-t border-gray-100 flex-shrink-0">
              <button onClick={() => setShowEditModal(false)} className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleSaveTenant} disabled={saving}
                className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
                {saving ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showReturnModal && selected && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60]">
          <div className="bg-white rounded-xl border border-gray-200 w-full max-w-sm mx-4 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-gray-900">Return deposit</h3>
              <button onClick={() => setShowReturnModal(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Return date</label>
              <input type="date" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                value={returnForm.deposit_return_date} onChange={e => setReturnForm(f => ({ ...f, deposit_return_date: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Deduction amount (₱, optional)</label>
              <input type="number" placeholder="0" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                value={returnForm.deposit_deduction_amount} onChange={e => setReturnForm(f => ({ ...f, deposit_deduction_amount: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Deduction note (optional)</label>
              <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="e.g. Damaged wall repair"
                value={returnForm.deposit_deduction_note} onChange={e => setReturnForm(f => ({ ...f, deposit_deduction_note: e.target.value }))} />
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => setShowReturnModal(false)} className="flex-1 px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleReturnDeposit} disabled={saving}
                className="flex-1 px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
                {saving ? 'Saving...' : 'Mark as returned'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showMoveOutModal && selected && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60]">
          <div className="bg-white rounded-xl border border-gray-200 w-full max-w-sm mx-4 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-gray-900">End tenancy</h3>
              <button onClick={() => setShowMoveOutModal(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Move-out date</label>
              <input type="date" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                value={moveOutForm.move_out_date} onChange={e => setMoveOutForm(f => ({ ...f, move_out_date: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Note (optional)</label>
              <textarea className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 resize-none" rows={3}
                placeholder="e.g. Left early due to job relocation"
                value={moveOutForm.move_out_note} onChange={e => setMoveOutForm(f => ({ ...f, move_out_note: e.target.value }))} />
            </div>
            {selected.deposit_amount && !selected.deposit_returned && (
              <div className="bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 text-xs text-amber-700">
                Reminder: security deposit of ₱{Number(selected.deposit_amount).toLocaleString()} has not been returned yet.
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <button onClick={() => setShowMoveOutModal(false)} className="flex-1 px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleArchive} disabled={saving || !moveOutForm.move_out_date}
                className="flex-1 px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
                {saving ? 'Saving...' : 'Archive tenant'}
              </button>
            </div>
          </div>
        </div>
      )}

      <RenewLeaseModal
        show={showRenewModal} onClose={() => setShowRenewModal(false)}
        selected={selected}
        renewForm={renewForm} setRenewForm={setRenewForm}
        saving={saving}
        onSave={handleSaveRenewal}
      />
    </div>
  )
}
