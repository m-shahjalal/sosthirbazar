import { z } from "@hono/zod-openapi"

/** Response and parameter schemas shared by the route contracts of every module. */
export const errorSchema = z.object({ error: z.string(), code: z.string().optional() })
export const errorResponse = (description: string) => ({ description, content: { "application/json": { schema: errorSchema } } })
export const okSchema = z.object({ id: z.string(), ok: z.boolean() })
export const idParam = z.object({ id: z.string() })
export const json = <T extends z.ZodTypeAny>(description: string, schema: T) => ({ description, content: { "application/json": { schema } } })

type JsonSchema<B> = B extends { content: { "application/json": { schema: infer S } } } ? (S extends z.ZodTypeAny ? z.output<S> : never) : never

/** The validated input of one kind (`query`, `param` or `json`) of a route contract, as `c.req.valid(kind)` returns it. */
export type RouteInput<R, K extends "query" | "param" | "json"> = R extends { request: infer Rq }
  ? K extends "json"
    ? Rq extends { body: infer B }
      ? JsonSchema<B>
      : never
    : Rq extends { [P in K]: infer S }
      ? S extends z.ZodTypeAny
        ? z.output<S>
        : never
      : never
  : never
