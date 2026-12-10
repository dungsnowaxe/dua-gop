CREATE TABLE `contact` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "contact_name_check" CHECK("contact"."name" <> '')
);
--> statement-breakpoint
CREATE INDEX `contact_account_idx` ON `contact` (`account_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `contact_account_id_idx` ON `contact` (`account_id`,`id`);--> statement-breakpoint
CREATE TABLE `joined_plan` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`name` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`interval_months` integer NOT NULL,
	`due_anchor` text NOT NULL,
	`recipient_contact_id` text NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`,`recipient_contact_id`) REFERENCES `contact`(`account_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "joined_plan_currency_check" CHECK("joined_plan"."currency" IN ('VND', 'USD')),
	CONSTRAINT "joined_plan_amount_check" CHECK("joined_plan"."amount_minor" >= 0),
	CONSTRAINT "joined_plan_interval_check" CHECK("joined_plan"."interval_months" >= 1)
);
--> statement-breakpoint
CREATE INDEX `joined_plan_account_idx` ON `joined_plan` (`account_id`);--> statement-breakpoint
CREATE INDEX `joined_plan_recipient_idx` ON `joined_plan` (`recipient_contact_id`);