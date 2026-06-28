import { clampDueDay } from './dateHelpers'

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

export function buildMonthSummary(month, year, monthAllocs, rent, dueDay, tenancyStart = null, moveOutDate = null, lateFeeConfig = null) {
  const totalPaid = monthAllocs.reduce((s, a) => s + Number(a.amount_allocated), 0)
  const balance = rent - totalPaid
  const clampedDay = clampDueDay(year, month - 1, dueDay)
  const dueDate = new Date(year, month - 1, clampedDay)
  const now = new Date()
  const isFuture = new Date(year, month - 1, 1) > now

  let isBeforeTenancy = false
  if (tenancyStart) {
    const [sy, sm, sd] = tenancyStart.split('-').map(Number)
    const startDate = new Date(sy, sm - 1, sd)
    const lastDayOfMonth = new Date(year, month, 0)
    isBeforeTenancy = lastDayOfMonth < startDate
  }

  let isAfterMoveOut = false
  if (moveOutDate) {
    const moveOutYM = moveOutDate.slice(0, 7)
    const thisYM = `${year}-${String(month).padStart(2, '0')}`
    isAfterMoveOut = thisYM > moveOutYM
  }

  const lastPayDate = monthAllocs.length > 0
    ? new Date(
        [...monthAllocs].sort((a, b) =>
          new Date(b.payments?.date_received) - new Date(a.payments?.date_received)
        )[0].payments?.date_received
      )
    : null

  const notApplicable = isFuture || isBeforeTenancy || isAfterMoveOut

  let status = 'future'
  if (!notApplicable) {
    if (totalPaid >= rent) status = lastPayDate && lastPayDate > dueDate ? 'late' : 'paid'
    else if (totalPaid > 0) status = 'partial'
    else status = 'unpaid'
  }

  let lateFee = 0
  if (lateFeeConfig?.late_fee_enabled && !notApplicable && totalPaid < rent) {
    const graceDays = Number(lateFeeConfig.late_fee_grace_days || 0)
    const graceDate = new Date(dueDate)
    graceDate.setDate(graceDate.getDate() + graceDays)
    if (now > graceDate) {
      const amount = Number(lateFeeConfig.late_fee_amount || 0)
      lateFee = lateFeeConfig.late_fee_type === 'percentage'
        ? Math.round(rent * (amount / 100) * 100) / 100
        : amount
    }
  }

  return { month, year, totalPaid, balance, status, allocations: monthAllocs, isFuture: notApplicable, monthRent: rent, lateFee }
}
