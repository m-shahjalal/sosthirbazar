PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_storefront_events` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`event_id` text,
	`event_type` text NOT NULL,
	`product_id` text,
	`path` text DEFAULT '/' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `storefront_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "storefront_events_type_check" CHECK("__new_storefront_events"."event_type" IN ('page_view', 'product_view', 'add_to_cart', 'begin_checkout', 'purchase'))
);
--> statement-breakpoint
INSERT INTO `__new_storefront_events`("id", "session_id", "event_type", "product_id", "path", "created_at") SELECT "id", "session_id", "event_type", "product_id", "path", "created_at" FROM `storefront_events`;--> statement-breakpoint
DROP TABLE `storefront_events`;--> statement-breakpoint
ALTER TABLE `__new_storefront_events` RENAME TO `storefront_events`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `uq_storefront_events_event_id` ON `storefront_events` (`event_id`);--> statement-breakpoint
CREATE INDEX `idx_storefront_events_type_created` ON `storefront_events` (`event_type`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_storefront_events_session` ON `storefront_events` (`session_id`);--> statement-breakpoint
CREATE INDEX `idx_storefront_events_product` ON `storefront_events` (`product_id`);--> statement-breakpoint
ALTER TABLE `tracking_settings` ADD `require_consent` integer DEFAULT true NOT NULL;