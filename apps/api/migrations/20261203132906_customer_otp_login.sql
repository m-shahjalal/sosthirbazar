CREATE TABLE `customer_otp_challenges` (
	`phone` text PRIMARY KEY NOT NULL,
	`code_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`locked_until` text,
	`sent_at` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "customer_otp_challenges_phone_check" CHECK(length("customer_otp_challenges"."phone") = 14 AND "customer_otp_challenges"."phone" GLOB '+8801[3-9]*'),
	CONSTRAINT "customer_otp_challenges_hash_check" CHECK(length("customer_otp_challenges"."code_hash") = 64),
	CONSTRAINT "customer_otp_challenges_attempts_check" CHECK("customer_otp_challenges"."attempts" BETWEEN 0 AND 5)
);
--> statement-breakpoint
CREATE TABLE `customer_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`customer_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "customer_sessions_hash_check" CHECK(length("customer_sessions"."token_hash") = 64)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customer_sessions_token_hash_unique` ON `customer_sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `idx_customer_sessions_customer` ON `customer_sessions` (`customer_id`);--> statement-breakpoint
CREATE INDEX `idx_customer_sessions_expires` ON `customer_sessions` (`expires_at`);--> statement-breakpoint
ALTER TABLE `customers` ADD `account_created_at` text;