import { describe, expect, it } from 'vitest'
import { checkLeaseDates, checkRenewalDates, renewalWarningMessage, resolveRenewalChain, sortByCreation } from './renewals'

const renewal = (newStart, createdAt, extra = {}) => ({ new_start: newStart, created_at: createdAt, ...extra })

describe('sortByCreation', () => {
  it('orders renewals by when they were created', () => {
    const list = [
      renewal('2026-07-01', '2026-12-20T03:00:00+00:00'),
      renewal('2027-01-01', '2026-12-01T03:00:00+00:00'),
    ]
    expect(sortByCreation(list).map(r => r.new_start)).toEqual(['2027-01-01', '2026-07-01'])
  })

  it('falls back to start order when any created date is missing', () => {
    const list = [
      renewal('2027-01-01', '2026-12-01T03:00:00+00:00'),
      renewal('2026-07-01', null),
    ]
    expect(sortByCreation(list).map(r => r.new_start)).toEqual(['2026-07-01', '2027-01-01'])
  })
})

describe('resolveRenewalChain', () => {
  it('keeps every renewal when they were entered in order', () => {
    const list = [
      renewal('2026-01-01', '2025-12-15T03:00:00+00:00', { new_rent: 8000 }),
      renewal('2027-01-01', '2026-12-15T03:00:00+00:00', { new_rent: null }),
    ]
    const { first, active } = resolveRenewalChain(list)
    expect(first.new_start).toBe('2026-01-01')
    expect(active.map(e => [e.start, e.rent])).toEqual([['2026-01-01', 8000], ['2027-01-01', null]])
  })

  it('lets a later renewal that starts earlier replace the one it corrects', () => {
    const list = [
      renewal('2027-01-01', '2026-12-01T03:00:00+00:00', { new_rent: 8000, prev_rent: 0 }),
      renewal('2026-07-01', '2026-12-20T03:00:00+00:00', { new_rent: 9000, prev_rent: 8000 }),
    ]
    const { first, active } = resolveRenewalChain(list)
    expect(first.new_start).toBe('2027-01-01')
    expect(active.map(e => [e.start, e.rent])).toEqual([['2026-07-01', 9000]])
  })

  it('lets a later renewal with the same start replace the earlier one', () => {
    const list = [
      renewal('2027-01-01', '2026-12-01T03:00:00+00:00', { new_rent: 8000 }),
      renewal('2027-01-01', '2026-12-02T03:00:00+00:00', { new_rent: 8500 }),
    ]
    expect(resolveRenewalChain(list).active.map(e => e.rent)).toEqual([8500])
  })

  it('uses the previous rent when a correction leaves the rent blank', () => {
    const list = [
      renewal('2027-01-01', '2026-12-01T03:00:00+00:00', { new_rent: 8000, prev_rent: 0 }),
      renewal('2026-07-01', '2026-12-20T03:00:00+00:00', { new_rent: null, prev_rent: 8000 }),
    ]
    expect(resolveRenewalChain(list).active.map(e => e.rent)).toEqual([8000])
  })

  it('keeps a blank rent blank when the renewal replaces nothing', () => {
    const list = [renewal('2027-01-01', '2026-12-01T03:00:00+00:00', { new_rent: null, prev_rent: 7000 })]
    expect(resolveRenewalChain(list).active.map(e => e.rent)).toEqual([null])
  })
})

describe('checkLeaseDates', () => {
  it('blocks a lease end before the lease start', () => {
    expect(checkLeaseDates('2026-03-01', '2026-01-01')).toBe('The lease end (January 1, 2026) is before the lease start (March 1, 2026).')
  })

  it('allows the same day or a missing date', () => {
    expect(checkLeaseDates('2026-03-01', '2026-03-01')).toBeNull()
    expect(checkLeaseDates('', '2026-01-01')).toBeNull()
    expect(checkLeaseDates('2026-03-01', null)).toBeNull()
  })
})

describe('checkRenewalDates', () => {
  const current = { currentStart: '2026-01-01', currentEnd: '2026-12-31' }
  const check = (newStart, newEnd, base = current) => checkRenewalDates({ ...base, newStart, newEnd })

  it('accepts a one-year renewal starting the day after the lease ends', () => {
    expect(check('2027-01-01', '2027-12-31')).toEqual({ errors: [], warnings: [] })
  })

  it('blocks a new end before the new start', () => {
    const { errors, warnings } = check('2027-12-31', '2027-01-01')
    expect(errors).toEqual(['The new lease end (January 1, 2027) is before the new lease start (December 31, 2027).'])
    expect(warnings).toEqual([])
  })

  it('warns when the new start is not the day after the current end', () => {
    expect(check('2027-02-01', '2028-01-31').warnings).toEqual([
      'The new lease starts on February 1, 2027, but the current lease ends on December 31, 2026. The day after is January 1, 2027.',
    ])
  })

  it('warns when the new start is on or before the current start', () => {
    expect(check('2026-01-01', '2026-12-31').warnings).toContain(
      'The new lease starts on January 1, 2026, which is on or before the current lease start (January 1, 2026).',
    )
  })

  it('warns about leases shorter than 1 month or longer than 3 years', () => {
    expect(check('2027-01-01', '2027-01-30').warnings).toEqual(['The new lease is shorter than 1 month (January 1, 2027 to January 30, 2027).'])
    expect(check('2027-01-01', '2027-01-31').warnings).toEqual([])
    expect(check('2027-01-01', '2029-12-31').warnings).toEqual([])
    expect(check('2027-01-01', '2030-01-01').warnings).toEqual(['The new lease is longer than 3 years (January 1, 2027 to January 1, 2030).'])
  })

  it('lists every reason together', () => {
    expect(check('2025-12-01', '2025-12-10').warnings).toHaveLength(3)
  })

  it('skips comparisons with a missing current date', () => {
    expect(check('2027-02-01', '2028-01-31', { currentStart: null, currentEnd: null }).warnings).toEqual([])
  })

  it('does nothing until both new dates are filled in', () => {
    expect(check('', '2027-12-31')).toEqual({ errors: [], warnings: [] })
  })
})

describe('renewalWarningMessage', () => {
  it('lists every warning in one message', () => {
    expect(renewalWarningMessage(['First.', 'Second.'])).toBe(
      'Please check the renewal dates:\n\n- First.\n- Second.\n\nSave this renewal anyway?',
    )
  })
})
