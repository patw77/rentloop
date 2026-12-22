import { describe, expect, it } from 'vitest'
import { resolveRenewalChain, sortByCreation } from './renewals'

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
