CREATE TABLE `category_slug_history` (
	`slug` text PRIMARY KEY NOT NULL,
	`category_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "category_slug_history_slug_check" CHECK(length("category_slug_history"."slug") > 0 AND "category_slug_history"."slug" = lower("category_slug_history"."slug") AND "category_slug_history"."slug" NOT GLOB '*[ /?#]*')
);
--> statement-breakpoint
CREATE INDEX `idx_category_slug_history_category` ON `category_slug_history` (`category_id`);--> statement-breakpoint
CREATE TABLE `collection_products` (
	`collection_id` text NOT NULL,
	`product_id` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`collection_id`, `product_id`),
	FOREIGN KEY (`collection_id`) REFERENCES `collections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "collection_products_position_check" CHECK("collection_products"."position" >= 0)
);
--> statement-breakpoint
CREATE INDEX `idx_collection_products_position` ON `collection_products` (`collection_id`,`position`);--> statement-breakpoint
CREATE INDEX `idx_collection_products_product` ON `collection_products` (`product_id`);--> statement-breakpoint
CREATE TABLE `collection_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`collection_id` text NOT NULL,
	`field` text NOT NULL,
	`category_id` text,
	`attribute_value_id` text,
	`int_value` integer,
	FOREIGN KEY (`collection_id`) REFERENCES `collections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`attribute_value_id`) REFERENCES `attribute_values`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "collection_rules_field_check" CHECK("collection_rules"."field" IN ('category', 'attribute_value', 'price_gte', 'price_lte', 'in_stock', 'on_discount', 'organic', 'new_within_days')),
	CONSTRAINT "collection_rules_int_check" CHECK("collection_rules"."int_value" IS NULL OR ("collection_rules"."field" IN ('price_gte', 'price_lte') AND "collection_rules"."int_value" >= 0) OR ("collection_rules"."field" = 'new_within_days' AND "collection_rules"."int_value" BETWEEN 1 AND 365)),
	CONSTRAINT "collection_rules_shape" CHECK(("collection_rules"."field" = 'category' AND "collection_rules"."category_id" IS NOT NULL AND "collection_rules"."attribute_value_id" IS NULL AND "collection_rules"."int_value" IS NULL)
        OR ("collection_rules"."field" = 'attribute_value' AND "collection_rules"."attribute_value_id" IS NOT NULL AND "collection_rules"."category_id" IS NULL AND "collection_rules"."int_value" IS NULL)
        OR ("collection_rules"."field" IN ('price_gte', 'price_lte', 'new_within_days') AND "collection_rules"."int_value" IS NOT NULL AND "collection_rules"."category_id" IS NULL AND "collection_rules"."attribute_value_id" IS NULL)
        OR ("collection_rules"."field" IN ('in_stock', 'on_discount', 'organic') AND "collection_rules"."int_value" IS NULL AND "collection_rules"."category_id" IS NULL AND "collection_rules"."attribute_value_id" IS NULL))
);
--> statement-breakpoint
CREATE INDEX `idx_collection_rules_collection` ON `collection_rules` (`collection_id`);--> statement-breakpoint
CREATE TABLE `collections` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`title_bn` text NOT NULL,
	`title_en` text,
	`description_bn` text,
	`description_en` text,
	`image_url` text,
	`image_alt_bn` text,
	`image_alt_en` text,
	`kind` text NOT NULL,
	`match_mode` text DEFAULT 'all' NOT NULL,
	`default_sort` text NOT NULL,
	`starts_on` text,
	`ends_on` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "collections_slug_check" CHECK(length("collections"."slug") > 0 AND "collections"."slug" = lower("collections"."slug") AND "collections"."slug" NOT GLOB '*[ /?#]*'),
	CONSTRAINT "collections_title_bn_check" CHECK(length(trim("collections"."title_bn")) BETWEEN 1 AND 80),
	CONSTRAINT "collections_title_en_check" CHECK("collections"."title_en" IS NULL OR length(trim("collections"."title_en")) BETWEEN 1 AND 80),
	CONSTRAINT "collections_description_bn_check" CHECK("collections"."description_bn" IS NULL OR length("collections"."description_bn") <= 600),
	CONSTRAINT "collections_description_en_check" CHECK("collections"."description_en" IS NULL OR length("collections"."description_en") <= 600),
	CONSTRAINT "collections_kind_check" CHECK("collections"."kind" IN ('manual', 'automated')),
	CONSTRAINT "collections_match_mode_check" CHECK("collections"."match_mode" IN ('all', 'any')),
	CONSTRAINT "collections_default_sort_check" CHECK("collections"."default_sort" IN ('manual', 'best_selling', 'price_asc', 'price_desc', 'newest', 'shuffle')),
	CONSTRAINT "collections_manual_sort_check" CHECK("collections"."kind" = 'manual' OR "collections"."default_sort" <> 'manual'),
	CONSTRAINT "collections_status_check" CHECK("collections"."status" IN ('draft', 'active')),
	CONSTRAINT "collections_starts_on_check" CHECK("collections"."starts_on" IS NULL OR "collections"."starts_on" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "collections_ends_on_check" CHECK("collections"."ends_on" IS NULL OR "collections"."ends_on" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "collections_window_check" CHECK("collections"."starts_on" IS NULL OR "collections"."ends_on" IS NULL OR "collections"."ends_on" >= "collections"."starts_on")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `collections_slug_unique` ON `collections` (`slug`);--> statement-breakpoint
CREATE TABLE `menu_items` (
	`id` text PRIMARY KEY NOT NULL,
	`menu_id` text NOT NULL,
	`parent_id` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`label_bn` text NOT NULL,
	`label_en` text,
	`badge_bn` text,
	`badge_en` text,
	`link_type` text NOT NULL,
	`collection_id` text,
	`category_id` text,
	`product_id` text,
	`page_key` text,
	`url` text,
	`is_visible` integer DEFAULT true NOT NULL,
	`show_in_bottom_nav` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`menu_id`) REFERENCES `menus`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`parent_id`) REFERENCES `menu_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`collection_id`) REFERENCES `collections`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "menu_items_label_bn_check" CHECK(length(trim("menu_items"."label_bn")) BETWEEN 1 AND 40),
	CONSTRAINT "menu_items_label_en_check" CHECK("menu_items"."label_en" IS NULL OR length(trim("menu_items"."label_en")) BETWEEN 1 AND 40),
	CONSTRAINT "menu_items_badge_bn_check" CHECK("menu_items"."badge_bn" IS NULL OR length(trim("menu_items"."badge_bn")) BETWEEN 1 AND 12),
	CONSTRAINT "menu_items_badge_en_check" CHECK("menu_items"."badge_en" IS NULL OR length(trim("menu_items"."badge_en")) BETWEEN 1 AND 12),
	CONSTRAINT "menu_items_link_type_check" CHECK("menu_items"."link_type" IN ('collection', 'category', 'product', 'page', 'url')),
	CONSTRAINT "menu_items_page_key_check" CHECK("menu_items"."page_key" IS NULL OR "menu_items"."page_key" IN ('contact', 'delivery_policy', 'return_policy', 'track')),
	CONSTRAINT "menu_items_url_check" CHECK("menu_items"."url" IS NULL OR (length("menu_items"."url") <= 300 AND (("menu_items"."url" GLOB '/*' AND "menu_items"."url" NOT GLOB '//*') OR "menu_items"."url" GLOB 'https://*'))),
	CONSTRAINT "menu_items_link_check" CHECK(("menu_items"."link_type" = 'collection' AND "menu_items"."collection_id" IS NOT NULL AND "menu_items"."category_id" IS NULL AND "menu_items"."product_id" IS NULL AND "menu_items"."page_key" IS NULL AND "menu_items"."url" IS NULL)
        OR ("menu_items"."link_type" = 'category' AND "menu_items"."category_id" IS NOT NULL AND "menu_items"."collection_id" IS NULL AND "menu_items"."product_id" IS NULL AND "menu_items"."page_key" IS NULL AND "menu_items"."url" IS NULL)
        OR ("menu_items"."link_type" = 'product' AND "menu_items"."product_id" IS NOT NULL AND "menu_items"."collection_id" IS NULL AND "menu_items"."category_id" IS NULL AND "menu_items"."page_key" IS NULL AND "menu_items"."url" IS NULL)
        OR ("menu_items"."link_type" = 'page' AND "menu_items"."page_key" IS NOT NULL AND "menu_items"."collection_id" IS NULL AND "menu_items"."category_id" IS NULL AND "menu_items"."product_id" IS NULL AND "menu_items"."url" IS NULL)
        OR ("menu_items"."link_type" = 'url' AND "menu_items"."url" IS NOT NULL AND "menu_items"."collection_id" IS NULL AND "menu_items"."category_id" IS NULL AND "menu_items"."product_id" IS NULL AND "menu_items"."page_key" IS NULL)),
	CONSTRAINT "menu_items_visible_check" CHECK("menu_items"."is_visible" IN (0, 1)),
	CONSTRAINT "menu_items_bottom_nav_check" CHECK("menu_items"."show_in_bottom_nav" IN (0, 1))
);
--> statement-breakpoint
CREATE INDEX `idx_menu_items_menu_parent_sort` ON `menu_items` (`menu_id`,`parent_id`,`sort_order`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_menu_items_bottom_nav` ON `menu_items` (`menu_id`) WHERE "menu_items"."show_in_bottom_nav" = 1;--> statement-breakpoint
CREATE TABLE `menus` (
	`id` text PRIMARY KEY NOT NULL,
	`handle` text NOT NULL,
	`title` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "menus_handle_check" CHECK("menus"."handle" IN ('main', 'footer')),
	CONSTRAINT "menus_title_check" CHECK(length(trim("menus"."title")) BETWEEN 1 AND 60)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `menus_handle_unique` ON `menus` (`handle`);--> statement-breakpoint
CREATE TABLE `page_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`page_key` text NOT NULL,
	`version_no` integer NOT NULL,
	`content_json` text NOT NULL,
	`published_by` text,
	`published_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`note` text,
	FOREIGN KEY (`page_key`) REFERENCES `pages`(`key`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`published_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "page_versions_content_check" CHECK(json_valid("page_versions"."content_json") AND length("page_versions"."content_json") <= 262144),
	CONSTRAINT "page_versions_version_check" CHECK("page_versions"."version_no" >= 1),
	CONSTRAINT "page_versions_note_check" CHECK("page_versions"."note" IS NULL OR length("page_versions"."note") <= 120)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_page_versions_page_version` ON `page_versions` (`page_key`,`version_no`);--> statement-breakpoint
CREATE INDEX `idx_page_versions_published_by` ON `page_versions` (`published_by`);--> statement-breakpoint
CREATE TABLE `pages` (
	`key` text PRIMARY KEY NOT NULL,
	`draft_json` text,
	`draft_base_version` integer,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "pages_key_check" CHECK("pages"."key" IN ('home')),
	CONSTRAINT "pages_draft_check" CHECK("pages"."draft_json" IS NULL OR (json_valid("pages"."draft_json") AND length("pages"."draft_json") <= 262144 AND "pages"."draft_base_version" IS NOT NULL))
);
--> statement-breakpoint
-- categories: additive columns only. drizzle-kit proposed a table rebuild (DROP TABLE categories) because of the new
-- CHECKs; that is unsafe on D1 for a table with children, so the columns are added in place with column-level CHECKs.
ALTER TABLE `categories` ADD `name_en` text CHECK (`name_en` IS NULL OR length(trim(`name_en`)) BETWEEN 1 AND 80);--> statement-breakpoint
ALTER TABLE `categories` ADD `description_en` text;--> statement-breakpoint
ALTER TABLE `categories` ADD `show_in_menu` integer DEFAULT 1 NOT NULL CHECK (`show_in_menu` IN (0, 1));--> statement-breakpoint
CREATE INDEX `idx_categories_parent_sort` ON `categories` (`parent_id`,`sort_order`);

--> statement-breakpoint
-- ---------------------------------------------------------------------------------------------------------------------
-- Triggers (drizzle-kit does not model them). Depth is derived, never stored: with a cap of 3 levels the checks are
-- fixed self-joins (SQLite triggers cannot contain CTEs). The API diagnoses a failed batch from the data, not from text.
-- ---------------------------------------------------------------------------------------------------------------------

CREATE TRIGGER `categories_depth_insert` BEFORE INSERT ON `categories` WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'CATEGORY_CYCLE') WHERE (NEW.parent_id = NEW.id OR EXISTS (SELECT 1 FROM categories p WHERE p.id = NEW.parent_id AND (p.parent_id = NEW.id OR EXISTS (SELECT 1 FROM categories pp WHERE pp.id = p.parent_id AND pp.parent_id = NEW.id))));
  SELECT RAISE(ABORT, 'CATEGORY_TOO_DEEP') WHERE EXISTS (SELECT 1 FROM categories p JOIN categories pp ON pp.id = p.parent_id WHERE p.id = NEW.parent_id AND pp.parent_id IS NOT NULL);
END;--> statement-breakpoint
CREATE TRIGGER `categories_depth_update` BEFORE UPDATE OF parent_id ON `categories` WHEN NEW.parent_id IS NOT NULL AND NEW.parent_id IS NOT OLD.parent_id
BEGIN
  SELECT RAISE(ABORT, 'CATEGORY_CYCLE') WHERE (NEW.parent_id = NEW.id OR EXISTS (SELECT 1 FROM categories p WHERE p.id = NEW.parent_id AND (p.parent_id = NEW.id OR EXISTS (SELECT 1 FROM categories pp WHERE pp.id = p.parent_id AND pp.parent_id = NEW.id))));
  SELECT RAISE(ABORT, 'CATEGORY_TOO_DEEP') WHERE (EXISTS (SELECT 1 FROM categories p JOIN categories pp ON pp.id = p.parent_id WHERE p.id = NEW.parent_id AND pp.parent_id IS NOT NULL)
      OR (EXISTS (SELECT 1 FROM categories c WHERE c.parent_id = NEW.id) AND EXISTS (SELECT 1 FROM categories p WHERE p.id = NEW.parent_id AND p.parent_id IS NOT NULL))
      OR (EXISTS (SELECT 1 FROM categories c JOIN categories g ON g.parent_id = c.id WHERE c.parent_id = NEW.id)));
END;--> statement-breakpoint
CREATE TRIGGER `categories_no_delete_with_children` BEFORE DELETE ON `categories`
BEGIN
  SELECT RAISE(ABORT, 'CATEGORY_HAS_CHILDREN') WHERE EXISTS (SELECT 1 FROM categories c WHERE c.parent_id = OLD.id);
END;--> statement-breakpoint
CREATE TRIGGER `categories_slug_history_insert` BEFORE INSERT ON `categories`
BEGIN
  SELECT RAISE(ABORT, 'SLUG_TAKEN') WHERE EXISTS (SELECT 1 FROM category_slug_history h WHERE h.slug = NEW.slug AND h.category_id <> NEW.id);
END;--> statement-breakpoint
CREATE TRIGGER `categories_slug_history_update` BEFORE UPDATE OF slug ON `categories` WHEN NEW.slug <> OLD.slug
BEGIN
  SELECT RAISE(ABORT, 'SLUG_TAKEN') WHERE EXISTS (SELECT 1 FROM category_slug_history h WHERE h.slug = NEW.slug AND h.category_id <> NEW.id);
END;--> statement-breakpoint
CREATE TRIGGER `category_slug_history_guard` BEFORE INSERT ON `category_slug_history`
BEGIN
  SELECT RAISE(ABORT, 'SLUG_TAKEN') WHERE EXISTS (SELECT 1 FROM categories c WHERE c.slug = NEW.slug AND c.id <> NEW.category_id);
END;--> statement-breakpoint

CREATE TRIGGER `menu_items_depth_insert` BEFORE INSERT ON `menu_items` WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'MENU_CYCLE') WHERE (NEW.parent_id = NEW.id OR EXISTS (SELECT 1 FROM menu_items p WHERE p.id = NEW.parent_id AND (p.parent_id = NEW.id OR EXISTS (SELECT 1 FROM menu_items pp WHERE pp.id = p.parent_id AND pp.parent_id = NEW.id))));
  SELECT RAISE(ABORT, 'MENU_TOO_DEEP') WHERE EXISTS (SELECT 1 FROM menu_items p JOIN menu_items pp ON pp.id = p.parent_id WHERE p.id = NEW.parent_id AND pp.parent_id IS NOT NULL);
END;--> statement-breakpoint
CREATE TRIGGER `menu_items_depth_update` BEFORE UPDATE OF parent_id ON `menu_items` WHEN NEW.parent_id IS NOT NULL AND NEW.parent_id IS NOT OLD.parent_id
BEGIN
  SELECT RAISE(ABORT, 'MENU_CYCLE') WHERE (NEW.parent_id = NEW.id OR EXISTS (SELECT 1 FROM menu_items p WHERE p.id = NEW.parent_id AND (p.parent_id = NEW.id OR EXISTS (SELECT 1 FROM menu_items pp WHERE pp.id = p.parent_id AND pp.parent_id = NEW.id))));
  SELECT RAISE(ABORT, 'MENU_TOO_DEEP') WHERE (EXISTS (SELECT 1 FROM menu_items p JOIN menu_items pp ON pp.id = p.parent_id WHERE p.id = NEW.parent_id AND pp.parent_id IS NOT NULL)
      OR (EXISTS (SELECT 1 FROM menu_items c WHERE c.parent_id = NEW.id) AND EXISTS (SELECT 1 FROM menu_items p WHERE p.id = NEW.parent_id AND p.parent_id IS NOT NULL))
      OR (EXISTS (SELECT 1 FROM menu_items c JOIN menu_items g ON g.parent_id = c.id WHERE c.parent_id = NEW.id)));
END;--> statement-breakpoint
CREATE TRIGGER `menu_items_same_menu_insert` BEFORE INSERT ON `menu_items` WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'MENU_PARENT_OTHER_MENU') WHERE EXISTS (SELECT 1 FROM menu_items p WHERE p.id = NEW.parent_id AND p.menu_id <> NEW.menu_id);
END;--> statement-breakpoint
CREATE TRIGGER `menu_items_same_menu_update` BEFORE UPDATE OF parent_id, menu_id ON `menu_items` WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'MENU_PARENT_OTHER_MENU') WHERE EXISTS (SELECT 1 FROM menu_items p WHERE p.id = NEW.parent_id AND p.menu_id <> NEW.menu_id);
END;--> statement-breakpoint
CREATE TRIGGER `collections_kind_immutable` BEFORE UPDATE OF kind ON `collections` WHEN NEW.kind <> OLD.kind
BEGIN
  SELECT RAISE(ABORT, 'COLLECTION_KIND_IMMUTABLE');
END;--> statement-breakpoint
CREATE TRIGGER `collection_products_manual_only` BEFORE INSERT ON `collection_products`
BEGIN
  SELECT RAISE(ABORT, 'COLLECTION_NOT_MANUAL') WHERE EXISTS (SELECT 1 FROM collections c WHERE c.id = NEW.collection_id AND c.kind <> 'manual');
END;--> statement-breakpoint
CREATE TRIGGER `collection_rules_automated_only` BEFORE INSERT ON `collection_rules`
BEGIN
  SELECT RAISE(ABORT, 'COLLECTION_NOT_AUTOMATED') WHERE EXISTS (SELECT 1 FROM collections c WHERE c.id = NEW.collection_id AND c.kind <> 'automated');
END;--> statement-breakpoint
CREATE TRIGGER `page_versions_immutable` BEFORE UPDATE OF content_json ON `page_versions` WHEN NEW.content_json <> OLD.content_json
BEGIN
  SELECT RAISE(ABORT, 'PAGE_VERSION_IMMUTABLE');
END;--> statement-breakpoint
-- ---------------------------------------------------------------------------------------------------------------------
-- Seeds: the two menus, the default footer item (Track order) and the home page row.
-- ---------------------------------------------------------------------------------------------------------------------
INSERT INTO `menus` (`id`, `handle`, `title`) VALUES (lower(hex(randomblob(16))), 'main', 'Main menu'), (lower(hex(randomblob(16))), 'footer', 'Footer menu');--> statement-breakpoint
INSERT INTO `menu_items` (`id`, `menu_id`, `sort_order`, `label_bn`, `label_en`, `link_type`, `page_key`)
  SELECT lower(hex(randomblob(16))), m.id, 0, 'অর্ডার ট্র্যাক করুন', 'Track order', 'page', 'track' FROM `menus` m WHERE m.handle = 'footer';--> statement-breakpoint
INSERT INTO `pages` (`key`) VALUES ('home');--> statement-breakpoint
-- ---------------------------------------------------------------------------------------------------------------------
-- Guard: abort the whole migration when the seeds are not what the rest of the feature assumes.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE `_guard_storefront_redesign` (`ok` integer NOT NULL CHECK (`ok` = 0));--> statement-breakpoint
INSERT INTO `_guard_storefront_redesign` (`ok`) SELECT 1 WHERE (SELECT count(*) FROM `menus`) <> 2 OR (SELECT count(*) FROM `menu_items`) <> 1 OR (SELECT count(*) FROM `pages`) <> 1;--> statement-breakpoint
DROP TABLE `_guard_storefront_redesign`;
