import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { MONTHS, MONTHS_SHORT, clampDueDay, parseLocalDate } from '../utils/dateHelpers'
import { FIRST_TRACKED_YEAR, buildMonthSummary, computeAllTimeBalance, getRentForMonth, resolveMoveOutDate, resolveTenancyStart, countsTowardOutstanding } from '../utils/paymentStatus'
import { fetchAllRows } from '../lib/fetchAllRows'
import { Building2, Users, Coins, AlertCircle, ArrowRight, TrendingUp, Clock, Calendar } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { useAuth } from '../context/AuthContext'
import { useExpenses } from '../hooks/useExpenses'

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
  }
  const labels = { paid: 'Paid', late: 'Late', partial: 'Partial', unpaid: 'Unpaid', due: 'Due', advance: 'Advance', outOfTerm: 'Out of term', future: '—' }
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || styles.unpaid}`}>
      {labels[status] || 'Unpaid'}
    </span>
  )
}

const ALL_TIME_EMPTY = { status: 'ready', total: 0, byTenant: [] }

function formatCount(n) {
  return `${n} month${n === 1 ? '' : 's'}`
}

function initials(name) {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

export default function Dashboard() {
  const { user } = useAuth()
  const { expenses } = useExpenses()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [properties, setProperties] = useState([])
  const [tenants, setTenants] = useState([])
  const [allocsByTenant, setAllocsByTenant] = useState({})
  const [renewalsByTenant, setRenewalsByTenant] = useState({})
  const [currentMonthAllocsByTenant, setCurrentMonthAllocsByTenant] = useState({})
  const [allTime, setAllTime] = useState(ALL_TIME_EMPTY)
  const [viewYear, setViewYear] = useState(new Date().getFullYear())
  const [viewMonth, setViewMonth] = useState(new Date().getMonth() + 1)

  useEffect(() => { fetchDashboard() }, [viewYear])

  async function fetchDashboard() {
    setLoading(true)

    const [{ data: props }, { data: allTenants }] = await Promise.all([
      supabase.from('properties').select('*').eq('user_id', user.id),
      supabase.from('tenants').select('*, properties(address)')
    ])

    const propIds = new Set((props || []).map(p => p.id))
    const tens = (allTenants || []).filter(t => propIds.has(t.property_id))

    setProperties(props || [])
    setTenants(tens)

    if (tens.length === 0) {
      setAllocsByTenant({})
      setRenewalsByTenant({})
      setCurrentMonthAllocsByTenant({})
      setAllTime(ALL_TIME_EMPTY)
      setLoading(false)
      return
    }

    const tenantIds = tens.map(t => t.id)
    const active = tens.filter(t => !t.is_archived)
    const activeIds = active.map(t => t.id)
    const [{ data: allocs }, renewalsResult, allTimeResult] = await Promise.all([
      supabase
        .from('payment_allocations')
        .select('*, payments(date_received)')
        .in('tenant_id', tenantIds)
        .eq('year', viewYear),
      fetchAllRows(() => supabase
        .from('lease_renewals')
        .select('*')
        .in('tenant_id', tenantIds)),
      activeIds.length > 0
        ? fetchAllRows(() => supabase
          .from('payment_allocations')
          .select('*, payments(date_received)')
          .in('tenant_id', activeIds)
          .gte('year', FIRST_TRACKED_YEAR))
        : Promise.resolve({ data: [], error: null }),
    ])
    const allRenewals = renewalsResult.data || []

    const grouped = {}
    const renewalsGrouped = {}
    for (const t of tens) {
      grouped[t.id] = (allocs || []).filter(a => a.tenant_id === t.id)
      renewalsGrouped[t.id] = allRenewals.filter(r => r.tenant_id === t.id)
    }
    setAllocsByTenant(grouped)
    setRenewalsByTenant(renewalsGrouped)

    if (renewalsResult.error || allTimeResult.error) {
      setAllTime({ status: 'error', total: 0, byTenant: [] })
    } else {
      const byTenant = active.map(t => ({
        tenant: t,
        ...computeAllTimeBalance({
          tenant: t,
          renewals: renewalsGrouped[t.id],
          allocations: allTimeResult.data.filter(a => a.tenant_id === t.id),
        }),
      }))
      setAllTime({ status: 'ready', total: byTenant.reduce((s, b) => s + b.total, 0), byTenant })
    }

    const todayD = new Date()
    const todayY = todayD.getFullYear()
    const todayM = todayD.getMonth() + 1
    let cmRaw
    if (viewYear === todayY) {
      cmRaw = (allocs || []).filter(a => a.month === todayM)
    } else {
      const { data: cmData } = await supabase
        .from('payment_allocations')
        .select('*, payments(date_received)')
        .in('tenant_id', tenantIds)
        .eq('year', todayY)
        .eq('month', todayM)
      cmRaw = cmData || []
    }
    const cmGrouped = {}
    for (const t of tens) {
      cmGrouped[t.id] = cmRaw.filter(a => a.tenant_id === t.id)
    }
    setCurrentMonthAllocsByTenant(cmGrouped)

    setLoading(false)
  }

  function getMonthRowsFor(month, tenantList) {
    const now = new Date()
    return tenantList.map(t => {
      const dueDay = Number(t.due_day || 1)
      const clampedDay = clampDueDay(viewYear, month - 1, dueDay)
      const dueDate = new Date(viewYear, month - 1, clampedDay)
      const myAllocs = (allocsByTenant[t.id] || []).filter(a => a.month === month)
      const rent = getRentForMonth(renewalsByTenant[t.id] || [], t, viewYear, month)
      const tenancyStart = resolveTenancyStart(t, renewalsByTenant[t.id] || [])
      const { totalPaid, balance, status, notApplicable } = buildMonthSummary(month, viewYear, myAllocs, rent, dueDay, tenancyStart, resolveMoveOutDate(t))
      const daysOverdue = countsTowardOutstanding({ notApplicable, status }) && status !== 'paid' && now > dueDate
        ? Math.floor((now - dueDate) / (1000 * 60 * 60 * 24))
        : 0
      return { tenant: t, rent, totalPaid, balance, status, dueDate, daysOverdue, notApplicable }
    })
  }

  const now = new Date()
  const activeTenants = tenants.filter(t => !t.is_archived)

  let collectedThisYear = 0
  let expectedThisYear = 0
  const overdueAcrossYear = []
  const chartData = []

  for (let m = 1; m <= 12; m++) {
    const allRows = getMonthRowsFor(m, tenants)
    const activeRows = getMonthRowsFor(m, activeTenants)
    let monthCollected = 0
    let monthExpected = 0
    for (const r of allRows) {
      collectedThisYear += r.totalPaid
      monthCollected += r.totalPaid
      if (!r.notApplicable) { expectedThisYear += r.rent; monthExpected += r.rent }
    }
    for (const r of activeRows) {
      if (r.daysOverdue > 0) overdueAcrossYear.push(r)
    }
    chartData.push({ month: MONTHS_SHORT[m - 1], Collected: monthCollected, Expected: monthExpected })
  }

  const monthRows = getMonthRowsFor(viewMonth, activeTenants)
  const overdueThisMonth = monthRows.filter(r => r.daysOverdue > 0)

  const leaseAlerts = activeTenants.filter(t => {
    if (!t.lease_end) return false
    const diff = (parseLocalDate(t.lease_end) - now) / (1000 * 60 * 60 * 24)
    return diff <= 30
  })

  const todayY = now.getFullYear()
  const todayM = now.getMonth() + 1
  const todayStart = new Date(todayY, todayM - 1, now.getDate())
  const comingUp = activeTenants.flatMap(t => {
    const dueDay = Number(t.due_day || 1)
    const clampedDay = clampDueDay(todayY, todayM - 1, dueDay)
    const dueDate = new Date(todayY, todayM - 1, clampedDay)
    const daysUntilDue = Math.floor((dueDate - todayStart) / (1000 * 60 * 60 * 24))
    if (daysUntilDue < 0 || daysUntilDue > 3) return []
    const myAllocs = currentMonthAllocsByTenant[t.id] || []
    const rent = getRentForMonth(renewalsByTenant[t.id] || [], t, todayY, todayM)
    const tenancyStart = resolveTenancyStart(t, renewalsByTenant[t.id] || [])
    const { status, notApplicable } = buildMonthSummary(todayM, todayY, myAllocs, rent, dueDay, tenancyStart, resolveMoveOutDate(t))
    if (notApplicable || (status !== 'due' && status !== 'unpaid' && status !== 'partial')) return []
    return [{ tenant: t, daysUntilDue }]
  })

  const previousYearsUnpaid = allTime.status === 'ready'
    ? allTime.byTenant.flatMap(b => {
      const months = b.months.filter(m => m.year < todayY)
      if (months.length === 0) return []
      return [{ tenant: b.tenant, count: months.length, amount: months.reduce((s, m) => s + m.balance, 0) }]
    })
    : []
  const allTimeValue = allTime.status === 'ready' ? `₱${allTime.total.toLocaleString()}` : '—'
  const allTimeColor = allTime.status !== 'ready' ? 'text-gray-400' : allTime.total > 0 ? 'text-red-500' : 'text-green-600'
  const allTimeDetail = allTime.status === 'ready' ? 'active tenants' : "Couldn't load balance"

  const totalExpensesThisYear = expenses
    .filter(e => e.date?.startsWith(String(viewYear)))
    .reduce((s, e) => s + Number(e.amount || 0), 0)
  const netIncome = collectedThisYear - totalExpensesThisYear

  if (loading) return <p className="p-4 md:p-6 text-sm text-gray-400">Loading...</p>

  return (
    <div className="p-4 md:p-6">
      <div className="flex items-center justify-between mb-4 md:mb-6">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Dashboard</h1>
          <button onClick={() => navigate('/annual-summary')} className="sm:hidden flex items-center gap-1 text-xs text-green-600 mt-0.5">
            <TrendingUp size={11} /> Annual summary
          </button>
          <p className="hidden md:block text-xs text-gray-400 mt-0.5">Overview for {viewYear}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setViewYear(y => y - 1)} className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">‹</button>
          <span className="text-sm font-medium w-12 text-center">{viewYear}</span>
          <button onClick={() => setViewYear(y => y + 1)} className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">›</button>
        </div>
      </div>

      {/* Mobile stat cards (3-row layout) */}
      <div className="md:hidden grid grid-cols-2 gap-3 mb-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><Building2 size={14} /><span className="text-xs">Properties</span></div>
          <div className="text-xl font-semibold text-gray-900">{properties.length}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><Users size={14} /><span className="text-xs">Tenants</span></div>
          <div className="text-xl font-semibold text-gray-900">{activeTenants.length}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4 min-w-0">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><Coins size={14} /><span className="text-xs">Collected</span></div>
          <div className="text-xl font-semibold text-green-600 truncate">₱{collectedThisYear.toLocaleString()}</div>
          <div className="text-xs text-gray-400 mt-0.5 truncate">of ₱{expectedThisYear.toLocaleString()}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4 min-w-0">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><AlertCircle size={14} /><span className="text-xs">Overdue</span></div>
          <div className={`text-xl font-semibold ${overdueAcrossYear.length > 0 ? 'text-red-500' : 'text-green-600'}`}>
            {overdueAcrossYear.length}
          </div>
          <div className="text-xs text-gray-400 mt-0.5">{overdueAcrossYear.length > 0 ? 'tenants overdue' : 'all clear'}</div>
        </div>
        <div className="col-span-2 bg-white border border-gray-200 rounded-xl p-4 min-w-0">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><AlertCircle size={14} /><span className="text-xs">Outstanding (all time)</span></div>
          <div className={`text-xl font-semibold truncate ${allTimeColor}`}>{allTimeValue}</div>
          <div className="text-xs text-gray-400 mt-0.5 truncate">{allTimeDetail}</div>
        </div>
        <div className="col-span-2 bg-white border border-gray-200 rounded-xl p-4 min-w-0">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><TrendingUp size={14} /><span className="text-xs">Net income</span></div>
          <div className={`text-xl font-semibold truncate ${netIncome >= 0 ? 'text-green-600' : 'text-red-500'}`}>
            ₱{netIncome.toLocaleString()}
          </div>
          <div className="text-xs text-gray-400 mt-0.5 truncate">after ₱{totalExpensesThisYear.toLocaleString()} expenses</div>
        </div>
      </div>

      {/* Desktop stat cards (5-col row) */}
      <div className="hidden md:grid md:grid-cols-3 lg:grid-cols-6 gap-3 mb-4">
        <div className="bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><Building2 size={14} /><span className="text-xs">Properties</span></div>
          <div className="text-xl font-semibold text-gray-900">{properties.length}</div>
        </div>
        <div className="bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><Users size={14} /><span className="text-xs">Tenants</span></div>
          <div className="text-xl font-semibold text-gray-900">{activeTenants.length}</div>
        </div>
        <div className="bg-gray-50 rounded-xl p-4 min-w-0">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><Coins size={14} /><span className="text-xs">Collected this year</span></div>
          <div className="text-xl font-semibold text-green-600 truncate">₱{collectedThisYear.toLocaleString()}</div>
          <div className="text-xs text-gray-400 mt-0.5 truncate">of ₱{expectedThisYear.toLocaleString()} expected</div>
        </div>
        <div className="bg-gray-50 rounded-xl p-4 min-w-0">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><AlertCircle size={14} /><span className="text-xs">Overdue (all months)</span></div>
          <div className={`text-xl font-semibold ${overdueAcrossYear.length > 0 ? 'text-red-500' : 'text-green-600'}`}>
            {overdueAcrossYear.length}
          </div>
        </div>
        <div className="bg-gray-50 rounded-xl p-4 min-w-0">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><AlertCircle size={14} /><span className="text-xs">Outstanding (all time)</span></div>
          <div className={`text-xl font-semibold truncate ${allTimeColor}`}>{allTimeValue}</div>
          <div className="text-xs text-gray-400 mt-0.5 truncate">{allTimeDetail}</div>
        </div>
        <div className="bg-gray-50 rounded-xl p-4 min-w-0">
          <div className="flex items-center gap-2 text-gray-400 mb-1"><TrendingUp size={14} /><span className="text-xs">Net income</span></div>
          <div className={`text-xl font-semibold truncate ${netIncome >= 0 ? 'text-green-600' : 'text-red-500'}`}>
            ₱{netIncome.toLocaleString()}
          </div>
          <div className="text-xs text-gray-400 mt-0.5 truncate">after ₱{totalExpensesThisYear.toLocaleString()} expenses</div>
        </div>
      </div>

      {allTime.status === 'error' && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 flex items-start gap-2 mb-4">
          <AlertCircle size={16} className="text-red-500 mt-0.5 flex-shrink-0" />
          <div className="text-sm text-red-700">Couldn't load unpaid months from previous years.</div>
        </div>
      )}

      {previousYearsUnpaid.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 flex items-start gap-2 mb-4">
          <AlertCircle size={16} className="text-red-500 mt-0.5 flex-shrink-0" />
          <div className="text-sm text-red-700">
            <strong>Unpaid from previous years:</strong>{' '}
            {previousYearsUnpaid.map((r, i) => (
              <span key={r.tenant.id}>
                {i > 0 && ', '}
                <button onClick={() => navigate('/payments', { state: { tenantId: r.tenant.id } })} className="underline hover:text-red-900">
                  {r.tenant.name}{r.tenant.unit_label ? ` (${r.tenant.unit_label})` : ''}
                </button>
                {' '}— {formatCount(r.count)}, ₱{r.amount.toLocaleString()}
              </span>
            ))}
          </div>
        </div>
      )}

      {comingUp.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex items-start gap-2 mb-4">
          <Clock size={16} className="text-amber-500 mt-0.5 flex-shrink-0" />
          <div className="text-sm text-amber-700 line-clamp-2">
            <strong>{comingUp.length} payment{comingUp.length > 1 ? 's' : ''} due soon:</strong>{' '}
            {comingUp.map((r, i) => (
              <span key={r.tenant.id}>
                {i > 0 && ', '}
                {r.tenant.name}{r.tenant.unit_label ? ` (${r.tenant.unit_label})` : ''} ({r.daysUntilDue === 0 ? 'due today' : `due in ${r.daysUntilDue} day${r.daysUntilDue === 1 ? '' : 's'}`})
              </span>
            ))}
          </div>
        </div>
      )}

      {leaseAlerts.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 flex items-start gap-2 mb-4">
          <AlertCircle size={16} className="text-blue-500 mt-0.5 flex-shrink-0" />
          <div className="text-sm text-blue-700 line-clamp-2">
            <strong>{leaseAlerts.length} lease{leaseAlerts.length > 1 ? 's' : ''}</strong> expiring soon or expired:{' '}
            {leaseAlerts.map((t, i) => (
              <span key={t.id}>
                {i > 0 && ', '}
                {t.name}{t.unit_label ? ` (${t.unit_label})` : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-xl p-5 mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">Collected vs Expected — {viewYear}</span>
            <button onClick={() => navigate('/annual-summary')} className="hidden sm:flex items-center gap-1 text-xs text-green-600 hover:underline whitespace-nowrap">
              <TrendingUp size={11} /> Annual summary
            </button>
          </div>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-gray-800 inline-block"></span> Collected</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-gray-300 inline-block"></span> Expected</span>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={{ stroke: '#e5e7eb' }} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} width={50}
              tickFormatter={(v) => `₱${(v/1000).toFixed(0)}k`} />
            <Tooltip
              formatter={(value) => `₱${Number(value).toLocaleString()}`}
              contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }}
            />
            <Bar dataKey="Expected" fill="#d1d5db" radius={[3, 3, 0, 0]} animationBegin={0} animationDuration={400} />
            <Bar dataKey="Collected" fill="#1f2937" radius={[3, 3, 0, 0]} animationBegin={0} animationDuration={400} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between flex-wrap gap-2">
          <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">Rent status</span>
          <div className="flex items-center gap-2">
            <select
              className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
              value={viewMonth}
              onChange={e => setViewMonth(Number(e.target.value))}
            >
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <button onClick={() => navigate('/calendar')}
              className="flex items-center gap-1 text-xs text-green-600 hover:underline whitespace-nowrap">
              <Calendar size={12} /> Calendar
            </button>
            <button onClick={() => navigate('/payments')}
              className="flex items-center gap-1 text-xs text-green-600 hover:underline whitespace-nowrap">
              View all <ArrowRight size={12} />
            </button>
          </div>
        </div>

        {overdueThisMonth.length > 0 && (
          <div className="bg-red-50 border-b border-red-100 px-5 py-2.5 flex items-start gap-2">
            <AlertCircle size={14} className="text-red-500 mt-0.5 flex-shrink-0" />
            <div className="text-xs text-red-700 line-clamp-2">
              <strong>{overdueThisMonth.length} overdue</strong> for {MONTHS[viewMonth - 1]}:{' '}
              {overdueThisMonth.map((r, i) => (
                <span key={r.tenant.id}>
                  {i > 0 && ', '}
                  {r.tenant.name}{r.tenant.unit_label ? ` (${r.tenant.unit_label})` : ''} ({r.daysOverdue}d)
                </span>
              ))}
            </div>
          </div>
        )}

        {monthRows.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <Users size={36} className="mx-auto mb-3 opacity-40" />
            <p className="text-sm">No tenants yet. Add a property and tenant to get started.</p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block">
              <table className="w-full text-sm">
                <thead className="text-xs text-gray-500 uppercase tracking-wide border-b border-gray-100">
                  <tr>
                    <th className="text-left px-5 py-3">Tenant</th>
                    <th className="text-left px-5 py-3">Property</th>
                    <th className="text-left px-5 py-3">Rent</th>
                    <th className="text-left px-5 py-3">Paid</th>
                    <th className="text-left px-5 py-3">Balance</th>
                    <th className="text-left px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {monthRows.map(r => (
                    <tr key={r.tenant.id} className="border-t border-gray-100 hover:bg-gray-50">
                      <td className="px-5 py-3 max-w-[200px]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-green-50 flex items-center justify-center text-xs font-medium text-green-700 flex-shrink-0">
                            {initials(r.tenant.name)}
                          </div>
                          <span className="font-medium text-gray-900 truncate">{r.tenant.name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-gray-500 max-w-[180px]">
                        <div className="truncate">{r.tenant.properties?.address || '—'}</div>
                        {r.tenant.unit_label && <div className="text-xs text-gray-400 truncate">{r.tenant.unit_label}</div>}
                      </td>
                      <td className="px-5 py-3 text-gray-900">₱{r.rent.toLocaleString()}</td>
                      <td className="px-5 py-3 text-gray-900">{r.totalPaid > 0 ? `₱${r.totalPaid.toLocaleString()}` : '—'}</td>
                      <td className="px-5 py-3">
                        <span className={
                          r.balance > 0 && countsTowardOutstanding(r) ? 'text-red-500'
                          : r.status === 'due' ? 'text-gray-600'
                          : 'text-green-600'
                        }>
                          {r.notApplicable ? '—' : r.balance > 0 ? `₱${r.balance.toLocaleString()}` : '—'}
                        </span>
                      </td>
                      <td className="px-5 py-3"><StatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-gray-100">
              {monthRows.map(r => (
                <div key={r.tenant.id} className="px-4 py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-full bg-green-50 flex items-center justify-center text-xs font-medium text-green-700 flex-shrink-0">
                        {initials(r.tenant.name)}
                      </div>
                      <span className="font-medium text-gray-900 text-sm truncate">{r.tenant.name}</span>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="text-xs text-gray-500 ml-9 truncate">
                    {r.tenant.properties?.address || '—'}{r.tenant.unit_label ? ` — ${r.tenant.unit_label}` : ''}
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs ml-9">
                    <span className="text-gray-500">Rent <span className="font-medium text-gray-800">₱{r.rent.toLocaleString()}</span></span>
                    <span className="text-gray-500">Paid <span className="font-medium text-gray-800">{r.totalPaid > 0 ? `₱${r.totalPaid.toLocaleString()}` : '—'}</span></span>
                    {!r.notApplicable && r.balance > 0 && (
                      <span className={`font-medium ${countsTowardOutstanding(r) ? 'text-red-500' : 'text-gray-600'}`}>
                        Bal ₱{r.balance.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
