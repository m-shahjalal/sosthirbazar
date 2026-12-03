CREATE TABLE `attribute_values` (
	`id` text PRIMARY KEY NOT NULL,
	`attribute_id` text NOT NULL,
	`label_bn` text NOT NULL,
	`label_en` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`attribute_id`) REFERENCES `attributes`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_attribute_values_attribute_id` ON `attribute_values` (`attribute_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_attribute_values_label_en` ON `attribute_values` (`attribute_id`,lower("label_en"));--> statement-breakpoint
CREATE TABLE `attributes` (
	`id` text PRIMARY KEY NOT NULL,
	`name_bn` text NOT NULL,
	`name_en` text NOT NULL,
	`is_filter` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_attributes_name_en` ON `attributes` (lower("name_en"));--> statement-breakpoint
CREATE TABLE `product_attribute_values` (
	`product_id` text NOT NULL,
	`attribute_id` text NOT NULL,
	`attribute_value_id` text NOT NULL,
	PRIMARY KEY(`product_id`, `attribute_id`),
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`attribute_id`,`attribute_value_id`) REFERENCES `attribute_values`(`attribute_id`,`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_product_attribute_values_value` ON `product_attribute_values` (`attribute_id`,`attribute_value_id`);--> statement-breakpoint
CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_user_id_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_account_provider_account` ON `account` (`provider_id`,`account_id`);--> statement-breakpoint
CREATE TABLE `rate_limit` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`count` integer NOT NULL,
	`last_request` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rate_limit_key_unique` ON `rate_limit` (`key`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`impersonated_by` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_user_id_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`role` text DEFAULT 'staff' NOT NULL,
	`banned` integer DEFAULT false NOT NULL,
	`ban_reason` text,
	`ban_expires` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "user_role_check" CHECK("user"."role" IN ('owner', 'staff'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`parent_id` text,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`description` text,
	`cover_image` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "categories_slug_check" CHECK(length("categories"."slug") > 0 AND "categories"."slug" = lower("categories"."slug") AND "categories"."slug" NOT GLOB '*[ /?#]*'),
	CONSTRAINT "categories_status_check" CHECK("categories"."status" IN ('active', 'archived'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_slug_unique` ON `categories` (`slug`);--> statement-breakpoint
CREATE INDEX `idx_categories_status_sort` ON `categories` (`status`,`sort_order`);--> statement-breakpoint
CREATE INDEX `idx_categories_parent` ON `categories` (`parent_id`);--> statement-breakpoint
CREATE TABLE `addresses` (
	`id` text PRIMARY KEY NOT NULL,
	`customer_id` text NOT NULL,
	`label` text DEFAULT 'Home' NOT NULL,
	`address_line1` text NOT NULL,
	`address_line2` text,
	`delivery_zone_id` text NOT NULL,
	`postal_code` text,
	`is_default` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`delivery_zone_id`) REFERENCES `delivery_zones`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_addresses_customer` ON `addresses` (`customer_id`);--> statement-breakpoint
CREATE INDEX `idx_addresses_zone` ON `addresses` (`delivery_zone_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_addresses_id_zone` ON `addresses` (`id`,`delivery_zone_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_addresses_customer_line_zone` ON `addresses` (`customer_id`,`address_line1`,`delivery_zone_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_addresses_default` ON `addresses` (`customer_id`) WHERE "addresses"."is_default" = 1;--> statement-breakpoint
CREATE TABLE `customers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text,
	`phone` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "customers_status_check" CHECK("customers"."status" IN ('active', 'blocked'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customers_phone_unique` ON `customers` (`phone`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_customers_email` ON `customers` (lower("email"));--> statement-breakpoint
CREATE TABLE `delivery_zones` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`city` text DEFAULT 'Dhaka' NOT NULL,
	`delivery_fee` integer DEFAULT 6000 NOT NULL,
	`free_delivery_threshold` integer DEFAULT 100000 NOT NULL,
	`estimated_minutes` integer DEFAULT 60 NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	CONSTRAINT "delivery_zones_delivery_fee_check" CHECK("delivery_zones"."delivery_fee" >= 0),
	CONSTRAINT "delivery_zones_threshold_check" CHECK("delivery_zones"."free_delivery_threshold" >= 0),
	CONSTRAINT "delivery_zones_minutes_check" CHECK("delivery_zones"."estimated_minutes" > 0),
	CONSTRAINT "delivery_zones_status_check" CHECK("delivery_zones"."status" IN ('active', 'inactive'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_delivery_zones_city_name` ON `delivery_zones` (`city`,`name`);--> statement-breakpoint
CREATE INDEX `idx_delivery_zones_status` ON `delivery_zones` (`status`);--> statement-breakpoint
CREATE TABLE `discounts` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text,
	`name` text NOT NULL,
	`description` text,
	`type` text NOT NULL,
	`value` real DEFAULT 0 NOT NULL,
	`min_order_amount` integer DEFAULT 0 NOT NULL,
	`max_discount_amount` integer,
	`usage_limit` integer,
	`starts_at` text,
	`ends_at` text,
	`status` text DEFAULT 'active' NOT NULL,
	`deleted_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "discounts_value_check" CHECK("discounts"."value" >= 0 AND ("discounts"."type" <> 'percentage' OR ("discounts"."value" > 0 AND "discounts"."value" <= 100)) AND ("discounts"."type" <> 'fixed' OR ("discounts"."value" > 0 AND "discounts"."value" = CAST("discounts"."value" AS INTEGER)))),
	CONSTRAINT "discounts_min_order_check" CHECK("discounts"."min_order_amount" >= 0),
	CONSTRAINT "discounts_max_discount_check" CHECK("discounts"."max_discount_amount" IS NULL OR ("discounts"."max_discount_amount" > 0 AND "discounts"."type" = 'percentage')),
	CONSTRAINT "discounts_usage_check" CHECK("discounts"."usage_limit" IS NULL OR "discounts"."usage_limit" > 0),
	CONSTRAINT "discounts_starts_at_check" CHECK("discounts"."starts_at" IS NULL OR date("discounts"."starts_at") IS "discounts"."starts_at"),
	CONSTRAINT "discounts_ends_at_check" CHECK("discounts"."ends_at" IS NULL OR (date("discounts"."ends_at") IS "discounts"."ends_at" AND ("discounts"."starts_at" IS NULL OR "discounts"."ends_at" >= "discounts"."starts_at"))),
	CONSTRAINT "discounts_type_check" CHECK("discounts"."type" IN ('percentage', 'fixed', 'free_delivery')),
	CONSTRAINT "discounts_status_check" CHECK("discounts"."status" IN ('active', 'disabled'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_discounts_code` ON `discounts` (upper("code")) WHERE "discounts"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX `idx_discounts_status` ON `discounts` (`status`);--> statement-breakpoint
CREATE TABLE `idempotency_keys` (
	`key` text PRIMARY KEY NOT NULL,
	`request_hash` text NOT NULL,
	`order_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "idempotency_keys_key_check" CHECK(length("idempotency_keys"."key") BETWEEN 16 AND 64),
	CONSTRAINT "idempotency_keys_hash_check" CHECK(length("idempotency_keys"."request_hash") = 64)
);
--> statement-breakpoint
CREATE INDEX `idx_idempotency_keys_order` ON `idempotency_keys` (`order_id`);--> statement-breakpoint
CREATE INDEX `idx_idempotency_keys_created` ON `idempotency_keys` (`created_at`);--> statement-breakpoint
CREATE TABLE `rate_limit_counters` (
	`bucket` text NOT NULL,
	`window_start` text NOT NULL,
	`count` integer NOT NULL,
	PRIMARY KEY(`bucket`, `window_start`),
	CONSTRAINT "rate_limit_counters_count_check" CHECK("rate_limit_counters"."count" > 0)
);
--> statement-breakpoint
CREATE TABLE `option_values` (
	`id` text PRIMARY KEY NOT NULL,
	`option_id` text NOT NULL,
	`label_bn` text NOT NULL,
	`label_en` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`option_id`) REFERENCES `options`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_option_values_option_id` ON `option_values` (`option_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_option_values_label_en` ON `option_values` (`option_id`,lower("label_en"));--> statement-breakpoint
CREATE TABLE `options` (
	`id` text PRIMARY KEY NOT NULL,
	`name_bn` text NOT NULL,
	`name_en` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_options_name_en` ON `options` (lower("name_en"));--> statement-breakpoint
CREATE TABLE `product_options` (
	`product_id` text NOT NULL,
	`option_id` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`product_id`, `option_id`),
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`option_id`) REFERENCES `options`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "product_options_position_check" CHECK("product_options"."position" BETWEEN 0 AND 2)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_product_options_position` ON `product_options` (`product_id`,`position`);--> statement-breakpoint
CREATE INDEX `idx_product_options_option` ON `product_options` (`option_id`);--> statement-breakpoint
CREATE TABLE `order_events` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`to_status` text NOT NULL,
	`actor_user_id` text,
	`note` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`actor_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "order_events_to_check" CHECK("order_events"."to_status" IN ('pending', 'confirmed', 'processing', 'out_for_delivery', 'delivered', 'cancelled', 'refunded'))
);
--> statement-breakpoint
CREATE INDEX `idx_order_events_order` ON `order_events` (`order_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`variant_id` text NOT NULL,
	`product_name` text NOT NULL,
	`variant_title` text,
	`unit_label` text NOT NULL,
	`quantity` integer NOT NULL,
	`unit_price` integer NOT NULL,
	`unit_cost` integer,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`variant_id`) REFERENCES `variants`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "order_items_cost_check" CHECK("order_items"."unit_cost" IS NULL OR "order_items"."unit_cost" >= 0),
	CONSTRAINT "order_items_quantity_check" CHECK("order_items"."quantity" > 0),
	CONSTRAINT "order_items_price_check" CHECK("order_items"."unit_price" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_order_items_order_variant` ON `order_items` (`order_id`,`variant_id`);--> statement-breakpoint
CREATE INDEX `idx_order_items_variant` ON `order_items` (`variant_id`);--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`order_number` text NOT NULL,
	`channel` text DEFAULT 'storefront' NOT NULL,
	`customer_id` text,
	`shipping_address_id` text,
	`delivery_zone_id` text,
	`discount_id` text,
	`customer_name` text NOT NULL,
	`customer_phone` text NOT NULL,
	`shipping_address_snapshot` text,
	`order_status` text DEFAULT 'pending' NOT NULL,
	`delivery_fee` integer DEFAULT 0 NOT NULL,
	`discount_amount` integer DEFAULT 0 NOT NULL,
	`payment_fee` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`placed_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`delivery_zone_id`) REFERENCES `delivery_zones`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`discount_id`) REFERENCES `discounts`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`shipping_address_id`,`delivery_zone_id`) REFERENCES `addresses`(`id`,`delivery_zone_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "orders_address_zone_check" CHECK("orders"."shipping_address_id" IS NULL OR "orders"."delivery_zone_id" IS NOT NULL),
	CONSTRAINT "orders_amounts_check" CHECK("orders"."delivery_fee" >= 0 AND "orders"."discount_amount" >= 0),
	CONSTRAINT "orders_payment_fee_check" CHECK("orders"."payment_fee" >= 0),
	CONSTRAINT "orders_channel_check" CHECK("orders"."channel" IN ('storefront', 'pos', 'phone')),
	CONSTRAINT "orders_order_status_check" CHECK("orders"."order_status" IN ('pending', 'confirmed', 'processing', 'out_for_delivery', 'delivered', 'cancelled', 'refunded'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `orders_order_number_unique` ON `orders` (`order_number`);--> statement-breakpoint
CREATE INDEX `idx_orders_status_placed` ON `orders` (`order_status`,`placed_at`);--> statement-breakpoint
CREATE INDEX `idx_orders_placed` ON `orders` (`placed_at`);--> statement-breakpoint
CREATE INDEX `idx_orders_customer` ON `orders` (`customer_id`);--> statement-breakpoint
CREATE INDEX `idx_orders_phone` ON `orders` (`customer_phone`);--> statement-breakpoint
CREATE INDEX `idx_orders_discount` ON `orders` (`discount_id`);--> statement-breakpoint
CREATE INDEX `idx_orders_zone` ON `orders` (`delivery_zone_id`);--> statement-breakpoint
CREATE TABLE `payment_methods` (
	`code` text PRIMARY KEY NOT NULL,
	`kind` text DEFAULT 'manual' NOT NULL,
	`name_bn` text NOT NULL,
	`name_en` text NOT NULL,
	`merchant_number` text,
	`account_type` text,
	`instructions_bn` text,
	`instructions_en` text,
	`fee_type` text DEFAULT 'none' NOT NULL,
	`fee_value` integer DEFAULT 0 NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "payment_methods_code_check" CHECK(length("payment_methods"."code") > 0 AND "payment_methods"."code" = lower("payment_methods"."code") AND "payment_methods"."code" NOT GLOB '*[^a-z0-9_-]*'),
	CONSTRAINT "payment_methods_kind_check" CHECK("payment_methods"."kind" IN ('cod', 'manual')),
	CONSTRAINT "payment_methods_names_check" CHECK(length(trim("payment_methods"."name_bn")) > 0 AND length(trim("payment_methods"."name_en")) > 0),
	CONSTRAINT "payment_methods_account_type_check" CHECK("payment_methods"."account_type" IS NULL OR "payment_methods"."account_type" IN ('personal', 'agent', 'merchant')),
	CONSTRAINT "payment_methods_fee_type_check" CHECK("payment_methods"."fee_type" IN ('none', 'fixed', 'percent')),
	CONSTRAINT "payment_methods_fee_check" CHECK("payment_methods"."fee_value" >= 0 AND ("payment_methods"."fee_type" <> 'none' OR "payment_methods"."fee_value" = 0) AND ("payment_methods"."fee_type" <> 'percent' OR "payment_methods"."fee_value" <= 10000)),
	CONSTRAINT "payment_methods_cod_check" CHECK("payment_methods"."kind" <> 'cod' OR ("payment_methods"."code" = 'cod' AND "payment_methods"."fee_type" = 'none' AND "payment_methods"."merchant_number" IS NULL AND "payment_methods"."account_type" IS NULL)),
	CONSTRAINT "payment_methods_enabled_manual_check" CHECK("payment_methods"."kind" = 'cod' OR "payment_methods"."enabled" = 0 OR (length(trim(coalesce("payment_methods"."merchant_number", ''))) > 0 AND "payment_methods"."account_type" IS NOT NULL AND length(trim(coalesce("payment_methods"."instructions_bn", ''))) > 0 AND length(trim(coalesce("payment_methods"."instructions_en", ''))) > 0))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_payment_methods_cod` ON `payment_methods` (`kind`) WHERE "payment_methods"."kind" = 'cod';--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`kind` text DEFAULT 'charge' NOT NULL,
	`provider` text DEFAULT 'cod' NOT NULL,
	`transaction_id` text,
	`method_name_bn` text,
	`method_name_en` text,
	`merchant_number_snapshot` text,
	`sender_number` text,
	`verified_by_user_id` text,
	`verified_at` text,
	`verify_note` text,
	`return_id` text,
	`amount` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`paid_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`provider`) REFERENCES `payment_methods`(`code`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`verified_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`return_id`) REFERENCES `order_returns`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "payments_amount_check" CHECK("payments"."amount" >= 0),
	CONSTRAINT "payments_kind_check" CHECK("payments"."kind" IN ('charge', 'refund')),
	CONSTRAINT "payments_status_check" CHECK("payments"."status" IN ('pending', 'paid', 'failed', 'refunded', 'cancelled')),
	CONSTRAINT "payments_manual_fields_check" CHECK("payments"."kind" = 'refund' OR "payments"."provider" = 'cod' OR ("payments"."sender_number" IS NOT NULL AND "payments"."transaction_id" IS NOT NULL)),
	CONSTRAINT "payments_verified_check" CHECK("payments"."kind" = 'refund' OR "payments"."provider" = 'cod' OR "payments"."status" NOT IN ('paid', 'failed') OR "payments"."verified_at" IS NOT NULL),
	CONSTRAINT "payments_kind_status_check" CHECK(("payments"."kind" = 'charge' AND "payments"."status" <> 'refunded') OR ("payments"."kind" = 'refund' AND "payments"."status" <> 'paid'))
);
--> statement-breakpoint
CREATE INDEX `idx_payments_order` ON `payments` (`order_id`,`kind`,`status`);--> statement-breakpoint
CREATE INDEX `idx_payments_verified_by` ON `payments` (`verified_by_user_id`);--> statement-breakpoint
CREATE INDEX `idx_payments_return` ON `payments` (`return_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_payments_provider_txn` ON `payments` (`provider`,`transaction_id`) WHERE "payments"."transaction_id" IS NOT NULL;--> statement-breakpoint
CREATE TABLE `product_images` (
	`id` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`url` text NOT NULL,
	`alt_text` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_product_images_product` ON `product_images` (`product_id`,`sort_order`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_product_images_primary` ON `product_images` (`product_id`) WHERE "product_images"."is_primary" = 1;--> statement-breakpoint
CREATE UNIQUE INDEX `uq_product_images_id_product` ON `product_images` (`id`,`product_id`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`category_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`is_perishable` integer DEFAULT false NOT NULL,
	`is_organic` integer DEFAULT false NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "products_status_check" CHECK("products"."status" IN ('active', 'draft', 'archived'))
);
--> statement-breakpoint
CREATE INDEX `idx_products_category_status` ON `products` (`category_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_products_status` ON `products` (`status`);--> statement-breakpoint
CREATE TABLE `storefront_products` (
	`id` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`slug` text NOT NULL,
	`display_title` text,
	`short_description` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`published_at` text,
	`is_featured` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`seo_title` text,
	`seo_description` text,
	`seo_keywords` text,
	`canonical_url` text,
	`og_title` text,
	`og_description` text,
	`og_image` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "storefront_products_slug_check" CHECK(length("storefront_products"."slug") > 0 AND "storefront_products"."slug" = lower("storefront_products"."slug") AND "storefront_products"."slug" NOT GLOB '*[ /?#]*'),
	CONSTRAINT "storefront_products_status_check" CHECK("storefront_products"."status" IN ('draft', 'published', 'archived'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `storefront_products_product_id_unique` ON `storefront_products` (`product_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `storefront_products_slug_unique` ON `storefront_products` (`slug`);--> statement-breakpoint
CREATE INDEX `idx_storefront_products_status_featured` ON `storefront_products` (`status`,`is_featured`,`sort_order`);--> statement-breakpoint
CREATE TABLE `order_return_items` (
	`id` text PRIMARY KEY NOT NULL,
	`return_id` text NOT NULL,
	`order_item_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`disposition` text NOT NULL,
	FOREIGN KEY (`return_id`) REFERENCES `order_returns`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`order_item_id`) REFERENCES `order_items`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "order_return_items_quantity_check" CHECK("order_return_items"."quantity" > 0),
	CONSTRAINT "order_return_items_disposition_check" CHECK("order_return_items"."disposition" IN ('restock', 'damaged'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_order_return_items_return_item` ON `order_return_items` (`return_id`,`order_item_id`);--> statement-breakpoint
CREATE INDEX `idx_order_return_items_item` ON `order_return_items` (`order_item_id`);--> statement-breakpoint
CREATE TABLE `order_returns` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`actor_user_id` text,
	`note` text,
	`refund_override_reason` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`actor_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "order_returns_override_reason_check" CHECK("order_returns"."refund_override_reason" IS NULL OR length(trim("order_returns"."refund_override_reason")) > 0)
);
--> statement-breakpoint
CREATE INDEX `idx_order_returns_order` ON `order_returns` (`order_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_order_returns_actor` ON `order_returns` (`actor_user_id`);--> statement-breakpoint
CREATE TABLE `store_profile` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`hotline` text DEFAULT '' NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`country` text DEFAULT 'Bangladesh' NOT NULL,
	`bin_number` text,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "store_profile_single_row" CHECK("store_profile"."id" = 1),
	CONSTRAINT "store_profile_bin_check" CHECK("store_profile"."bin_number" IS NULL OR (length("store_profile"."bin_number") BETWEEN 1 AND 40 AND "store_profile"."bin_number" = trim("store_profile"."bin_number")))
);
--> statement-breakpoint
CREATE TABLE `storefront_homepage` (
	`id` integer PRIMARY KEY NOT NULL,
	`announcement_text` text DEFAULT '' NOT NULL,
	`hero_badge` text DEFAULT '' NOT NULL,
	`hero_title` text DEFAULT '' NOT NULL,
	`hero_subtitle` text DEFAULT '' NOT NULL,
	`free_delivery_text` text DEFAULT '' NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "storefront_homepage_single_row" CHECK("storefront_homepage"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `tracking_events` (
	`event` text PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	CONSTRAINT "tracking_events_event_check" CHECK("tracking_events"."event" IN ('PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Purchase'))
);
--> statement-breakpoint
CREATE TABLE `tracking_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`meta_pixel_id` text DEFAULT '' NOT NULL,
	`meta_test_event_code` text DEFAULT '' NOT NULL,
	`meta_enabled` integer DEFAULT false NOT NULL,
	`google_analytics_id` text DEFAULT '' NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "tracking_settings_single_row" CHECK("tracking_settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `stock_movements` (
	`id` text PRIMARY KEY NOT NULL,
	`variant_id` text NOT NULL,
	`delta` integer NOT NULL,
	`reason` text NOT NULL,
	`order_id` text,
	`note` text,
	`actor_user_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`variant_id`) REFERENCES `variants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`actor_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "stock_movements_delta_check" CHECK("stock_movements"."delta" <> 0),
	CONSTRAINT "stock_movements_reason_check" CHECK("stock_movements"."reason" IN ('count', 'received', 'damaged', 'expired', 'correction', 'order', 'cancel', 'refund')),
	CONSTRAINT "stock_movements_reason_rules_check" CHECK(("stock_movements"."reason" = 'order' AND "stock_movements"."delta" < 0 AND "stock_movements"."order_id" IS NOT NULL)
        OR ("stock_movements"."reason" IN ('cancel', 'refund') AND "stock_movements"."delta" > 0 AND "stock_movements"."order_id" IS NOT NULL)
        OR ("stock_movements"."reason" = 'received' AND "stock_movements"."delta" > 0 AND "stock_movements"."order_id" IS NULL)
        OR ("stock_movements"."reason" IN ('damaged', 'expired') AND "stock_movements"."delta" < 0 AND "stock_movements"."order_id" IS NULL)
        OR ("stock_movements"."reason" IN ('count', 'correction') AND "stock_movements"."order_id" IS NULL))
);
--> statement-breakpoint
CREATE INDEX `idx_stock_movements_variant` ON `stock_movements` (`variant_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_stock_movements_order` ON `stock_movements` (`order_id`);--> statement-breakpoint
CREATE TABLE `units` (
	`id` text PRIMARY KEY NOT NULL,
	`dimension` text NOT NULL,
	`code` text NOT NULL,
	`name_bn` text NOT NULL,
	`name_en` text NOT NULL,
	`symbol_bn` text NOT NULL,
	`symbol_en` text NOT NULL,
	`factor` integer NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "units_dimension_check" CHECK("units"."dimension" IN ('weight', 'volume', 'count', 'pack')),
	CONSTRAINT "units_factor_check" CHECK("units"."factor" > 0),
	CONSTRAINT "units_status_check" CHECK("units"."status" IN ('active', 'inactive')),
	CONSTRAINT "units_code_check" CHECK(length("units"."code") > 0 AND "units"."code" = lower("units"."code") AND "units"."code" NOT GLOB '*[ /?#]*')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `units_code_unique` ON `units` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_units_base` ON `units` (`dimension`) WHERE "units"."factor" = 1;--> statement-breakpoint
CREATE TABLE `variant_option_values` (
	`variant_id` text NOT NULL,
	`option_id` text NOT NULL,
	`option_value_id` text NOT NULL,
	PRIMARY KEY(`variant_id`, `option_id`),
	FOREIGN KEY (`variant_id`) REFERENCES `variants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`option_id`,`option_value_id`) REFERENCES `option_values`(`option_id`,`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_variant_option_values_value` ON `variant_option_values` (`option_id`,`option_value_id`);--> statement-breakpoint
CREATE TABLE `variants` (
	`id` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`sku` text NOT NULL,
	`barcode` text,
	`price` integer NOT NULL,
	`compare_at_price` integer,
	`cost_price` integer,
	`unit_id` text NOT NULL,
	`unit_quantity` real DEFAULT 1 NOT NULL,
	`stock_quantity` integer DEFAULT 0 NOT NULL,
	`low_stock_threshold` integer DEFAULT 10 NOT NULL,
	`continue_selling` integer DEFAULT false NOT NULL,
	`approximate_weight` integer DEFAULT false NOT NULL,
	`image_id` text,
	`status` text DEFAULT 'active' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`image_id`,`product_id`) REFERENCES `product_images`(`id`,`product_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "variants_price_check" CHECK("variants"."price" >= 0),
	CONSTRAINT "variants_compare_at_price_check" CHECK("variants"."compare_at_price" IS NULL OR "variants"."compare_at_price" >= "variants"."price"),
	CONSTRAINT "variants_cost_price_check" CHECK("variants"."cost_price" IS NULL OR "variants"."cost_price" >= 0),
	CONSTRAINT "variants_unit_quantity_check" CHECK("variants"."unit_quantity" > 0),
	CONSTRAINT "variants_stock_quantity_check" CHECK("variants"."stock_quantity" >= 0 OR "variants"."continue_selling" = 1),
	CONSTRAINT "variants_low_stock_threshold_check" CHECK("variants"."low_stock_threshold" >= 0),
	CONSTRAINT "variants_status_check" CHECK("variants"."status" IN ('active', 'archived')),
	CONSTRAINT "variants_sku_check" CHECK(length(trim("variants"."sku")) > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `variants_sku_unique` ON `variants` (`sku`);--> statement-breakpoint
CREATE UNIQUE INDEX `variants_barcode_unique` ON `variants` (`barcode`);--> statement-breakpoint
CREATE INDEX `idx_variants_product` ON `variants` (`product_id`,`position`);--> statement-breakpoint
CREATE INDEX `idx_variants_unit` ON `variants` (`unit_id`);--> statement-breakpoint
CREATE INDEX `idx_variants_image` ON `variants` (`image_id`);