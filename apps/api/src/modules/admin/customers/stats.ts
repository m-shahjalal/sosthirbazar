import { sql } from "drizzle-orm"

import { orderTotalSql, refundedSql } from "../payments/ledger"

/**
 * Customer figures are derived from orders, never stored. Table-qualified by hand (a customers row is `customers`,
 * an order inside the subquery is `orders`), because inside a sql template Drizzle drops table names of a single-table select.
 *
 * Spend counts every order that was not cancelled or refunded, less what was refunded to the customer through
 * returns (the lines that came back). The count is every order, whatever its status.
 */
export const customerOrderCountSql = sql<number>`(select count(*) from orders where orders.customer_id = customers.id)`

export const customerSpendSql = sql<number>`coalesce((select sum(${orderTotalSql} - ${refundedSql}) from orders where orders.customer_id = customers.id and orders.order_status not in ('cancelled', 'refunded')), 0)`

export const customerLastOrderSql = sql<string | null>`(select max(orders.placed_at) from orders where orders.customer_id = customers.id)`
