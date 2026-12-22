import { clampDueDay, getMonthsInRange, parseLocalDate } from './dateHelpers'

export const FIRST_TRACKED_YEAR = 2025
export const DEFAULT_DUE_DAY = 8

export function getRentForMonth(renewals, rentSrc, year, month) {
  if (!renewals || renewals.length === 0) return Number(rentSrc?.rent || 0)
  const sorted = [...renewals].sort((a, b) => a.new_start.localeCompare(b.new_start))
  const firstDay = `${year}-${String(month).padStart(2, '0')}-01`
  let appIndex = -1
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].new_start <= firstDay) appIndex = i
  }
  if (appIndex === -1) {
    return Number(sorted[0].prev_rent ?? rentSrc?.rent ?? 0)
  }
  for (let i = appIndex; i >= 0; i--) {
    if (sorted[i].new_rent != null) return Number(sorted[i].new_rent)
  }
  return Number(sorted[0].prev_rent ?? rentSrc?.rent ?? 0)
}

export function resolveTenancyStart(tenant, renewals) {
  if (!renewals || renewals.length === 0) return tenant.lease_start || tenant.move_in || null
  const earliest = [...renewals].sort((a, b) => a.new_start.localeCompare(b.new_start))[0]
  return earliest.prev_start || tenant.move_in || null
}

export function resolveMoveOutDate(tenant) {
  return tenant?.move_out_date ?? null
}

export function countsTowardOutstanding(summary) {
  return !summary.notApplicable && summary.status !== 'due' && summary.status !== 'noRent'
}

export function getDaysOverdue(summary, now = new Date()) {
  if (summary.status !== 'unpaid' && summary.status !== 'partial') return 0
  if (now <= summary.dueDate) return 0
  return Math.floor((now - summary.dueDate) / (1000 * 60 * 60 * 24))
}

export function buildMonthSummary(month, year, monthAllocs, rent, dueDay, tenancyStart = null, moveOutDate = null, lateFeeConfig = null) {
  const totalPaid = monthAllocs.reduce((s, a) => s + Number(a.amount_allocated), 0)
  const balance = rent - totalPaid
  const clampedDay = clampDueDay(year, month - 1, dueDay)
  const dueDate = new Date(year, month - 1, clampedDay)
  // Rent stays on time for the whole of the due day, so "overdue" starts at midnight after it.
  const dueEnd = new Date(year, month - 1, clampedDay, 23, 59, 59, 999)
  const now = new Date()
  const isFuture = new Date(year, month - 1, 1) > now

  let isBeforeTenancy = false
  if (tenancyStart) {
    const lastDayOfMonth = new Date(year, month, 0)
    isBeforeTenancy = lastDayOfMonth < parseLocalDate(tenancyStart)
  }

  // Compared by month, so the move-out month itself stays billable in full.
  let isAfterMoveOut = false
  if (moveOutDate) {
    const moveOutYM = moveOutDate.slice(0, 7)
    const thisYM = `${year}-${String(month).padStart(2, '0')}`
    isAfterMoveOut = thisYM > moveOutYM
  }

  const lastReceived = monthAllocs
    .map(a => a.payments?.date_received)
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a))[0]
  const lastPayDate = parseLocalDate(lastReceived)

  const notApplicable = isFuture || isBeforeTenancy || isAfterMoveOut

  let status = 'future'
  if (!notApplicable) {
    if (!(rent > 0)) status = 'noRent'
    else if (totalPaid >= rent) status = lastPayDate && lastPayDate > dueDate ? 'late' : 'paid'
    else if (totalPaid > 0) status = 'partial'
    else status = now <= dueEnd ? 'due' : 'unpaid'
  } else if (totalPaid > 0) {
    status = isFuture && !isBeforeTenancy && !isAfterMoveOut ? 'advance' : 'outOfTerm'
  }

  let lateFee = 0
  if (lateFeeConfig?.late_fee_enabled && !notApplicable && totalPaid < rent) {
    const graceDays = Number(lateFeeConfig.late_fee_grace_days || 0)
    const graceDate = new Date(dueEnd)
    graceDate.setDate(graceDate.getDate() + graceDays)
    if (now > graceDate) {
      const amount = Number(lateFeeConfig.late_fee_amount || 0)
      lateFee = lateFeeConfig.late_fee_type === 'percentage'
        ? Math.round(rent * (amount / 100) * 100) / 100
        : amount
    }
  }

  return {
    month, year, totalPaid, balance, status, allocations: monthAllocs, monthRent: rent, lateFee, dueDate,
    isFuture, isBeforeTenancy, isAfterMoveOut, notApplicable,
  }
}

export function computeAllTimeBalance({ tenant, renewals, allocations }) {
  const dueDay = Number(tenant.due_day || DEFAULT_DUE_DAY)
  const tenancyStart = resolveTenancyStart(tenant, renewals)
  const moveOutDate = resolveMoveOutDate(tenant)
  const floor = new Date(FIRST_TRACKED_YEAR, 0, 1)
  const start = parseLocalDate(tenancyStart)
  const from = start && start > floor ? new Date(start.getFullYear(), start.getMonth(), 1) : floor

  const allocsByMonth = {}
  for (const a of allocations) {
    const key = `${a.year}-${a.month}`
    if (!allocsByMonth[key]) allocsByMonth[key] = []
    allocsByMonth[key].push(a)
  }

  let total = 0
  let applicableCount = 0
  let noRentCount = 0
  const months = []
  for (const { year, month } of getMonthsInRange(from, new Date())) {
    const rent = getRentForMonth(renewals, tenant, year, month)
    const s = buildMonthSummary(month, year, allocsByMonth[`${year}-${month}`] || [], rent, dueDay, tenancyStart, moveOutDate)
    if (!s.notApplicable) applicableCount++
    if (s.status === 'noRent') noRentCount++
    if (countsTowardOutstanding(s) && s.balance > 0) {
      total += s.balance
      months.push(s)
    }
  }
  return { total, months, from, noRentSet: applicableCount > 0 && noRentCount === applicableCount }
}

export function buildAllocationSummary(allocations) {
  const byPayment = {}
  for (const a of allocations) {
    if (!byPayment[a.payment_id]) byPayment[a.payment_id] = []
    byPayment[a.payment_id].push({ month: a.month, year: a.year, amount: Number(a.amount_allocated) })
  }
  for (const list of Object.values(byPayment)) {
    list.sort((a, b) => a.year - b.year || a.month - b.month)
  }
  return byPayment
}
