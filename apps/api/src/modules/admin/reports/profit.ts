import { discountShares, returnedValue, type SoldLine } from "../orders/return-money"

/** One order line as the profit report reads it (paisa), with what was returned of it. */
export interface ProfitLine extends SoldLine {
  orderId: string
  productId: string | null
  productName: string
  categoryId: string | null
  categoryName: string | null
  /** Cost per item at the time of the sale; null when unknown. */
  unitCost: number | null
  /** Units returned to the shelf: their cost leaves the books with their revenue. */
  restocked: number
  /** Units returned damaged: the revenue is refunded, the cost stays (a loss). */
  damaged: number
  day: string
}

export interface ProfitRow {
  key: string
  label: string
  orders: number
  revenue: number
  cost: number
  profit: number
}

/**
 * Gross profit of delivered orders (derived, nothing is stored). Per line: revenue is price times quantity less the
 * line's share of the order discount, less what was returned (price less its discount share); cost is the snapshotted
 * unit cost times the units not restocked. An order with any line without a cost snapshot is left out of the totals
 * and counted in `unknownCostOrders`, so the margin is never computed on partial cost.
 */
export function computeProfit(lines: readonly ProfitLine[], discountByOrder: ReadonlyMap<string, number>, groupBy: "day" | "product" | "category") {
  const byOrder = new Map<string, ProfitLine[]>()
  for (const line of lines) byOrder.set(line.orderId, [...(byOrder.get(line.orderId) ?? []), line])
  const rows = new Map<string, ProfitRow & { orderIds: Set<string> }>()
  const total = { revenue: 0, cost: 0, orders: new Set<string>() }
  const unknown = new Set<string>()
  for (const [orderId, orderLines] of byOrder) {
    if (orderLines.some((line) => line.unitCost === null)) {
      unknown.add(orderId)
      continue
    }
    const shares = discountShares(orderLines, discountByOrder.get(orderId) ?? 0)
    for (const line of orderLines) {
      const share = shares.get(line.id) ?? 0
      const returned = line.restocked + line.damaged
      const revenue = line.quantity * line.unitPrice - share - returnedValue(line, share, returned)
      const cost = (line.quantity - line.restocked) * (line.unitCost ?? 0)
      const [key, label] =
        groupBy === "day" ? [line.day, line.day] : groupBy === "product" ? [line.productId ?? line.productName, line.productName] : [line.categoryId ?? "none", line.categoryName ?? ""]
      const row = rows.get(key) ?? { key, label, orders: 0, revenue: 0, cost: 0, profit: 0, orderIds: new Set<string>() }
      row.revenue += revenue
      row.cost += cost
      row.profit += revenue - cost
      row.orderIds.add(orderId)
      rows.set(key, row)
      total.revenue += revenue
      total.cost += cost
      total.orders.add(orderId)
    }
  }
  const list = [...rows.values()].map(({ orderIds, ...row }) => ({ ...row, orders: orderIds.size }))
  list.sort((a, b) => (groupBy === "day" ? (a.key < b.key ? -1 : 1) : b.profit - a.profit))
  const profit = total.revenue - total.cost
  return {
    totals: { revenue: total.revenue, cost: total.cost, profit, orders: total.orders.size, marginPercent: total.revenue > 0 ? Math.round((profit / total.revenue) * 10000) / 100 : 0, unknownCostOrders: unknown.size },
    rows: list,
  }
}
