import { useToast } from '../Toast'
import { MONTHS } from '../../utils/dateHelpers'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll'

export default function LogPaymentModal({
  show, onClose,
  form, f, proofFiles, setProofFiles,
  logStep, setLogStep,
  allocations, setAlloc, applyCurrentMonth,
  remaining, allocYear, setAllocYear,
  availableYears, allocMonthOptions,
  monthSummaries, selectedTenant, viewYear,
  saving, uploading,
  onSave,
}) {
  const toast = useToast()
  useLockBodyScroll(show)

  const tenancyStart = selectedTenant?.lease_start || selectedTenant?.move_in || null
  function isBeforeTenancy(month, year) {
    if (!tenancyStart) return false
    const [sy, sm, sd] = tenancyStart.split('-').map(Number)
    return new Date(year, month, 0) < new Date(sy, sm - 1, sd)
  }

  if (!show) return null

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white flex flex-col w-full absolute inset-0 md:relative md:inset-auto md:max-w-lg md:max-h-[90vh] md:rounded-xl md:border md:border-gray-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
          <div>
            <h2 className="font-semibold text-gray-900">Log payment</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Step {logStep} of 2 — {logStep === 1 ? 'Transaction details' : 'Allocate to months'}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
        </div>

        <div className="overflow-y-auto flex-1 p-5">
          {logStep === 1 ? (
            <div className="space-y-4">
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
                    placeholder="0" value={form.total_amount} onChange={e => f('total_amount', e.target.value)} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Reference number (optional)</label>
                <input
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                  placeholder="GCash / bank ref #"
                  value={form.ref_no} onChange={e => f('ref_no', e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Upload proof(s) (optional)</label>
                <input type="file" accept="image/*,application/pdf" multiple
                  className="w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-gray-200 file:text-xs file:bg-gray-50 file:text-gray-700 hover:file:bg-gray-100"
                  onChange={e => setProofFiles(Array.from(e.target.files))} />
                {proofFiles.length > 0 && <p className="text-xs text-green-600 mt-1">✓ {proofFiles.length} file(s) selected</p>}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Note (optional)</label>
                <textarea rows={2}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 resize-none"
                  placeholder="e.g. Lump sum covering 3 months"
                  value={form.note} onChange={e => f('note', e.target.value)} />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className={`rounded-lg px-4 py-3 flex items-center justify-between ${
                remaining < 0 ? 'bg-red-50 border border-red-200' :
                remaining === 0 ? 'bg-green-50 border border-green-200' :
                'bg-blue-50 border border-blue-200'
              }`}>
                <div>
                  <div className="text-xs text-gray-500">Total payment</div>
                  <div className="text-sm font-medium text-gray-900">₱{Number(form.total_amount).toLocaleString()}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-gray-500">Remaining to allocate</div>
                  <div className={`text-lg font-semibold ${
                    remaining < 0 ? 'text-red-600' :
                    remaining === 0 ? 'text-green-600' :
                    'text-blue-600'
                  }`}>₱{remaining.toLocaleString()}</div>
                </div>
              </div>

              <button onClick={applyCurrentMonth}
                className="w-full py-2.5 text-sm border border-green-200 text-green-600 rounded-lg hover:bg-green-50">
                Apply full amount to {MONTHS[new Date().getMonth()]} {new Date().getFullYear()}
              </button>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Allocate manually</p>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-gray-400">Year</label>
                    <select
                      className="border border-gray-200 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                      value={allocYear}
                      onChange={e => setAllocYear(Number(e.target.value))}>
                      {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                </div>
                <div className="space-y-2">
                  {allocMonthOptions.map(({ month, year, label }) => {
                    const key = `${year}-${month}`
                    const beforeTenancy = isBeforeTenancy(month, year)
                    if (beforeTenancy) {
                      return (
                        <div key={key} className="flex items-center gap-3 rounded-lg px-2 py-1 opacity-40 pointer-events-none">
                          <span className="text-sm text-gray-400 w-28 flex-shrink-0">{label}</span>
                          <div className="flex-1 border border-gray-200 rounded-lg px-3 py-1.5 text-sm text-gray-400 bg-gray-50">—</div>
                          <span className="text-xs text-gray-400 w-24 flex-shrink-0 text-right">before tenancy</span>
                        </div>
                      )
                    }
                    const monthData = year === viewYear ? monthSummaries.find(m => m.month === month) : null
                    const rent = Number(selectedTenant.rent || 0)
                    const currentBalance = monthData ? Math.max(monthData.balance, 0) : rent
                    const hasValue = allocations[key] && Number(allocations[key]) > 0
                    return (
                      <div key={key} className={`flex items-center gap-3 rounded-lg px-2 py-1 ${hasValue ? 'bg-green-50' : ''}`}>
                        <label className="text-sm text-gray-600 w-28 flex-shrink-0">{label}</label>
                        <input type="number" min="0" max="100000000"
                          className="flex-1 border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                          placeholder="0"
                          value={allocations[key] || ''}
                          onChange={e => setAlloc(month, year, e.target.value)} />
                        <span className="text-xs text-gray-400 flex-shrink-0 text-right" style={{ minWidth: '6rem' }}>
                          bal ₱{currentBalance.toLocaleString()}
                          {monthData?.lateFee > 0 && (
                            <><br /><span className="text-amber-500">+₱{Number(monthData.lateFee).toLocaleString()} fee</span></>
                          )}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 px-5 py-4 border-t border-gray-100 flex-shrink-0">
          <button
            onClick={() => logStep === 1 ? onClose() : setLogStep(1)}
            className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">
            {logStep === 1 ? 'Cancel' : '← Back'}
          </button>
          {logStep === 1 ? (
            <button
              onClick={() => {
                if (!form.date_received || !form.total_amount) {
                  toast('Date and amount are required.', 'error')
                  return
                }
                const amt = Number(form.total_amount)
                if (amt < 0 || amt > 100_000_000) {
                  toast('Amount must be between ₱0 and ₱100,000,000.', 'error')
                  return
                }
                setLogStep(2)
              }}
              className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700">
              Next → Allocate
            </button>
          ) : (
            <button onClick={onSave} disabled={saving || uploading || remaining < 0}
              className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
              {saving || uploading ? 'Saving...' : 'Save payment'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
