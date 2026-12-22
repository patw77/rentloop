export const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']
export const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

export function formatDate(d) {
  if (!d) return '—'
  const [y, m, day] = d.split('-')
  return `${MONTHS[Number(m) - 1]} ${Number(day)}, ${y}`
}

// Date-only strings parse as UTC midnight through new Date(), skewing comparisons against local Dates.
export function parseLocalDate(value) {
  if (!value) return null
  const [y, m, d] = String(value).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d)
}

export function toISODate(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function formatTimestampDate(value) {
  if (!value) return ''
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : toISODate(d)
}

export function nextDay(value) {
  const d = parseLocalDate(value)
  if (!d) return ''
  d.setDate(d.getDate() + 1)
  return toISODate(d)
}

export function addMonths(value, months) {
  const d = parseLocalDate(value)
  if (!d) return ''
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(d.getDate(), lastDay))
  return toISODate(target)
}

export function clampDueDay(year, monthIndex, dueDay) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  return Math.min(dueDay, daysInMonth)
}

export function getMonthsInRange(startDate, endDate) {
  const months = []
  let d = new Date(startDate.getFullYear(), startDate.getMonth(), 1)
  const end = new Date(endDate.getFullYear(), endDate.getMonth(), 1)
  while (d <= end) {
    months.push({ year: d.getFullYear(), month: d.getMonth() + 1 })
    d.setMonth(d.getMonth() + 1)
  }
  return months
}
