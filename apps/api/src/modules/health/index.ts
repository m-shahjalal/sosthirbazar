import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"

import type { AppEnv } from "../../lib/types"

const checkSchema = z.object({
  status: z.enum(["ok", "fail"]),
  latencyMs: z.number(),
  detail: z.string().optional(),
})

const healthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  service: z.string(),
  timestamp: z.string(),
  checks: z.object({ d1: checkSchema, r2: checkSchema }),
})

const getHealthRoute = createRoute({
  method: "get",
  path: "/",
  tags: ["Health"],
  responses: {
    200: { description: "Service healthy", content: { "application/json": { schema: healthResponseSchema } } },
    503: { description: "A dependency is failing", content: { "application/json": { schema: healthResponseSchema } } },
  },
})

type Check = z.infer<typeof checkSchema>

async function timed(fn: () => Promise<string | undefined>): Promise<Check> {
  const start = Date.now()
  try {
    const detail = await fn()
    return { status: "ok", latencyMs: Date.now() - start, ...(detail ? { detail } : {}) }
  } catch {
    // Never expose error text: it can contain internals.
    return { status: "fail", latencyMs: Date.now() - start }
  }
}

export const healthModule = new OpenAPIHono<AppEnv>().openapi(getHealthRoute, async (c) => {
  const [d1, r2] = await Promise.all([
    timed(async () => {
      await c.env.DB.prepare("SELECT 1").first()
      const row = await c.env.DB.prepare("SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1").first<{ name: string }>()
      return row ? `latest migration: ${row.name}` : "no migrations applied"
    }),
    timed(async () => {
      await c.env.BUCKET.list({ limit: 1 })
      return undefined
    }),
  ])
  const ok = d1.status === "ok" && r2.status === "ok"
  const body = {
    status: ok ? ("ok" as const) : ("degraded" as const),
    service: "@sosthirbazar/api",
    timestamp: new Date().toISOString(),
    checks: { d1, r2 },
  }
  c.header("Cache-Control", "no-store")
  return ok ? c.json(body, 200) : c.json(body, 503)
})
