CREATE TABLE `evaluator_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`submission` text,
	`kind` text NOT NULL,
	`digest` text,
	`detail` text NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `submissions` ADD `infra_failures` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `submissions` ADD `retry_after` text;--> statement-breakpoint
ALTER TABLE `submissions` ADD `technical_detail` text;