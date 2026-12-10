CREATE TABLE `hosted_member` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`plan_id` text NOT NULL,
	`contact_id` text NOT NULL,
	`share` text NOT NULL,
	`amount_minor` integer,
	`joined_on` text NOT NULL,
	FOREIGN KEY (`account_id`,`plan_id`) REFERENCES `hosted_plan`(`account_id`,`plan_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`,`contact_id`) REFERENCES `contact`(`account_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "hosted_member_share_check" CHECK(("hosted_member"."share" = 'fixed' AND "hosted_member"."amount_minor" IS NOT NULL AND "hosted_member"."amount_minor" >= 0) OR ("hosted_member"."share" IN ('equal', 'exempt') AND "hosted_member"."amount_minor" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hosted_member_contact_idx` ON `hosted_member` (`account_id`,`plan_id`,`contact_id`);--> statement-breakpoint
CREATE INDEX `hosted_member_workspace_contact_idx` ON `hosted_member` (`account_id`,`contact_id`);--> statement-breakpoint
CREATE TABLE `hosted_plan` (
	`account_id` text NOT NULL,
	`plan_id` text NOT NULL,
	`collection_anchor` text NOT NULL,
	`cadence` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`stopped_on` text,
	PRIMARY KEY(`account_id`, `plan_id`),
	FOREIGN KEY (`account_id`,`plan_id`) REFERENCES `subscription`(`account_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "hosted_cadence_check" CHECK("hosted_plan"."cadence" IN ('monthly', 'match_billing')),
	CONSTRAINT "hosted_stop_check" CHECK(("hosted_plan"."status" = 'active' AND "hosted_plan"."stopped_on" IS NULL) OR ("hosted_plan"."status" IN ('paused', 'cancelled') AND "hosted_plan"."stopped_on" IS NOT NULL))
);
--> statement-breakpoint
DROP INDEX `subscription_account_idx`;--> statement-breakpoint
CREATE UNIQUE INDEX `subscription_account_id_idx` ON `subscription` (`account_id`,`id`);