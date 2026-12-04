PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_tracking_events` (
	`event` text PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	CONSTRAINT "tracking_events_event_check" CHECK("__new_tracking_events"."event" IN ('PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Purchase', 'Search', 'AddPaymentInfo', 'AddToWishlist', 'CompleteRegistration'))
);
--> statement-breakpoint
INSERT INTO `__new_tracking_events`("event", "enabled") SELECT "event", "enabled" FROM `tracking_events`;--> statement-breakpoint
DROP TABLE `tracking_events`;--> statement-breakpoint
ALTER TABLE `__new_tracking_events` RENAME TO `tracking_events`;--> statement-breakpoint
PRAGMA foreign_keys=ON;