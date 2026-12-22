import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { MONTHS, clampDueDay } from '../utils/dateHelpers'
import { buildMonthSummary, getRentForMonth, resolveMoveOutDate, resolveTenancyStart } from '../utils/paymentStatus'
import { CalendarDays } from 'lucide-react'

const STATUS_DOT = {
  paid:    'bg-green-500',
  late:    'bg-amber-400',
  partial: 'bg-blue-400',
  unpaid:  'bg-red-400',
  due:     'bg-slate-400',
  noRent:  'bg-gray-300',
}

const STATUS_STYLES = {
  paid:    'bg-green-50 text-green-700',
  late:    'bg-amber-50 text-amber-700',
  partial: 'bg-blue-50 text-blue-700',
  unpaid:  'bg-red-50 text-red-600',
  due:     'bg-slate-100 text-slate-600',
  noRent:  'bg-gray-100 text-gray-500',
}

const STATUS_LABELS = { paid: 'Paid', late: 'Late', partial: 'Partial', unpaid: 'Unpaid', due: 'Due', noRent: 'No rent set' }

const LEGEND = [['bg-green-500', 'Paid'], ['bg-amber-400', 'Late'], ['bg-blue-400', 'Partial'], ['bg-red-400', 'Unpaid'], ['bg-slate-400', 'Due']]
const NO_RENT_LEGEND = ['bg-gray-300', 'No rent set']

function StatusBadge({ status }) {
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[status] || 'bg-gray-100 text-gray-400'}`}>
      {STATUS_LABELS[status] || '—'}
    </span>
  )
}

const DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

export default function Calendar() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const now = new Date()

  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [tenants, setTenants] = useState([])
  const [allocsByTenant, setAllocsByTenant] = useState({})
  const [renewalsByTenant, setRenewalsByTenant] = useState({})
  const [loading, setLoading] = useState(true)
  const [selectedDay, setSelectedDay] = useState(null)

  useEffect(() => { fetchData() }, [year, month])

  async function fetchData() {
    setLoading(true)
    setSelectedDay(null)

    const [{ data: props }, { data: allTenants }] = await Promise.all([
      supabase.from('properties').select('*').eq('user_id', user.id),
      supabase.from('tenants').select('*, properties(address)')
    ])

    const propIds = new Set((props || []).map(p => p.id))
    const active = (allTenants || []).filter(t => propIds.has(t.property_id) && !t.is_archived)
    setTenants(active)

    if (active.length === 0) {
      setAllocsByTenant({})
      setRenewalsByTenant({})
      setLoading(false)
      return
    }

    const ids = active.map(t => t.id)
    const [{ data: allocs }, { data: renewals }] = await Promise.all([
      supabase.from('payment_allocations').select('*, payments(date_received)').in('tenant_id', ids).eq('year', year).eq('month', month),
      supabase.from('lease_renewals').select('*').in('tenant_id', ids)
    ])

    const ag = {}, rg = {}
    for (const t of active) {
      ag[t.id] = (allocs || []).filter(a => a.tenant_id === t.id)
      rg[t.id] = (renewals || []).filter(r => r.tenant_id === t.id)
    }
    setAllocsByTenant(ag)
    setRenewalsByTenant(rg)
    setLoading(false)
  }

  function prevMonth() {
    if (month === 1) { setMonth(12); setYear(y => y - 1) }
    else setMonth(m => m - 1)
  }
  function nextMonth() {
    if (month === 12) { setMonth(1); setYear(y => y + 1) }
    else setMonth(m => m + 1)
  }

  const tenantDayMap = {}
  for (const t of tenants) {
    const dueDay = Number(t.due_day || 1)
    const clampedDay = clampDueDay(year, month - 1, dueDay)
    const myAllocs = allocsByTenant[t.id] || []
    const rent = getRentForMonth(renewalsByTenant[t.id] || [], t, year, month)
    const tenancyStart = resolveTenancyStart(t, renewalsByTenant[t.id] || [])
    const { status, notApplicable } = buildMonthSummary(month, year, myAllocs, rent, dueDay, tenancyStart, resolveMoveOutDate(t))
    if (notApplicable) continue
    if (!tenantDayMap[clampedDay]) tenantDayMap[clampedDay] = []
    tenantDayMap[clampedDay].push({ tenant: t, status })
  }

  const hasNoRent = Object.values(tenantDayMap).some(list => list.some(e => e.status === 'noRent'))

  const daysInMonth = new Date(year, month, 0).getDate()
  const startDow = new Date(year, month - 1, 1).getDay()
  const cells = []
  for (let i = 0; i < startDow; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)

  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1
  const todayDate = now.getDate()

  if (loading) return <p className="p-4 md:p-6 text-sm text-gray-400">Loading...</p>

  return (
    <div className="p-4 md:p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 md:mb-6">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Calendar</h1>
          <p className="hidden md:block text-xs text-gray-400 mt-0.5">Rent due dates at a glance</p>
        </div>
        <div className="flex items-center gap-2">
          {!isCurrentMonth && (
            <button
              onClick={() => { setMonth(now.getMonth() + 1); setYear(now.getFullYear()) }}
              className="text-xs text-green-600 border border-gray-200 px-2.5 py-1.5 rounded-lg hover:bg-gray-50">
              Today
            </button>
          )}
          <button onClick={prevMonth} className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">‹</button>
          <span className="text-sm font-medium w-28 text-center">{MONTHS[month - 1]} {year}</span>
          <button onClick={nextMonth} className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">›</button>
        </div>
      </div>

      {tenants.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <CalendarDays size={36} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No active tenants yet.</p>
        </div>
      ) : (
        <>
          {/* Calendar grid */}
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
            {/* Day-of-week headers */}
            <div className="grid grid-cols-7 border-b border-gray-100 bg-gray-50">
              {DOW.map(d => (
                <div key={d} className="py-2 text-center text-xs font-medium text-gray-400">{d}</div>
              ))}
            </div>
            {/* Day cells */}
            <div className="grid grid-cols-7">
              {cells.map((day, i) => {
                const isToday = isCurrentMonth && day === todayDate
                const dayTenants = day ? (tenantDayMap[day] || []) : []
                const hasTenants = dayTenants.length > 0
                const isSelected = day !== null && selectedDay === day
                return (
                  <div
                    key={i}
                    className={`border-b border-r border-gray-100 min-h-[56px] md:min-h-[76px] p-1.5 md:p-2 transition-colors ${
                      hasTenants ? 'cursor-pointer hover:bg-gray-50' : ''
                    } ${isSelected ? 'bg-green-50 hover:bg-green-50' : ''}`}
                    onClick={() => hasTenants && setSelectedDay(isSelected ? null : day)}>
                    {day !== null && (
                      <>
                        <div className={`text-xs font-medium w-5 h-5 flex items-center justify-center rounded-full mx-auto md:mx-0 ${
                          isToday ? 'bg-green-600 text-white' : 'text-gray-700'
                        }`}>
                          {day}
                        </div>
                        {hasTenants && (
                          <div className="flex flex-wrap justify-center md:justify-start gap-0.5 mt-1">
                            {dayTenants.slice(0, 3).map(({ tenant, status }) => (
                              <span
                                key={tenant.id}
                                className={`block w-2 h-2 rounded-full flex-shrink-0 ${STATUS_DOT[status] || 'bg-gray-300'}`}
                              />
                            ))}
                            {dayTenants.length > 3 && (
                              <span className="text-xs leading-none text-gray-400">+{dayTenants.length - 3}</span>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 mt-3 px-1">
            {(hasNoRent ? [...LEGEND, NO_RENT_LEGEND] : LEGEND).map(([color, label]) => (
              <span key={label} className="flex items-center gap-1.5 text-xs text-gray-400">
                <span className={`w-2 h-2 rounded-full ${color} flex-shrink-0`} />
                {label}
              </span>
            ))}
            <span className="text-xs text-gray-400 hidden sm:inline">· Click a day to see details</span>
          </div>

          {/* Selected day detail panel */}
          {selectedDay !== null && tenantDayMap[selectedDay] && (
            <div className="bg-white border border-gray-200 rounded-xl mt-4 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 bg-gray-50">
                <span className="text-sm font-semibold text-gray-900">
                  {MONTHS[month - 1]} {selectedDay} — due dates
                </span>
                <button onClick={() => setSelectedDay(null)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
              </div>
              <div className="divide-y divide-gray-100">
                {tenantDayMap[selectedDay].map(({ tenant, status }) => (
                  <div key={tenant.id} className="flex items-center justify-between px-4 py-3 gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-gray-900 truncate">{tenant.name}</div>
                      <div className="text-xs text-gray-400 mt-0.5 truncate">
                        {tenant.properties?.address || '—'}{tenant.unit_label ? ` — ${tenant.unit_label}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <StatusBadge status={status} />
                      <button
                        onClick={() => navigate('/payments')}
                        className="text-xs text-green-600 hover:underline whitespace-nowrap">
                        View payments
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
