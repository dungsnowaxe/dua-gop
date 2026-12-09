CREATE TABLE `subscription` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`name` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`interval_months` integer NOT NULL,
	`renewal_anchor` text NOT NULL,
	`payment_method` text NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "subscription_currency_check" CHECK("subscription"."currency" IN ('VND', 'USD')),
	CONSTRAINT "subscription_amount_check" CHECK("subscription"."amount_minor" >= 0),
	CONSTRAINT "subscription_interval_check" CHECK("subscription"."interval_months" >= 1)
);
--> statement-breakpoint
CREATE INDEX `subscription_account_idx` ON `subscription` (`account_id`);