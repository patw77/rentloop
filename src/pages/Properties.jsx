import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProperties } from '../hooks/useProperties'
import { supabase } from '../lib/supabase'
import { useToast } from '../components/Toast'
import { useLockBodyScroll } from '../hooks/useLockBodyScroll'
import { Building2, Plus, Trash2, Pencil, Eye, UserPlus, ArrowRight } from 'lucide-react'

const inputCls = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500'

function FormFields({ form, setForm }) {
  return (
    <div className="overflow-y-auto flex-1 p-5 space-y-4">
      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1">Address / Unit name</label>
        <input
          className={inputCls}
          placeholder="e.g. 123 Mabini St, Pasig"
          value={form.address}
          onChange={e => setForm({ ...form, address: e.target.value })}
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1">Type</label>
        <select
          className={inputCls}
          value={form.type}
          onChange={e => setForm({ ...form, type: e.target.value })}
        >
          <option>House</option>
          <option>Apartment</option>
          <option>Condo unit</option>
          <option>Room</option>
          <option>Studio</option>
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1">Notes (optional)</label>
        <textarea
          className={`${inputCls} resize-none`}
          rows={3}
          placeholder="Any notes about this property..."
          value={form.notes}
          onChange={e => setForm({ ...form, notes: e.target.value })}
        />
      </div>

      {/* Late fee */}
      <div className="border-t border-gray-100 pt-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-xs font-medium text-gray-700">Late fee</div>
            <div className="text-xs text-gray-400 mt-0.5">Shown on overdue months in payment history.</div>
          </div>
          <button
            type="button"
            onClick={() => setForm(f => ({ ...f, late_fee_enabled: !f.late_fee_enabled }))}
            className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${form.late_fee_enabled ? 'bg-green-500' : 'bg-gray-200'}`}
          >
            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${form.late_fee_enabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
          </button>
        </div>
        {form.late_fee_enabled && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Type</label>
                <select
                  className={inputCls}
                  value={form.late_fee_type}
                  onChange={e => setForm({ ...form, late_fee_type: e.target.value })}
                >
                  <option value="fixed">Fixed amount (₱)</option>
                  <option value="percentage">Percentage (%)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">
                  {form.late_fee_type === 'percentage' ? 'Rate (%)' : 'Amount (₱)'}
                </label>
                <input
                  type="number" min="0" placeholder="0"
                  max={form.late_fee_type === 'percentage' ? 100 : 100000000}
                  className={inputCls}
                  value={form.late_fee_amount}
                  onChange={e => setForm({ ...form, late_fee_amount: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Grace period (days after due date)</label>
              <input
                type="number" min="0" max="365" placeholder="0"
                className={inputCls}
                value={form.late_fee_grace_days}
                onChange={e => setForm({ ...form, late_fee_grace_days: e.target.value })}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function Properties() {
  const { properties, loading, saving, addProperty, saveProperty, deleteProperty } = useProperties()
  const navigate = useNavigate()
  const toast = useToast()

  const [showModal, setShowModal] = useState(false)
  const [showViewModal, setShowViewModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  useLockBodyScroll(showModal || showViewModal || showEditModal)
  const [selectedProperty, setSelectedProperty] = useState(null)
  const [propertyTenants, setPropertyTenants] = useState([])
  const blankForm = { address: '', type: 'House', notes: '', late_fee_enabled: false, late_fee_type: 'fixed', late_fee_amount: '', late_fee_grace_days: '' }
  const [form, setForm] = useState(blankForm)

  function openAdd() {
    setForm(blankForm)
    setShowModal(true)
  }

  async function openView(p) {
    setSelectedProperty(p)
    setPropertyTenants([])
    setShowViewModal(true)
    const { data } = await supabase.from('tenants').select('id, name, rent, due_day, unit_label, is_archived').eq('property_id', p.id).order('created_at', { ascending: true })
    setPropertyTenants(data || [])
  }

  function openEdit() {
    setForm({
      address: selectedProperty.address,
      type: selectedProperty.type,
      notes: selectedProperty.notes || '',
      late_fee_enabled: selectedProperty.late_fee_enabled || false,
      late_fee_type: selectedProperty.late_fee_type || 'fixed',
      late_fee_amount: selectedProperty.late_fee_amount ?? '',
      late_fee_grace_days: selectedProperty.late_fee_grace_days ?? '',
    })
    setShowViewModal(false)
    setShowEditModal(true)
  }

  function validateLateFee(f) {
    if (!f.late_fee_enabled) return true
    const amt = Number(f.late_fee_amount)
    if (f.late_fee_amount !== '') {
      if (amt < 0) { toast('Late fee value cannot be negative.', 'error'); return false }
      if (f.late_fee_type === 'percentage' && amt > 100) { toast('Late fee rate cannot exceed 100%.', 'error'); return false }
      if (f.late_fee_type === 'fixed' && amt > 100_000_000) { toast('Late fee amount cannot exceed ₱100,000,000.', 'error'); return false }
    }
    return true
  }

  async function handleAdd() {
    if (!validateLateFee(form)) return
    const ok = await addProperty(form)
    if (ok) setShowModal(false)
  }

  async function handleSave() {
    if (!validateLateFee(form)) return
    const ok = await saveProperty({ selectedProperty, form })
    if (ok) setShowEditModal(false)
  }

  async function handleDelete() {
    if (!confirm('Delete this property? This cannot be undone.')) return
    const ok = await deleteProperty(selectedProperty)
    if (ok) setShowViewModal(false)
  }

  return (
    <div className="p-4 md:p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="text-lg font-semibold text-gray-900">Properties</h1>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700"
        >
          <Plus size={16} /> Add property
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-gray-400">Loading...</p>
      ) : properties.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Building2 size={36} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No properties yet. Add your first one.</p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block bg-white border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
                <tr>
                  <th className="text-left px-5 py-3">Address</th>
                  <th className="text-left px-5 py-3">Type</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {properties.map(p => (
                  <tr key={p.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="px-5 py-3 font-medium text-gray-900 max-w-[220px]"><div className="truncate">{p.address}</div></td>
                    <td className="px-5 py-3 text-gray-500">{p.type}</td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => openView(p)}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600 ml-auto"
                      >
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
            {properties.map(p => (
              <div key={p.id} className="bg-white border border-gray-200 rounded-xl px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-gray-900 text-sm truncate">{p.address}</div>
                    <div className="text-xs text-gray-500 mt-0.5">{p.type}</div>
                  </div>
                  <button
                    onClick={() => openView(p)}
                    className="flex items-center gap-1 px-3 py-2 text-xs border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600 flex-shrink-0"
                  >
                    <Eye size={13} /> View
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white flex flex-col w-full absolute inset-0 md:relative md:inset-auto md:max-w-md md:rounded-xl md:border md:border-gray-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
              <h2 className="font-semibold text-gray-900">Add property</h2>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
            </div>
            <FormFields form={form} setForm={setForm} />
            <div className="flex gap-2 px-5 py-4 border-t border-gray-100 flex-shrink-0">
              <button onClick={() => setShowModal(false)} className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleAdd} disabled={saving}
                className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
                {saving ? 'Saving...' : 'Add property'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showViewModal && selectedProperty && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white flex flex-col w-full absolute inset-0 md:relative md:inset-auto md:max-w-md md:max-h-[90vh] md:rounded-xl md:border md:border-gray-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
              <h2 className="font-semibold text-gray-900">Property details</h2>
              <button onClick={() => setShowViewModal(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
            </div>
            <div className="overflow-y-auto flex-1 p-5 space-y-3">
              {[
                { label: 'Address', value: selectedProperty.address },
                { label: 'Type', value: selectedProperty.type },
                { label: 'Notes', value: selectedProperty.notes || '—' },
                {
                  label: 'Late fee',
                  value: selectedProperty.late_fee_enabled
                    ? `${selectedProperty.late_fee_type === 'percentage' ? selectedProperty.late_fee_amount + '%' : '₱' + Number(selectedProperty.late_fee_amount || 0).toLocaleString()} after ${selectedProperty.late_fee_grace_days || 0} grace day${Number(selectedProperty.late_fee_grace_days) === 1 ? '' : 's'}`
                    : 'Disabled',
                },
              ].map(({ label, value }) => (
                <div key={label} className="bg-gray-50 rounded-lg px-4 py-3">
                  <div className="text-xs text-gray-400 mb-0.5">{label}</div>
                  <div className="text-sm font-medium text-gray-800 truncate">{value}</div>
                </div>
              ))}
              <div className="border-t border-gray-100 pt-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-medium text-gray-400 uppercase tracking-wide">Tenants</div>
                  <button
                    onClick={() => { setShowViewModal(false); navigate('/tenants', { state: { openAdd: true, propertyId: selectedProperty.id } }) }}
                    className="flex items-center gap-1 text-xs text-green-600 hover:underline"
                  >
                    <UserPlus size={12} /> Add tenant
                  </button>
                </div>
                {propertyTenants.length === 0 ? (
                  <div className="bg-gray-50 rounded-lg px-4 py-3 text-sm text-gray-400">None</div>
                ) : (
                  propertyTenants.map(t => (
                    <div key={t.id} className={`bg-gray-50 rounded-lg px-4 py-3 mb-2 ${t.is_archived ? 'opacity-60' : ''}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs text-gray-400 mb-0.5">{t.unit_label || (t.is_archived ? 'Archived tenant' : 'Tenant')}</div>
                          <div className="text-sm font-medium text-gray-800 truncate">{t.name}</div>
                          {(t.rent || t.due_day) && (
                            <div className="text-xs text-gray-500 mt-1">
                              {t.rent ? `₱${Number(t.rent).toLocaleString()}/mo` : ''}
                              {t.rent && t.due_day ? ' · ' : ''}
                              {t.due_day ? `Due day ${t.due_day}` : ''}
                            </div>
                          )}
                        </div>
                        <button
                          onClick={() => { setShowViewModal(false); navigate('/payments', { state: { tenantId: t.id } }) }}
                          className="flex items-center gap-1 text-xs text-green-600 hover:underline flex-shrink-0 mt-0.5"
                        >
                          Payments <ArrowRight size={11} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="flex items-center justify-between px-5 py-4 border-t border-gray-100 flex-shrink-0">
              <button
                onClick={handleDelete}
                className="flex items-center gap-1.5 px-4 py-3 sm:py-2 text-sm border border-red-100 text-red-500 rounded-lg hover:bg-red-50"
              >
                <Trash2 size={14} /> Delete
              </button>
              <div className="flex gap-2">
                <button onClick={() => setShowViewModal(false)}
                  className="px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">
                  Close
                </button>
                <button onClick={openEdit}
                  className="flex items-center gap-1.5 px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700">
                  <Pencil size={14} /> Edit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showEditModal && selectedProperty && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white flex flex-col w-full absolute inset-0 md:relative md:inset-auto md:max-w-md md:rounded-xl md:border md:border-gray-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
              <h2 className="font-semibold text-gray-900">Edit property</h2>
              <button onClick={() => setShowEditModal(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
            </div>
            <FormFields form={form} setForm={setForm} />
            <div className="flex gap-2 px-5 py-4 border-t border-gray-100 flex-shrink-0">
              <button onClick={() => setShowEditModal(false)} className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleSave} disabled={saving}
                className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
                {saving ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
