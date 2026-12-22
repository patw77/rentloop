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

export function latestRenewal(renewals) {
  if (!renewals || renewals.length === 0) return null
  const ordered = sortByCreation(renewals)
  return ordered[ordered.length - 1]
}

function rentAmount(value) {
  return Number(value || 0)
}

function describeRent(value) {
  return rentAmount(value) > 0 ? `₱${rentAmount(value).toLocaleString()}` : 'no rent set'
}

export function planRenewalUndo(tenant, renewal) {
  const prevRentRecorded = renewal.prev_rent != null
  const rentChanged = renewal.new_rent != null && (!prevRentRecorded || rentAmount(renewal.new_rent) !== rentAmount(renewal.prev_rent))
  const restoresRent = rentChanged && prevRentRecorded
  const restore = { lease_start: renewal.prev_start ?? null, lease_end: renewal.prev_end ?? null }
  if (restoresRent) restore.rent = rentAmount(renewal.prev_rent) > 0 ? rentAmount(renewal.prev_rent) : null
  const editedSince = tenant.lease_start !== renewal.new_start
    || tenant.lease_end !== renewal.new_end
    || (restoresRent && rentAmount(tenant.rent) !== rentAmount(renewal.new_rent))
  return { restore, rentChanged, restoresRent, editedSince }
}

export function undoConfirmMessage(tenant, renewal) {
  const { restore, rentChanged, restoresRent, editedSince } = planRenewalUndo(tenant, renewal)
  const currentRent = rentAmount(tenant.rent) > 0 ? `at ${describeRent(tenant.rent)}` : 'blank (no rent set)'
  let rentLine
  if (restoresRent) {
    rentLine = restore.rent ? `The rent will go back to ${describeRent(restore.rent)}.` : 'The rent will go back to blank (no rent set).'
  } else if (rentChanged) {
    rentLine = `The previous rent was not recorded, so the rent stays ${currentRent}. Please check it.`
  } else {
    rentLine = rentAmount(tenant.rent) > 0
      ? `The rent stays at ${describeRent(tenant.rent)} (this renewal did not change it).`
      : 'The rent stays blank (this renewal did not change it).'
  }
  const lines = [
    `Undo the renewal for ${formatDate(renewal.new_start)} to ${formatDate(renewal.new_end)}?`,
    '',
    `The lease will go back to ${formatDate(restore.lease_start)} to ${formatDate(restore.lease_end)}.`,
    rentLine,
  ]
  if (editedSince) {
    const now = `${formatDate(tenant.lease_start)} to ${formatDate(tenant.lease_end)}${restoresRent ? `, ${describeRent(tenant.rent)}` : ''}`
    lines.push('', `The lease dates${restoresRent ? ' or rent' : ''} were changed after this renewal (now ${now}). Undoing replaces those changes.`)
  }
  lines.push('', 'Payments and allocations will not change.')
  return lines.join('\n')
}
