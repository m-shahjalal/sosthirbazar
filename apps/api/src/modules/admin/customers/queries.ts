import { sql } from "drizzle-orm"

import { customerLastOrderSql, customerOrderCountSql, customerSpendSql } from "./stats"

export const figures = { orderCount: customerOrderCountSql.mapWith(Number), totalSpend: customerSpendSql.mapWith(Number), lastOrderAt: customerLastOrderSql }

export const hasOrdersSql = sql`case when ${customerOrderCountSql} > 0 then '1' else '0' end`
