CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`timezone` text DEFAULT 'Asia/Saigon' NOT NULL,
	`locale` text DEFAULT 'vi-VN' NOT NULL,
	`plan` text DEFAULT 'free' NOT NULL,
	`plan_status` text DEFAULT 'active' NOT NULL,
	`entitlements` text DEFAULT '{}' NOT NULL,
	`billing_provider` text,
	`billing_customer_id` text,
	CONSTRAINT "account_plan_check" CHECK("account"."plan" IN ('free', 'pro')),
	CONSTRAINT "account_plan_status_check" CHECK("account"."plan_status" IN ('active', 'past_due', 'canceled', 'comped')),
	CONSTRAINT "account_billing_provider_check" CHECK("account"."billing_provider" IN ('payos', 'polar', 'paddle'))
);
--> statement-breakpoint
CREATE TABLE `account_member` (
	`account_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	PRIMARY KEY(`account_id`, `user_id`),
	FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "account_member_role_check" CHECK("account_member"."role" IN ('owner', 'co_owner'))
);
--> statement-breakpoint
CREATE INDEX `account_member_user_idx` ON `account_member` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `account_member_one_owner_idx` ON `account_member` (`account_id`) WHERE "account_member"."role" = 'owner';--> statement-breakpoint
CREATE TABLE `signup_invite` (
	`email` text PRIMARY KEY NOT NULL,
	`created_by` text,
	`redeemed_at` integer,
	CONSTRAINT "signup_invite_email_check" CHECK("signup_invite"."email" <> '' AND "signup_invite"."email" = lower(trim("signup_invite"."email")))
);
