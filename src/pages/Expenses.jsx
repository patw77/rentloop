import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useExpenses, EXPENSE_CATEGORIES } from '../hooks/useExpenses'
import { Receipt, Plus, Pencil, Trash2, FileText } from 'lucide-react'

const emptyForm = { property_id: '', date: '', category: 'Repairs', amount: '', note: '' }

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

function ExpenseForm({ form, setForm, properties, receiptFile, setReceiptFile }) {
  return (
    <div className="overflow-y-auto flex-1 p-5 space-y-4">
      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1">Property</label>
        <select
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
          value={form.property_id}
          onChange={e => setForm({ ...form, property_id: e.target.value })}
        >
          <option value="">— Select property —</option>
          {properties.map(p => <option key={p.id} value={p.id}>{p.address}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Date</label>
          <input
            type="date"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
            value={form.date}
            onChange={e => setForm({ ...form, date: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Category</label>
          <select
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
            value={form.category}
            onChange={e => setForm({ ...form, category: e.target.value })}
          >
            {EXPENSE_CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1">Amount (₱)</label>
        <input
          type="number"
          placeholder="0"
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
          value={form.amount}
          onChange={e => setForm({ ...form, amount: e.target.value })}
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1">Note (optional)</label>
        <input
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
          placeholder="e.g. Fixed leaking faucet"
          value={form.note}
          onChange={e => setForm({ ...form, note: e.target.value })}
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1">Receipt (optional)</label>
        <input
          type="file"
          accept="image/*,application/pdf"
          className="w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-gray-200 file:text-xs file:bg-gray-50 file:text-gray-700 hover:file:bg-gray-100"
          onChange={e => setReceiptFile(e.target.files[0])}
        />
        {receiptFile && <p className="text-xs text-green-600 mt-1">✓ {receiptFile.name}</p>}
      </div>
    </div>
  )
}

export default function Expenses() {
  const { expenses, properties, loading, saving, uploading, addExpense, editExpense, deleteExpense } = useExpenses()
  const [viewYear, setViewYear] = useState(new Date().getFullYear())
  const [showAddModal, setShowAddModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [receiptFile, setReceiptFile] = useState(null)

  const yearExpenses = expenses.filter(e => e.date?.startsWith(String(viewYear)))
  const totalThisYear = yearExpenses.reduce((s, e) => s + Number(e.amount || 0), 0)

  function openAdd() {
    setForm({ ...emptyForm, property_id: properties[0]?.id || '' })
    setReceiptFile(null)
    setShowAddModal(true)
  }

  function openEdit(expense) {
    setSelected(expense)
    setForm({
      property_id: expense.property_id,
      date: expense.date,
      category: expense.category,
      amount: expense.amount,
      note: expense.note || '',
    })
    setReceiptFile(null)
    setShowEditModal(true)
  }

  async function handleAdd() {
    const ok = await addExpense(form, receiptFile)
    if (ok) { setShowAddModal(false); setReceiptFile(null) }
  }

  async function handleEdit() {
    const ok = await editExpense(selected.id, form, receiptFile)
    if (ok) { setShowEditModal(false); setReceiptFile(null) }
  }

  async function handleDelete(expense) {
    if (!confirm(`Delete this ₱${Number(expense.amount).toLocaleString()} expense?`)) return
    await deleteExpense(expense.id, expense.receipt_url)
  }

  if (loading) return <p className="p-4 md:p-6 text-sm text-gray-400">Loading...</p>

  return (
    <div className="p-4 md:p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="text-lg font-semibold text-gray-900">Expenses</h1>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700"
        >
          <Plus size={16} /> Add expense
        </button>
      </div>

      {/* Mobile: segmented control + year selector on same row */}
      <div className="sm:hidden flex items-center justify-between mb-4">
        <SegmentedControl active="expenses" />
        <div className="flex items-center gap-1.5">
          <button onClick={() => setViewYear(y => y - 1)} className="px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">‹</button>
          <span className="text-sm font-medium w-10 text-center">{viewYear}</span>
          <button onClick={() => setViewYear(y => y + 1)} className="px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">›</button>
        </div>
      </div>

      {/* Desktop: segmented control only */}
      <div className="hidden sm:block mb-4">
        <SegmentedControl active="expenses" />
      </div>

      {/* Mobile stat card — Dashboard-style bordered card, no year selector */}
      <div className="sm:hidden bg-white border border-gray-200 rounded-xl p-4 mb-4">
        <div className="flex items-center gap-1.5 text-gray-400 mb-1">
          <Receipt size={14} />
          <span className="text-xs">Total expenses {viewYear}</span>
        </div>
        <div className="text-2xl font-semibold text-red-500">₱{totalThisYear.toLocaleString()}</div>
        <div className="text-xs text-gray-400 mt-0.5">{yearExpenses.length} transaction{yearExpenses.length !== 1 ? 's' : ''}</div>
      </div>

      {/* Desktop stat card — current layout with embedded year selector */}
      <div className="hidden sm:flex bg-white border border-gray-200 rounded-xl px-5 py-4 mb-4 items-center justify-between gap-3">
        <div>
          <div className="text-xs text-gray-400 mb-0.5">Total expenses {viewYear}</div>
          <div className="text-2xl font-semibold text-red-500">₱{totalThisYear.toLocaleString()}</div>
          <div className="text-xs text-gray-400 mt-0.5">{yearExpenses.length} transaction{yearExpenses.length !== 1 ? 's' : ''}</div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setViewYear(y => y - 1)} className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">‹</button>
          <span className="text-sm font-medium w-12 text-center">{viewYear}</span>
          <button onClick={() => setViewYear(y => y + 1)} className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">›</button>
        </div>
      </div>

      {expenses.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Receipt size={36} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No expenses yet. Add your first one.</p>
        </div>
      ) : yearExpenses.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Receipt size={36} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No expenses in {viewYear}.</p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block bg-white border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
                <tr>
                  <th className="text-left px-5 py-3">Date</th>
                  <th className="text-left px-5 py-3">Property</th>
                  <th className="text-left px-5 py-3">Category</th>
                  <th className="text-left px-5 py-3">Amount</th>
                  <th className="text-left px-5 py-3">Note</th>
                  <th className="text-left px-5 py-3">Receipt</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {yearExpenses.map(e => (
                  <tr key={e.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="px-5 py-3 text-gray-900 whitespace-nowrap">{e.date}</td>
                    <td className="px-5 py-3 text-gray-500">{e.properties?.address || '—'}</td>
                    <td className="px-5 py-3">
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">{e.category}</span>
                    </td>
                    <td className="px-5 py-3 font-medium text-gray-900">₱{Number(e.amount).toLocaleString()}</td>
                    <td className="px-5 py-3 text-gray-500 max-w-xs truncate">{e.note || '—'}</td>
                    <td className="px-5 py-3">
                      {e.receipt_url
                        ? <a href={e.receipt_url} target="_blank" rel="noreferrer"
                            className="flex items-center gap-1 text-xs text-green-600 hover:underline">
                            <FileText size={12} /> View
                          </a>
                        : <span className="text-xs text-gray-400">—</span>
                      }
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button onClick={() => openEdit(e)}
                          className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600">
                          <Pencil size={12} /> Edit
                        </button>
                        <button onClick={() => handleDelete(e)}
                          className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-red-100 rounded-lg hover:bg-red-50 text-red-400">
                          <Trash2 size={12} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {yearExpenses.map(e => (
              <div key={e.id} className="bg-white border border-gray-200 rounded-xl px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-medium text-gray-900 text-sm">₱{Number(e.amount).toLocaleString()}</span>
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">{e.category}</span>
                    </div>
                    <div className="text-xs text-gray-500">{e.date} · {e.properties?.address || '—'}</div>
                    {e.note && <div className="text-xs text-gray-400 mt-0.5 truncate">{e.note}</div>}
                    {e.receipt_url && (
                      <a href={e.receipt_url} target="_blank" rel="noreferrer"
                        className="flex items-center gap-1 text-xs text-green-600 hover:underline mt-1">
                        <FileText size={11} /> Receipt
                      </a>
                    )}
                  </div>
                  <div className="flex gap-1.5 flex-shrink-0">
                    <button onClick={() => openEdit(e)}
                      className="flex items-center gap-1 px-2.5 py-2 text-xs border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600">
                      <Pencil size={12} /> Edit
                    </button>
                    <button onClick={() => handleDelete(e)}
                      className="flex items-center gap-1 px-2.5 py-2 text-xs border border-red-100 rounded-lg hover:bg-red-50 text-red-400">
                      <Trash2 size={12} /> Del
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white flex flex-col w-full absolute inset-0 md:relative md:inset-auto md:max-w-md md:max-h-[90vh] md:rounded-xl md:border md:border-gray-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
              <h2 className="font-semibold text-gray-900">Add expense</h2>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
            </div>
            <ExpenseForm form={form} setForm={setForm} properties={properties} receiptFile={receiptFile} setReceiptFile={setReceiptFile} />
            <div className="flex gap-2 px-5 py-4 border-t border-gray-100 flex-shrink-0">
              <button onClick={() => setShowAddModal(false)} className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleAdd} disabled={saving || uploading}
                className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
                {saving || uploading ? 'Saving...' : 'Add expense'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && selected && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white flex flex-col w-full absolute inset-0 md:relative md:inset-auto md:max-w-md md:max-h-[90vh] md:rounded-xl md:border md:border-gray-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
              <h2 className="font-semibold text-gray-900">Edit expense</h2>
              <button onClick={() => setShowEditModal(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
            </div>
            <ExpenseForm form={form} setForm={setForm} properties={properties} receiptFile={receiptFile} setReceiptFile={setReceiptFile} />
            <div className="flex gap-2 px-5 py-4 border-t border-gray-100 flex-shrink-0">
              <button onClick={() => setShowEditModal(false)} className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleEdit} disabled={saving || uploading}
                className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
                {saving || uploading ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
