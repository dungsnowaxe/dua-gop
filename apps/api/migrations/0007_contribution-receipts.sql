CREATE TABLE `contribution_receipt` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`plan_id` text NOT NULL,
	`member_id` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`received_on` text NOT NULL,
	`method` text NOT NULL,
	`note` text,
	`idempotency_key` text NOT NULL,
	`created_at` integer NOT NULL,
	`voided_at` integer,
	FOREIGN KEY (`account_id`,`plan_id`,`member_id`) REFERENCES `hosted_member`(`account_id`,`plan_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "contribution_receipt_amount_check" CHECK(typeof("contribution_receipt"."amount_minor") = 'integer' AND "contribution_receipt"."amount_minor" > 0),
	CONSTRAINT "contribution_receipt_currency_check" CHECK("contribution_receipt"."currency" IN ('VND', 'USD')),
	CONSTRAINT "contribution_receipt_method_check" CHECK("contribution_receipt"."method" IN ('vietqr', 'bank', 'cash', 'other'))
);
--> statement-breakpoint
CREATE INDEX `contribution_receipt_member_idx` ON `contribution_receipt` (`account_id`,`member_id`,`received_on`);--> statement-breakpoint
CREATE UNIQUE INDEX `contribution_receipt_idempotency_idx` ON `contribution_receipt` (`account_id`,`idempotency_key`);--> statement-breakpoint
CREATE TABLE `receipt_allocation` (
	`receipt_id` text NOT NULL,
	`account_id` text NOT NULL,
	`member_id` text NOT NULL,
	`starts_on` text NOT NULL,
	`fee_minor` integer NOT NULL,
	`allocated_minor` integer NOT NULL,
	PRIMARY KEY(`receipt_id`, `starts_on`),
	FOREIGN KEY (`receipt_id`) REFERENCES `contribution_receipt`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "receipt_allocation_amount_check" CHECK(typeof("receipt_allocation"."allocated_minor") = 'integer' AND typeof("receipt_allocation"."fee_minor") = 'integer' AND "receipt_allocation"."allocated_minor" > 0 AND "receipt_allocation"."allocated_minor" <= "receipt_allocation"."fee_minor")
);
--> statement-breakpoint
CREATE INDEX `receipt_allocation_member_idx` ON `receipt_allocation` (`account_id`,`member_id`,`starts_on`);--> statement-breakpoint
ALTER TABLE `hosted_member` ADD `ledger_rev` text;--> statement-breakpoint
CREATE UNIQUE INDEX `hosted_member_scope_idx` ON `hosted_member` (`account_id`,`plan_id`,`id`);