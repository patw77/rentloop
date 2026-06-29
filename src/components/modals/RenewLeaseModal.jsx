import { formatDate } from '../../utils/dateHelpers'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll'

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

export default function RenewLeaseModal({ show, onClose, selected, renewForm, setRenewForm, saving, onSave }) {
  useLockBodyScroll(show)
  if (!show || !selected) return null

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white flex flex-col w-full absolute inset-0 md:relative md:inset-auto md:max-w-sm md:rounded-xl md:border md:border-gray-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
          <h2 className="font-semibold text-gray-900">Renew lease</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <p className="text-xs text-gray-500">
            Current lease: {formatDate(selected.lease_start)} → {formatDate(selected.lease_end)}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <DateInput label="New lease start" value={renewForm.new_start} onChange={v => setRenewForm(p => ({ ...p, new_start: v }))} />
            <DateInput label="New lease end" value={renewForm.new_end} onChange={v => setRenewForm(p => ({ ...p, new_end: v }))} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">New monthly rent (optional — leave blank to keep same)</label>
            <input type="number" min="0" max="100000000" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
              placeholder={selected.rent ? `Current: ₱${selected.rent}` : ''}
              value={renewForm.new_rent} onChange={e => setRenewForm(p => ({ ...p, new_rent: e.target.value }))} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Note (optional)</label>
            <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
              placeholder="e.g. Renewed for another year, same terms"
              value={renewForm.note} onChange={e => setRenewForm(p => ({ ...p, note: e.target.value }))} />
          </div>
        </div>
        <div className="flex gap-2 px-5 py-4 border-t border-gray-100 flex-shrink-0">
          <button onClick={onClose} className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
          <button onClick={onSave} disabled={saving}
            className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
            {saving ? 'Saving...' : 'Save renewal'}
          </button>
        </div>
      </div>
    </div>
  )
}
