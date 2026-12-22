import { addMonths, formatDate, nextDay } from './dateHelpers'

export function sortByCreation(renewals) {
  const byCreation = renewals.every(r => r.created_at)
  return [...renewals].sort((a, b) => byCreation
    ? (Date.parse(a.created_at) - Date.parse(b.created_at)) || a.new_start.localeCompare(b.new_start)
    : a.new_start.localeCompare(b.new_start))
}

export function resolveRenewalChain(renewals) {
  const ordered = sortByCreation(renewals)
  const active = []
  for (const renewal of ordered) {
    let replaced = false
    while (active.length > 0 && active[active.length - 1].renewal.new_start >= renewal.new_start) {
      active.pop()
      replaced = true
    }
    const rent = renewal.new_rent != null ? renewal.new_rent : replaced ? renewal.prev_rent : null
    active.push({ renewal, start: renewal.new_start, rent: rent != null ? Number(rent) : null })
  }
  return { first: ordered[0], active }
}

export function checkLeaseDates(start, end) {
  if (!start || !end || end >= start) return null
  return `The lease end (${formatDate(end)}) is before the lease start (${formatDate(start)}).`
}

export function checkRenewalDates({ currentStart, currentEnd, newStart, newEnd }) {
  const errors = []
  const warnings = []
  if (!newStart || !newEnd) return { errors, warnings }
  if (newEnd < newStart) {
    errors.push(`The new lease end (${formatDate(newEnd)}) is before the new lease start (${formatDate(newStart)}).`)
    return { errors, warnings }
  }
  if (currentEnd && newStart !== nextDay(currentEnd)) {
    warnings.push(`The new lease starts on ${formatDate(newStart)}, but the current lease ends on ${formatDate(currentEnd)}. The day after is ${formatDate(nextDay(currentEnd))}.`)
  }
  if (currentStart && newStart <= currentStart) {
    warnings.push(`The new lease starts on ${formatDate(newStart)}, which is on or before the current lease start (${formatDate(currentStart)}).`)
  }
  const dayAfterEnd = nextDay(newEnd)
  if (dayAfterEnd < addMonths(newStart, 1)) {
    warnings.push(`The new lease is shorter than 1 month (${formatDate(newStart)} to ${formatDate(newEnd)}).`)
  }
  if (dayAfterEnd > addMonths(newStart, 36)) {
    warnings.push(`The new lease is longer than 3 years (${formatDate(newStart)} to ${formatDate(newEnd)}).`)
  }
  return { errors, warnings }
}

export function renewalWarningMessage(warnings) {
  return `Please check the renewal dates:\n\n${warnings.map(w => `- ${w}`).join('\n')}\n\nSave this renewal anyway?`
}
