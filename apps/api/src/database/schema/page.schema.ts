import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { user } from "./auth.schema"
import { now, oneOf, updatedAt } from "./shared"

export const pageKeys = ["home"] as const
export type PageKey = (typeof pageKeys)[number]

/** Editable storefront pages. Only `home` today; the key list is widened by a later migration. */
export const pages = sqliteTable(
  "pages",
  {
    key: text("key", { enum: pageKeys }).primaryKey(),
    /** The unpublished document, NULL when there is no unpublished change. */
    draftJson: text("draft_json"),
    /** The version_no the draft started from (stale save check). */
    draftBaseVersion: integer("draft_base_version"),
    updatedAt: updatedAt(),
  },
  (table) => [
    check("pages_key_check", oneOf(table.key, pageKeys)),
    check("pages_draft_check", sql`${table.draftJson} IS NULL OR (json_valid(${table.draftJson}) AND length(${table.draftJson}) <= 262144 AND ${table.draftBaseVersion} IS NOT NULL)`),
  ],
)

/**
 * Published snapshots of a page. The live document is the row with the largest version_no (no pointer column to drift).
 * The publish batch keeps at most 10; rows are immutable (trigger page_versions_immutable).
 */
export const pageVersions = sqliteTable(
  "page_versions",
  {
    id: text("id").primaryKey(),
    pageKey: text("page_key", { enum: pageKeys })
      .notNull()
      .references(() => pages.key, { onDelete: "cascade" }),
    versionNo: integer("version_no").notNull(),
    contentJson: text("content_json").notNull(),
    publishedBy: text("published_by").references(() => user.id, { onDelete: "set null" }),
    publishedAt: text("published_at").notNull().default(now),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("uq_page_versions_page_version").on(table.pageKey, table.versionNo),
    index("idx_page_versions_published_by").on(table.publishedBy),
    check("page_versions_content_check", sql`json_valid(${table.contentJson}) AND length(${table.contentJson}) <= 262144`),
    check("page_versions_version_check", sql`${table.versionNo} >= 1`),
    check("page_versions_note_check", sql`${table.note} IS NULL OR length(${table.note}) <= 120`),
  ],
)

export type PageVersion = typeof pageVersions.$inferSelect
