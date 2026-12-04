import { Scalar } from "@scalar/hono-api-reference"

import type { AppHono } from "../lib/types"

export function registerOpenApiDocs(app: AppHono) {
  app.doc("/openapi.json", {
    openapi: "3.1.0",
    info: {
      title: "Sosthir Bazar API",
      version: "0.1.0",
      description: "Cloudflare Workers + Hono + D1 + Kysely + R2 API",
    },
  })

  app.get(
    "/docs",
    Scalar({
      url: "/openapi.json",
    })
  )
}
