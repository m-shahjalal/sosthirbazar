CREATE TABLE `storefront_events` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`event_type` text NOT NULL,
	`product_id` text,
	`path` text DEFAULT '/' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `storefront_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "storefront_events_type_check" CHECK("storefront_events"."event_type" IN ('page_view', 'product_view', 'add_to_cart'))
);
--> statement-breakpoint
CREATE INDEX `idx_storefront_events_type_created` ON `storefront_events` (`event_type`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_storefront_events_session` ON `storefront_events` (`session_id`);--> statement-breakpoint
CREATE INDEX `idx_storefront_events_product` ON `storefront_events` (`product_id`);--> statement-breakpoint
CREATE TABLE `storefront_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`visitor_id` text NOT NULL,
	`source` text DEFAULT 'direct' NOT NULL,
	`started_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`last_seen_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "storefront_sessions_source_check" CHECK("storefront_sessions"."source" IN ('direct', 'social', 'search', 'referral'))
);
--> statement-breakpoint
CREATE INDEX `idx_storefront_sessions_started_at` ON `storefront_sessions` (`started_at`);--> statement-breakpoint
CREATE INDEX `idx_storefront_sessions_visitor_id` ON `storefront_sessions` (`visitor_id`);