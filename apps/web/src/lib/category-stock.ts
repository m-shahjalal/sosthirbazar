export interface CategoryStock {
  name: string
  stockValue: number
}

/** Largest `limit` categories by stock value, the rest summed into one trailing "others" row (only when there is a rest). */
export function topCategories(rows: CategoryStock[], othersLabel: string, limit = 10): CategoryStock[] {
  const sorted = [...rows].sort((a, b) => b.stockValue - a.stockValue)
  if (sorted.length <= limit) return sorted
  const rest = sorted.slice(limit)
  return [...sorted.slice(0, limit), { name: othersLabel, stockValue: rest.reduce((sum, row) => sum + row.stockValue, 0) }]
}
