import { describe, expect, it } from 'vitest'
import { formatTimestampDate, nextDay } from './dateHelpers'

describe('nextDay', () => {
  it('rolls over to the next month and year', () => {
    expect(nextDay('2026-12-31')).toBe('2027-01-01')
    expect(nextDay('2027-02-28')).toBe('2027-03-01')
  })

  it('lands on February 29 in a leap year', () => {
    expect(nextDay('2028-02-28')).toBe('2028-02-29')
  })

  it('returns an empty string when there is no valid date', () => {
    expect(nextDay(null)).toBe('')
    expect(nextDay('')).toBe('')
    expect(nextDay('not-a-date')).toBe('')
  })
})

describe('formatTimestampDate', () => {
  it('shows the local date of a UTC timestamp', () => {
    expect(formatTimestampDate('2026-12-22T17:30:00+00:00')).toBe('2026-12-23')
    expect(formatTimestampDate('2026-12-22T15:59:59.123456+00:00')).toBe('2026-12-22')
  })

  it('returns an empty string when there is no valid timestamp', () => {
    expect(formatTimestampDate(null)).toBe('')
    expect(formatTimestampDate('not-a-date')).toBe('')
  })
})
