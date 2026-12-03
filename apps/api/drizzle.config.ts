import { defineConfig } from "drizzle-kit"

/**
 * Wrangler applies the SQL files in `migrations` (see wrangler.jsonc). drizzle-kit only writes them:
 * `pnpm db:generate` compares src/database/schema/ (one file per table or domain) with the last snapshot in migrations/meta.
 * Timestamp prefixes keep new files ordered after the hand-written 0001 to 0004.
 */
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/database/schema/index.ts",
  out: "./migrations",
  migrations: { prefix: "timestamp" },
  strict: true,
  verbose: true,
})
