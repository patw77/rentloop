import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildAllocationSummary,
  buildMonthSummary,
  computeAllTimeBalance,
  countsTowardOutstanding,
  getDaysOverdue,
  getRentForMonth,
  resolveTenancyStart,
} from './paymentStatus'

const pad = n => String(n).padStart(2, '0')

function paidMonths(year, months, amount = 8000) {
  return months.map(month => ({
    payment_id: `p-${year}-${month}`,
    year,
    month,
    amount_allocated: amount,
    payments: { date_received: `${year}-${pad(month)}-05` },
  }))
}

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i)

const baseTenant = { rent: 8000, due_day: 8, lease_start: '2026-01-01', lease_end: '2026-12-31', move_in: null, move_out_date: null }
const baseAllocations = paidMonths(2026, range(1, 9))

function renewed(newRent = null) {
  return {
    tenant: { ...baseTenant, lease_start: '2027-01-01', lease_end: '2027-12-31', rent: newRent ?? 8000 },
    renewals: [{ prev_start: '2026-01-01', prev_end: '2026-12-31', new_start: '2027-01-01', new_end: '2027-12-31', new_rent: newRent, prev_rent: 8000 }],
  }
}

function setToday(y, m, d) {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(y, m - 1, d, 12, 0, 0))
}

afterEach(() => { vi.useRealTimers() })

describe('timezone', () => {
  it('runs in Asia/Manila', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Asia/Manila')
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(-480)
  })
})

describe('resolveTenancyStart', () => {
  it('uses lease start, then move-in, when there are no renewals', () => {
    expect(resolveTenancyStart({ lease_start: '2026-03-01', move_in: '2026-02-15' }, [])).toBe('2026-03-01')
    expect(resolveTenancyStart({ lease_start: null, move_in: '2026-02-15' }, undefined)).toBe('2026-02-15')
    expect(resolveTenancyStart({ lease_start: null, move_in: null }, [])).toBeNull()
  })

  it('uses the previous start of the earliest renewal', () => {
    const renewals = [
      { new_start: '2028-01-01', prev_start: '2027-01-01' },
      { new_start: '2027-01-01', prev_start: '2026-01-01' },
    ]
    expect(resolveTenancyStart({ lease_start: '2028-01-01', move_in: '2025-12-15' }, renewals)).toBe('2026-01-01')
  })

  it('falls back to move-in when the earliest renewal has no previous start', () => {
    const renewals = [{ new_start: '2027-01-01', prev_start: null }]
    expect(resolveTenancyStart({ lease_start: '2027-01-01', move_in: '2026-01-10' }, renewals)).toBe('2026-01-10')
    expect(resolveTenancyStart({ lease_start: '2027-01-01', move_in: null }, renewals)).toBeNull()
  })
})

describe('computeAllTimeBalance', () => {
  it('counts every unpaid month that is past its due date', () => {
    setToday(2026, 12, 23)
    const r = computeAllTimeBalance({ tenant: baseTenant, renewals: [], allocations: baseAllocations })
    expect(r.total).toBe(24000)
    expect(r.months.map(m => m.month)).toEqual([10, 11, 12])
  })

  it('keeps unpaid months after a lease renewal that starts later', () => {
    setToday(2026, 12, 23)
    const { tenant, renewals } = renewed()
    const r = computeAllTimeBalance({ tenant, renewals, allocations: baseAllocations })
    expect(r.total).toBe(24000)
  })

  it('keeps prior-year debt in January and skips a month not yet due', () => {
    setToday(2027, 1, 5)
    const r = computeAllTimeBalance({ tenant: baseTenant, renewals: [], allocations: baseAllocations })
    expect(r.total).toBe(24000)
    expect(r.months.some(m => m.year === 2027)).toBe(false)
  })

  it('uses the previous rent before a renewal and the new rent after it', () => {
    setToday(2027, 1, 10)
    const { tenant, renewals } = renewed(9000)
    const r = computeAllTimeBalance({ tenant, renewals, allocations: baseAllocations })
    expect(r.total).toBe(33000)
    expect(r.months.map(m => [m.year, m.month, m.balance])).toEqual([
      [2026, 10, 8000], [2026, 11, 8000], [2026, 12, 8000], [2027, 1, 9000],
    ])
  })

  it('stops counting after the move-out month', () => {
    setToday(2026, 12, 23)
    const r = computeAllTimeBalance({ tenant: { ...baseTenant, move_out_date: '2026-10-31' }, renewals: [], allocations: baseAllocations })
    expect(r.total).toBe(8000)
  })

  it('ignores months before the first tracked year', () => {
    setToday(2026, 12, 23)
    const allocations = [...paidMonths(2025, range(1, 12)), ...baseAllocations]
    const r = computeAllTimeBalance({ tenant: { ...baseTenant, lease_start: '2022-01-01' }, renewals: [], allocations })
    expect(r.total).toBe(24000)
    expect(r.from.getFullYear()).toBe(2025)
    expect(r.from.getMonth()).toBe(0)
  })

  it('treats months before lease start as not applicable when move-in is earlier', () => {
    setToday(2026, 12, 23)
    const tenant = { ...baseTenant, move_in: '2026-02-15', lease_start: '2026-03-01' }
    const start = resolveTenancyStart(tenant, [])
    expect(start).toBe('2026-03-01')
    const feb = buildMonthSummary(2, 2026, [], 8000, 8, start)
    expect(feb.notApplicable).toBe(true)
    const r = computeAllTimeBalance({ tenant, renewals: [], allocations: baseAllocations })
    expect(r.months.some(m => m.year === 2026 && m.month <= 2)).toBe(false)
    expect(r.total).toBe(24000)
  })

  it('counts the remaining balance of a partly paid month', () => {
    setToday(2026, 12, 23)
    const allocations = [...baseAllocations, ...paidMonths(2026, [10], 5000)]
    const r = computeAllTimeBalance({ tenant: baseTenant, renewals: [], allocations })
    expect(r.total).toBe(19000)
    expect(r.months).toHaveLength(3)
    expect(r.months[0].status).toBe('partial')
  })

  it('treats a missing due day as day 8', () => {
    setToday(2026, 12, 5)
    const r = computeAllTimeBalance({ tenant: { ...baseTenant, due_day: null }, renewals: [], allocations: baseAllocations })
    expect(r.total).toBe(16000)
  })
})

describe('buildAllocationSummary', () => {
  it('sorts each payment list by year, then month', () => {
    const rows = [
      { payment_id: 'a', year: 2026, month: 3, amount_allocated: '100' },
      { payment_id: 'b', year: 2026, month: 1, amount_allocated: 50 },
      { payment_id: 'a', year: 2025, month: 12, amount_allocated: 200 },
      { payment_id: 'a', year: 2026, month: 1, amount_allocated: 300 },
      { payment_id: 'a', year: 2025, month: 2, amount_allocated: 400 },
    ]
    const summary = buildAllocationSummary(rows)
    expect(summary.a.map(x => [x.year, x.month])).toEqual([[2025, 2], [2025, 12], [2026, 1], [2026, 3]])
    expect(summary.a[3].amount).toBe(100)
    expect(summary.b).toEqual([{ year: 2026, month: 1, amount: 50 }])
  })
})

describe('getDaysOverdue', () => {
  const summaryFor = (month, allocations, rent = 8000) => buildMonthSummary(month, 2026, allocations, rent, 8, '2026-01-01')
  const payment = (month, amount, date) => ({ amount_allocated: amount, payments: { date_received: date } })

  it('counts only unpaid and partial months past their due date', () => {
    setToday(2026, 12, 23)
    const late = summaryFor(3, [payment(3, 8000, '2026-03-20')])
    const paid = summaryFor(4, [payment(4, 8000, '2026-04-02')])
    const partial = summaryFor(5, [payment(5, 3000, '2026-05-02')])
    const unpaid = summaryFor(6, [])
    expect(late.status).toBe('late')
    expect(getDaysOverdue(late)).toBe(0)
    expect(getDaysOverdue(paid)).toBe(0)
    expect(getDaysOverdue(partial)).toBe(Math.floor((new Date() - new Date(2026, 4, 8)) / 86400000))
    expect(getDaysOverdue(unpaid)).toBe(Math.floor((new Date() - new Date(2026, 5, 8)) / 86400000))
  })

  it('does not count a month that is due today or not yet due', () => {
    setToday(2026, 12, 8)
    expect(summaryFor(12, []).status).toBe('due')
    expect(getDaysOverdue(summaryFor(12, []))).toBe(0)
    expect(getDaysOverdue(summaryFor(12, [payment(12, 3000, '2026-12-01')]))).toBe(0)
  })

  it('counts 3 overdue months for 9 late, 1 partial and 2 unpaid', () => {
    setToday(2026, 12, 23)
    const months = range(1, 12).map(month => {
      if (month <= 9) return summaryFor(month, [payment(month, 8000, `2026-${pad(month)}-20`)])
      if (month === 10) return summaryFor(month, [payment(month, 3000, '2026-10-05')])
      return summaryFor(month, [])
    })
    expect(months.filter(m => m.status === 'late')).toHaveLength(9)
    expect(months.filter(m => getDaysOverdue(m) > 0)).toHaveLength(3)
  })
})

describe('months without rent', () => {
  const payment = (amount, date) => ({ amount_allocated: amount, payments: { date_received: date } })

  it('marks an applicable month with no rent as no rent set', () => {
    setToday(2026, 12, 23)
    const s = buildMonthSummary(6, 2026, [], 0, 8, '2026-01-01', null, { late_fee_enabled: true, late_fee_type: 'fixed', late_fee_amount: 500, late_fee_grace_days: 0 })
    expect(s.status).toBe('noRent')
    expect(s.lateFee).toBe(0)
    expect(countsTowardOutstanding(s)).toBe(false)
    expect(getDaysOverdue(s)).toBe(0)
  })

  it('keeps payments as collected without marking the month paid', () => {
    setToday(2026, 12, 23)
    const s = buildMonthSummary(6, 2026, [payment(5000, '2026-06-20')], 0, 8, '2026-01-01')
    expect(s.status).toBe('noRent')
    expect(s.totalPaid).toBe(5000)
  })

  it('keeps future, advance and out-of-term months unchanged', () => {
    setToday(2026, 12, 23)
    expect(buildMonthSummary(1, 2027, [], 0, 8, '2026-01-01').status).toBe('future')
    expect(buildMonthSummary(1, 2027, [payment(5000, '2026-12-20')], 0, 8, '2026-01-01').status).toBe('advance')
    expect(buildMonthSummary(1, 2026, [payment(5000, '2026-01-20')], 0, 8, '2026-03-01').status).toBe('outOfTerm')
    expect(buildMonthSummary(12, 2026, [payment(5000, '2026-12-20')], 0, 8, '2026-01-01', '2026-11-30').status).toBe('outOfTerm')
  })

  it('reports no rent set when no month since the tenancy start has rent', () => {
    setToday(2026, 12, 23)
    const r = computeAllTimeBalance({ tenant: { ...baseTenant, rent: null }, renewals: [], allocations: [] })
    expect(r.total).toBe(0)
    expect(r.months).toEqual([])
    expect(r.noRentSet).toBe(true)
  })

  it('does not report no rent set for a tenant with rent', () => {
    setToday(2026, 12, 23)
    const r = computeAllTimeBalance({ tenant: baseTenant, renewals: [], allocations: baseAllocations })
    expect(r.noRentSet).toBe(false)
  })

  it('bills only from a renewal that sets rent on a tenant who had none', () => {
    setToday(2026, 12, 23)
    const tenant = { ...baseTenant, rent: 8000, lease_start: '2026-07-01', lease_end: '2027-06-30' }
    const renewals = [{ prev_start: '2026-01-01', prev_end: '2026-06-30', new_start: '2026-07-01', new_end: '2027-06-30', new_rent: 8000, prev_rent: 0 }]
    const r = computeAllTimeBalance({ tenant, renewals, allocations: [] })
    expect(r.total).toBe(48000)
    expect(r.months.map(m => m.month)).toEqual([7, 8, 9, 10, 11, 12])
    expect(r.noRentSet).toBe(false)
  })
})

describe('corrected renewals', () => {
  const tenantWithoutRent = { rent: 8000, due_day: 8, move_in: null, move_out_date: null, lease_start: '2026-07-01', lease_end: '2027-06-30' }
  const firstRenewal = {
    created_at: '2026-12-01T03:00:00+00:00', prev_start: '2025-11-01', prev_end: '2026-10-31',
    new_start: '2027-01-01', new_end: '2027-12-31', prev_rent: 0, new_rent: 8000,
  }
  const correction = {
    created_at: '2026-12-20T03:00:00+00:00', prev_start: '2027-01-01', prev_end: '2027-12-31',
    new_start: '2026-07-01', new_end: '2027-06-30', prev_rent: 8000, new_rent: 8000,
  }

  it('keeps the original start and rent when a later renewal corrects an earlier one', () => {
    setToday(2026, 12, 23)
    const renewals = [correction, firstRenewal]
    expect(resolveTenancyStart(tenantWithoutRent, renewals)).toBe('2025-11-01')
    expect(getRentForMonth(renewals, tenantWithoutRent, 2026, 6)).toBe(0)
    expect(getRentForMonth(renewals, tenantWithoutRent, 2026, 7)).toBe(8000)
    expect(getRentForMonth(renewals, tenantWithoutRent, 2027, 1)).toBe(8000)
    const r = computeAllTimeBalance({ tenant: tenantWithoutRent, renewals, allocations: [] })
    expect(r.total).toBe(48000)
  })

  it('keeps the same rent when the correction leaves the rent blank', () => {
    setToday(2026, 12, 23)
    const renewals = [firstRenewal, { ...correction, new_rent: null }]
    const r = computeAllTimeBalance({ tenant: tenantWithoutRent, renewals, allocations: [] })
    expect(r.total).toBe(48000)
  })

  it('gives the same figures for renewals entered in order, with or without created dates', () => {
    const tenant = { rent: 8000, lease_start: '2027-01-01', move_in: null }
    const inOrder = [
      { created_at: '2025-12-15T03:00:00+00:00', prev_start: '2025-01-01', new_start: '2026-01-01', prev_rent: 7000, new_rent: 8000 },
      { created_at: '2026-12-15T03:00:00+00:00', prev_start: '2026-01-01', new_start: '2027-01-01', prev_rent: 8000, new_rent: null },
    ]
    const undated = inOrder.map(r => ({ ...r, created_at: null })).reverse()
    for (const renewals of [inOrder, undated]) {
      expect(resolveTenancyStart(tenant, renewals)).toBe('2025-01-01')
      expect(getRentForMonth(renewals, tenant, 2025, 6)).toBe(7000)
      expect(getRentForMonth(renewals, tenant, 2026, 6)).toBe(8000)
      expect(getRentForMonth(renewals, tenant, 2027, 6)).toBe(8000)
    }
  })
})
