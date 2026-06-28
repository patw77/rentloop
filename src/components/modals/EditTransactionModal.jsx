import { Receipt } from 'lucide-react'

export default function EditTransactionModal({
  show, editingTxn, onClose,
  form, f, proofFile, setProofFile,
  saving, uploading,
  onSave,
}) {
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
              <input type="number"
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
            <label className="block text-xs font-medium text-gray-500 mb-1">
              {editingTxn.proof_url ? 'Replace screenshot (optional)' : 'Upload screenshot (optional)'}
            </label>
            {editingTxn.proof_url && (
              <a href={editingTxn.proof_url} target="_blank" rel="noreferrer"
                className="flex items-center gap-1 text-xs text-green-600 hover:underline mb-2">
                <Receipt size={12}/> View current proof
              </a>
            )}
            <input type="file" accept="image/*"
              className="w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-gray-200 file:text-xs file:bg-gray-50 file:text-gray-700 hover:file:bg-gray-100"
              onChange={e => setProofFile(e.target.files[0])} />
            {proofFile && <p className="text-xs text-green-600 mt-1">✓ {proofFile.name}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Note</label>
            <textarea rows={2}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 resize-none"
              value={form.note} onChange={e => f('note', e.target.value)} />
          </div>
        </div>
        <div className="flex gap-2 px-5 py-4 border-t border-gray-100 flex-shrink-0">
          <button onClick={onClose} className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
          <button onClick={onSave} disabled={saving || uploading}
            className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
            {saving || uploading ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </div>
    </div>
  )
}
