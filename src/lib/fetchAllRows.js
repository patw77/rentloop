export const PAGE_SIZE = 1000

export async function fetchAllRows(buildQuery, pageSize = PAGE_SIZE) {
  const rows = []
  for (;;) {
    const { data, error } = await buildQuery()
      .order('id', { ascending: true })
      .range(rows.length, rows.length + pageSize - 1)
    if (error) return { data: null, error }
    if (!data || data.length === 0) return { data: rows, error: null }
    rows.push(...data)
  }
}
