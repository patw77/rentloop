import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { MONTHS_SHORT } from '../utils/dateHelpers'
import { buildMonthSummary, getRentForMonth, resolveMoveOutDate, resolveTenancyStart, countsTowardOutstanding } from '../utils/paymentStatus'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { exportAnnualSummaryPdf } from '../lib/exportPdf'
import { FileDown, ArrowLeft, Building2, Coins, AlertCircle, TrendingUp } from 'lucide-react'

const fmt = n => `₱${Number(n || 0).toLocaleString()}`

export default function AnnualSummary() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [year, setYear] = useState(new Date().getFullYear())
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [properties, setProperties] = useState([])
  const [tenants, setTenants] = useState([])
  const [allocsByTenant, setAllocsByTenant] = useState({})
  const [renewalsByTenant, setRenewalsByTenant] = useState({})
  const [expenses, setExpenses] = useState([])

  useEffect(() => { fetchData() }, [year])

  async function fetchData() {
    setLoading(true)

    const [{ data: props }, { data: allTenants }] = await Promise.all([
      supabase.from('properties').select('*').eq('user_id', user.id),
      supabase.from('tenants').select('*, properties(address)')
    ])

    const propIds = (props || []).map(p => p.id)
    const propSet = new Set(propIds)
    const myTenants = (allTenants || []).filter(t => propSet.has(t.property_id))

    setProperties(props || [])
    setTenants(myTenants)

    const tenantIds = myTenants.map(t => t.id)

    const [{ data: allocs }, { data: renewals }, { data: expData }] = await Promise.all([
      tenantIds.length > 0
        ? supabase.from('payment_allocations').select('*, payments(date_received)').in('tenant_id', tenantIds).eq('year', year)
        : Promise.resolve({ data: [] }),
      tenantIds.length > 0
        ? supabase.from('lease_renewals').select('*').in('tenant_id', tenantIds)
        : Promise.resolve({ data: [] }),
      propIds.length > 0
        ? supabase.from('expenses').select('*').in('property_id', propIds)
        : Promise.resolve({ data: [] }),
    ])

    const ag = {}, rg = {}
    for (const t of myTenants) {
      ag[t.id] = (allocs || []).filter(a => a.tenant_id === t.id)
      rg[t.id] = (renewals || []).filter(r => r.tenant_id === t.id)
    }
    setAllocsByTenant(ag)
    setRenewalsByTenant(rg)
    setExpenses(expData || [])
    setLoading(false)
  }

  const propertySummaries = properties.map(prop => {
    const propTenants = tenants.filter(t => t.property_id === prop.id)
    const propExpenses = expenses
      .filter(e => e.property_id === prop.id && e.date?.startsWith(String(year)))
      .reduce((s, e) => s + Number(e.amount || 0), 0)

    let expected = 0, collected = 0, outstanding = 0
    for (const t of propTenants) {
      const dueDay = Number(t.due_day || 1)
      const tenancyStart = resolveTenancyStart(t, renewalsByTenant[t.id] || [])
      const moveOutDate = resolveMoveOutDate(t)
      for (let m = 1; m <= 12; m++) {
        const rent = getRentForMonth(renewalsByTenant[t.id] || [], t, year, m)
        const myAllocs = (allocsByTenant[t.id] || []).filter(a => a.month === m)
        const s = buildMonthSummary(m, year, myAllocs, rent, dueDay, tenancyStart, moveOutDate)
        // Advances count as collected; only months already due are expected.
        collected += s.totalPaid
        if (!s.notApplicable) expected += s.monthRent
        if (countsTowardOutstanding(s)) outstanding += Math.max(s.balance, 0)
      }
    }

    return { prop, expected, collected, outstanding, expenses: propExpenses, net: collected - propExpenses }
  })

  const totalExpected    = propertySummaries.reduce((s, p) => s + p.expected,    0)
  const totalCollected   = propertySummaries.reduce((s, p) => s + p.collected,   0)
  const totalOutstanding = propertySummaries.reduce((s, p) => s + p.outstanding, 0)
  const totalExpenses    = propertySummaries.reduce((s, p) => s + p.expenses,    0)
  const netIncome        = totalCollected - totalExpenses

  const chartData = MONTHS_SHORT.map((label, i) => {
    const m = i + 1
    let monthCollected = 0, monthExpected = 0
    for (const t of tenants) {
      const dueDay = Number(t.due_day || 1)
      const tenancyStart = resolveTenancyStart(t, renewalsByTenant[t.id] || [])
      const myAllocs = (allocsByTenant[t.id] || []).filter(a => a.month === m)
      const rent = getRentForMonth(renewalsByTenant[t.id] || [], t, year, m)
      const { totalPaid, notApplicable, monthRent } = buildMonthSummary(
        m, year, myAllocs, rent, dueDay, tenancyStart, resolveMoveOutDate(t)
      )
      monthCollected += totalPaid
      if (!notApplicable) { monthExpected += monthRent }
    }
    return { month: label, Collected: monthCollected, Expected: monthExpected }
  })

  function handleExportPdf() {
    setExporting(true)
    try {
      exportAnnualSummaryPdf({
        year,
        totals: { expected: totalExpected, collected: totalCollected, outstanding: totalOutstanding, expenses: totalExpenses, net: netIncome },
        propertySummaries,
        chartData,
      })
    } finally {
      setExporting(false)
    }
  }

  if (loading) return <p className="p-4 md:p-6 text-sm text-gray-400">Loading…</p>

  const exportBtn = (extraClass = '') => (
    <button
      onClick={handleExportPdf}
      disabled={exporting || properties.length === 0}
      className={`flex items-center gap-1.5 text-xs text-green-600 border border-gray-200 px-2.5 py-1.5 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors ${extraClass}`}
    >
      <FileDown size={12} /> {exporting ? 'Exporting…' : 'Export PDF'}
    </button>
  )

  return (
    <div className="p-4 md:p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 md:mb-6">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/')} className="text-gray-400 hover:text-gray-600 transition-colors">
            <ArrowLeft size={16} />
          </button>
          <div>
            <h1 className="text-lg font-semibold text-gray-900">Annual Summary</h1>
            <p className="hidden md:block text-xs text-gray-400 mt-0.5">All properties combined — {year}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden md:block">{exportBtn()}</div>
          <button onClick={() => setYear(y => y - 1)} className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">‹</button>
          <span className="text-sm font-medium w-12 text-center">{year}</span>
          <button onClick={() => setYear(y => y + 1)} className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">›</button>
        </div>
      </div>

      {/* Mobile stat cards */}
      <div className="md:hidden grid grid-cols-2 gap-3 mb-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><Coins size={14} /><span className="text-xs">Expected</span></div>
          <div className="text-xl font-semibold text-gray-900">{fmt(totalExpected)}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><Coins size={14} /><span className="text-xs">Collected</span></div>
          <div className="text-xl font-semibold text-green-600">{fmt(totalCollected)}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><AlertCircle size={14} /><span className="text-xs">Outstanding</span></div>
          <div className={`text-xl font-semibold ${totalOutstanding > 0 ? 'text-red-500' : 'text-green-600'}`}>{fmt(totalOutstanding)}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><Coins size={14} /><span className="text-xs">Expenses</span></div>
          <div className="text-xl font-semibold text-gray-900">{fmt(totalExpenses)}</div>
        </div>
        <div className="col-span-2 bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><TrendingUp size={14} /><span className="text-xs">Net income</span></div>
          <div className={`text-xl font-semibold ${netIncome >= 0 ? 'text-green-600' : 'text-red-500'}`}>{fmt(netIncome)}</div>
          <div className="text-xs text-gray-400 mt-0.5">after {fmt(totalExpenses)} expenses</div>
        </div>
      </div>

      {/* Desktop stat cards */}
      <div className="hidden md:grid md:grid-cols-5 gap-3 mb-4">
        <div className="bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><Coins size={14} /><span className="text-xs">Total expected</span></div>
          <div className="text-xl font-semibold text-gray-900">{fmt(totalExpected)}</div>
        </div>
        <div className="bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><Coins size={14} /><span className="text-xs">Total collected</span></div>
          <div className="text-xl font-semibold text-green-600">{fmt(totalCollected)}</div>
        </div>
        <div className="bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><AlertCircle size={14} /><span className="text-xs">Outstanding</span></div>
          <div className={`text-xl font-semibold ${totalOutstanding > 0 ? 'text-red-500' : 'text-green-600'}`}>{fmt(totalOutstanding)}</div>
        </div>
        <div className="bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><Coins size={14} /><span className="text-xs">Total expenses</span></div>
          <div className="text-xl font-semibold text-gray-900">{fmt(totalExpenses)}</div>
        </div>
        <div className="bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><TrendingUp size={14} /><span className="text-xs">Net income</span></div>
          <div className={`text-xl font-semibold ${netIncome >= 0 ? 'text-green-600' : 'text-red-500'}`}>{fmt(netIncome)}</div>
          <div className="text-xs text-gray-400 mt-0.5">after {fmt(totalExpenses)} expenses</div>
        </div>
      </div>

      {/* Chart */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 mb-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">Collected vs Expected — {year}</span>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-gray-800 inline-block" /> Collected</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-gray-300 inline-block" /> Expected</span>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={{ stroke: '#e5e7eb' }} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} width={50}
              tickFormatter={v => `₱${(v / 1000).toFixed(0)}k`} />
            <Tooltip
              formatter={value => `₱${Number(value).toLocaleString()}`}
              contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }}
            />
            <Bar dataKey="Expected" fill="#d1d5db" radius={[3, 3, 0, 0]} animationBegin={0} animationDuration={400} />
            <Bar dataKey="Collected" fill="#1f2937" radius={[3, 3, 0, 0]} animationBegin={0} animationDuration={400} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Per-property breakdown */}
      {properties.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Building2 size={36} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No properties yet.</p>
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">By property — {year}</span>
          </div>

          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-gray-500 uppercase tracking-wide border-b border-gray-100">
                <tr>
                  <th className="text-left px-5 py-3">Property</th>
                  <th className="text-right px-5 py-3">Expected</th>
                  <th className="text-right px-5 py-3">Collected</th>
                  <th className="text-right px-5 py-3">Outstanding</th>
                  <th className="text-right px-5 py-3">Expenses</th>
                  <th className="text-right px-5 py-3">Net</th>
                </tr>
              </thead>
              <tbody>
                {propertySummaries.map(({ prop, expected, collected, outstanding, expenses: pExp, net }) => (
                  <tr key={prop.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="px-5 py-3">
                      <div className="font-medium text-gray-900 max-w-[200px] truncate">{prop.address}</div>
                      {prop.type && <div className="text-xs text-gray-400 mt-0.5">{prop.type}</div>}
                    </td>
                    <td className="px-5 py-3 text-right text-gray-900">{fmt(expected)}</td>
                    <td className="px-5 py-3 text-right text-green-600 font-medium">{fmt(collected)}</td>
                    <td className={`px-5 py-3 text-right font-medium ${outstanding > 0 ? 'text-red-500' : 'text-gray-400'}`}>
                      {outstanding > 0 ? fmt(outstanding) : '—'}
                    </td>
                    <td className="px-5 py-3 text-right text-gray-500">{pExp > 0 ? fmt(pExp) : '—'}</td>
                    <td className={`px-5 py-3 text-right font-semibold ${net >= 0 ? 'text-green-600' : 'text-red-500'}`}>{fmt(net)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-gray-200 bg-gray-50">
                  <td className="px-5 py-3 text-xs font-bold text-gray-500 uppercase tracking-wide">Total</td>
                  <td className="px-5 py-3 text-right font-semibold text-gray-900">{fmt(totalExpected)}</td>
                  <td className="px-5 py-3 text-right font-semibold text-green-600">{fmt(totalCollected)}</td>
                  <td className={`px-5 py-3 text-right font-semibold ${totalOutstanding > 0 ? 'text-red-500' : 'text-gray-400'}`}>
                    {totalOutstanding > 0 ? fmt(totalOutstanding) : '—'}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-gray-500">{totalExpenses > 0 ? fmt(totalExpenses) : '—'}</td>
                  <td className={`px-5 py-3 text-right font-bold ${netIncome >= 0 ? 'text-green-600' : 'text-red-500'}`}>{fmt(netIncome)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden divide-y divide-gray-100">
            {propertySummaries.map(({ prop, expected, collected, outstanding, expenses: pExp, net }) => (
              <div key={prop.id} className="px-4 py-3 space-y-2">
                <div className="font-medium text-gray-900 text-sm">{prop.address}</div>
                {prop.type && <div className="text-xs text-gray-400">{prop.type}</div>}
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  <span className="text-gray-400">Expected <span className="font-medium text-gray-700">{fmt(expected)}</span></span>
                  <span className="text-gray-400">Collected <span className="font-medium text-green-600">{fmt(collected)}</span></span>
                  {outstanding > 0 && <span className="text-red-500 font-medium">Outstanding {fmt(outstanding)}</span>}
                  {pExp > 0 && <span className="text-gray-400">Expenses <span className="font-medium text-gray-700">{fmt(pExp)}</span></span>}
                </div>
                <div className={`text-sm font-semibold ${net >= 0 ? 'text-green-600' : 'text-red-500'}`}>Net {fmt(net)}</div>
              </div>
            ))}
            <div className="px-4 py-3 bg-gray-50 space-y-2">
              <div className="text-xs font-bold text-gray-500 uppercase tracking-wide">Total</div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <span className="text-gray-400">Expected <span className="font-medium text-gray-700">{fmt(totalExpected)}</span></span>
                <span className="text-gray-400">Collected <span className="font-medium text-green-600">{fmt(totalCollected)}</span></span>
                {totalOutstanding > 0 && <span className="text-red-500 font-medium">Outstanding {fmt(totalOutstanding)}</span>}
                {totalExpenses > 0 && <span className="text-gray-400">Expenses <span className="font-medium text-gray-700">{fmt(totalExpenses)}</span></span>}
              </div>
              <div className={`text-sm font-bold ${netIncome >= 0 ? 'text-green-600' : 'text-red-500'}`}>Net {fmt(netIncome)}</div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile export button */}
      <div className="md:hidden mt-4">{exportBtn('w-full justify-center py-2.5')}</div>
    </div>
  )
}
