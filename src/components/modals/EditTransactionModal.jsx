import { useState } from 'react'
import { useToast } from '../Toast'
import { Receipt, X, Upload } from 'lucide-react'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll'

export default function EditTransactionModal({
  show, editingTxn, onClose,
  form, f,
  proofs, uploading,
  saving,
  onAddProof, onDeleteProof,
  onSave,
}) {
  const toast = useToast()
  const [newProofFile, setNewProofFile] = useState(null)
  useLockBodyScroll(show)

  function handleSave() {
    const amt = Number(form.total_amount)
    if (!form.total_amount || amt < 0 || amt > 100_000_000) {
      toast('Amount must be between ₱0 and ₱100,000,000.', 'error')
      return
    }
    onSave()
  }

  async function handleAddProof() {
    if (!newProofFile) return
    const ok = await onAddProof(newProofFile)
    if (ok) setNewProofFile(null)
  }

  async function handleDeleteProof(proofId, fileUrl) {
    if (!confirm('Remove this proof?')) return
    await onDeleteProof(proofId, fileUrl)
  }

  if (!show || !editingTxn) return null

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white flex flex-col w-full absolute inset-0 md:relative md:inset-auto md:max-w-md md:max-h-[90vh] md:rounded-xl md:border md:border-gray-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
          <h2 className="font-semibold text-gray-900">Edit transaction</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
        </div>
        <div className="overflow-y-auto flex-1 p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Date received</label>
              <input type="date"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                value={form.date_received} onChange={e => f('date_received', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Total amount (₱)</label>
              <input type="number" min="0" max="100000000"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                value={form.total_amount} onChange={e => f('total_amount', e.target.value)} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Reference number</label>
            <input
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
              placeholder="GCash / bank ref #"
              value={form.ref_no} onChange={e => f('ref_no', e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Note</label>
            <textarea rows={2}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 resize-none"
              value={form.note} onChange={e => f('note', e.target.value)} />
          </div>
          <div className="space-y-2">
            <label className="block text-xs font-medium text-gray-500">Payment proof(s)</label>
            {(proofs || []).map(p => (
              <div key={p.id} className="flex items-center justify-between border border-gray-200 rounded-lg px-3 py-2">
                <a href={p.file_url} target="_blank" rel="noreferrer"
                  className="flex items-center gap-1.5 text-sm text-green-600 hover:underline">
                  <Receipt size={14} /> {p.created_at?.slice(0, 10)}
                </a>
                <button onClick={() => handleDeleteProof(p.id, p.file_url)} className="text-gray-300 hover:text-red-400 ml-3">
                  <X size={14} />
                </button>
              </div>
            ))}
            <div className="flex items-center gap-2">
              <input type="file" accept="image/*,application/pdf"
                className="flex-1 text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-gray-200 file:text-xs file:bg-gray-50 file:text-gray-700 hover:file:bg-gray-100"
                onChange={e => setNewProofFile(e.target.files[0])} />
              {newProofFile && (
                <button onClick={handleAddProof} disabled={uploading}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 whitespace-nowrap">
                  <Upload size={12} /> {uploading ? 'Uploading...' : 'Upload'}
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="flex gap-2 px-5 py-4 border-t border-gray-100 flex-shrink-0">
          <button onClick={onClose} className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
          <button onClick={handleSave} disabled={saving}
            className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </div>
    </div>
  )
}
