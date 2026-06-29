import { Download } from 'lucide-react'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll'

export default function ExportStatementModal({
  show, selectedTenant, onClose,
  exportFrom, setExportFrom,
  exportTo, setExportTo,
  exporting,
  onExport, onPreset,
}) {
  useLockBodyScroll(show)
  if (!show || !selectedTenant) return null

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white flex flex-col w-full absolute inset-0 md:relative md:inset-auto md:max-w-sm md:rounded-xl md:border md:border-gray-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
          <h2 className="font-semibold text-gray-900">Export statement</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <p className="text-xs text-gray-500">For <strong>{selectedTenant.name}</strong></p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">From</label>
              <input type="date"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                value={exportFrom} onChange={e => setExportFrom(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">To</label>
              <input type="date"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                value={exportTo} onChange={e => setExportTo(e.target.value)} />
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-gray-500 mb-1.5">Quick select</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => onPreset('thisYear')}
                className="px-3 py-1.5 text-xs border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600">This year</button>
              <button onClick={() => onPreset('last6')}
                className="px-3 py-1.5 text-xs border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600">Last 6 months</button>
              <button onClick={() => onPreset('last3')}
                className="px-3 py-1.5 text-xs border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600">Last 3 months</button>
            </div>
          </div>
        </div>
        <div className="flex gap-2 px-5 py-4 border-t border-gray-100 flex-shrink-0">
          <button onClick={onClose} className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
          <button onClick={onExport} disabled={exporting}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
            <Download size={14} /> {exporting ? 'Exporting...' : 'Export PDF'}
          </button>
        </div>
      </div>
    </div>
  )
}
