CREATE TABLE `store_seo` (
	`id` integer PRIMARY KEY NOT NULL,
	`site_title` text DEFAULT '' NOT NULL,
	`meta_description` text DEFAULT '' NOT NULL,
	`og_image_url` text DEFAULT '' NOT NULL,
	`keywords` text DEFAULT '' NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "store_seo_single_row" CHECK("store_seo"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `store_social_links` (
	`platform` text PRIMARY KEY NOT NULL,
	`url` text NOT NULL,
	CONSTRAINT "store_social_links_platform_check" CHECK("store_social_links"."platform" IN ('facebook', 'instagram', 'youtube', 'tiktok', 'x', 'linkedin')),
	CONSTRAINT "store_social_links_url_check" CHECK("store_social_links"."url" GLOB 'https://*' AND length("store_social_links"."url") <= 300)
);
--> statement-breakpoint
CREATE TABLE `storefront_hero_images` (
	`id` text PRIMARY KEY NOT NULL,
	`position` integer NOT NULL,
	`image_url` text NOT NULL,
	`alt_text` text DEFAULT '' NOT NULL,
	CONSTRAINT "storefront_hero_images_position_check" CHECK("storefront_hero_images"."position" >= 0)
);
--> statement-breakpoint
CREATE INDEX `idx_storefront_hero_images_position` ON `storefront_hero_images` (`position`);--> statement-breakpoint
CREATE TABLE `storefront_nav_categories` (
	`category_id` text PRIMARY KEY NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "storefront_nav_categories_position_check" CHECK("storefront_nav_categories"."position" >= 0)
);
--> statement-breakpoint
CREATE INDEX `idx_storefront_nav_categories_position` ON `storefront_nav_categories` (`position`);--> statement-breakpoint
ALTER TABLE `collections` ADD `sort_order` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `collections` ADD `show_on_home` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `store_profile` ADD `whatsapp` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `store_profile` ADD `about` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `store_profile` ADD `mission` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `store_profile` ADD `vision` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `storefront_homepage` ADD `announcement_enabled` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `storefront_homepage` ADD `announcement_href` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `storefront_homepage` ADD `hero_cta_label` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `storefront_homepage` ADD `hero_cta_href` text DEFAULT '' NOT NULL;
--> statement-breakpoint
INSERT INTO `store_seo` (`id`) VALUES (1);--> statement-breakpoint
CREATE TRIGGER `storefront_nav_categories_max` BEFORE INSERT ON `storefront_nav_categories` WHEN (SELECT count(*) FROM `storefront_nav_categories`) >= 5 BEGIN SELECT RAISE(ABORT, 'NAV_CATEGORIES_MAX'); END;
