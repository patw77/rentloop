export const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']
export const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

export function formatDate(d) {
  if (!d) return '—'
  const [y, m, day] = d.split('-')
  return `${MONTHS[Number(m) - 1]} ${Number(day)}, ${y}`
}

export function toISODate(d) {
  return d.toISOString().slice(0, 10)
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
