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
