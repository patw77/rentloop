import { describe, expect, it } from 'vitest'
import { fetchAllRows } from './fetchAllRows'

function fakeTable(rows, { serverLimit = Infinity, failAtOffset = null } = {}) {
  const calls = []
  const buildQuery = () => ({
    order() { return this },
    range(from, to) {
      calls.push([from, to])
      if (failAtOffset !== null && from >= failAtOffset) {
        return Promise.resolve({ data: null, error: { message: 'boom' } })
      }
      const end = Math.min(to + 1, from + serverLimit)
      return Promise.resolve({ data: rows.slice(from, end), error: null })
    },
  })
  return { buildQuery, calls }
}

const rows = Array.from({ length: 7 }, (_, i) => ({ id: i + 1 }))

describe('fetchAllRows', () => {
  it('keeps going past short pages when the server limit is below the page size', async () => {
    const { buildQuery, calls } = fakeTable(rows, { serverLimit: 3 })
    const { data, error } = await fetchAllRows(buildQuery, 1000)
    expect(error).toBeNull()
    expect(data.map(r => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(calls.map(c => c[0])).toEqual([0, 3, 6, 7])
  })

  it('stops on an empty page', async () => {
    const { buildQuery, calls } = fakeTable([])
    const { data, error } = await fetchAllRows(buildQuery)
    expect(error).toBeNull()
    expect(data).toEqual([])
    expect(calls).toHaveLength(1)
  })

  it('returns an error and no partial data when any page fails', async () => {
    const { buildQuery } = fakeTable(rows, { serverLimit: 3, failAtOffset: 3 })
    const { data, error } = await fetchAllRows(buildQuery, 1000)
    expect(data).toBeNull()
    expect(error).toEqual({ message: 'boom' })
  })
})
