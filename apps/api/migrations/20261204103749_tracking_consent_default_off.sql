PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_tracking_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`meta_pixel_id` text DEFAULT '' NOT NULL,
	`meta_test_event_code` text DEFAULT '' NOT NULL,
	`meta_enabled` integer DEFAULT false NOT NULL,
	`google_analytics_id` text DEFAULT '' NOT NULL,
	`gtm_container_id` text DEFAULT '' NOT NULL,
	`tiktok_pixel_id` text DEFAULT '' NOT NULL,
	`require_consent` integer DEFAULT false NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "tracking_settings_single_row" CHECK("__new_tracking_settings"."id" = 1)
);
--> statement-breakpoint
INSERT INTO `__new_tracking_settings`("id", "meta_pixel_id", "meta_test_event_code", "meta_enabled", "google_analytics_id", "gtm_container_id", "tiktok_pixel_id", "require_consent", "updated_at") SELECT "id", "meta_pixel_id", "meta_test_event_code", "meta_enabled", "google_analytics_id", "gtm_container_id", "tiktok_pixel_id", "require_consent", "updated_at" FROM `tracking_settings`;--> statement-breakpoint
DROP TABLE `tracking_settings`;--> statement-breakpoint
ALTER TABLE `__new_tracking_settings` RENAME TO `tracking_settings`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
UPDATE `tracking_settings` SET `require_consent` = false;
