CREATE TABLE `assignments` (
	`id` text PRIMARY KEY NOT NULL,
	`profile` text NOT NULL,
	`day` integer NOT NULL,
	`position` integer NOT NULL,
	`problem` text NOT NULL,
	`payload` text NOT NULL,
	`seed` text NOT NULL,
	FOREIGN KEY (`profile`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `assignment_position` ON `assignments` (`profile`,`day`,`position`);--> statement-breakpoint
CREATE TABLE `audit` (
	`id` text PRIMARY KEY NOT NULL,
	`at` text NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`target` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `classifications` (
	`id` text PRIMARY KEY NOT NULL,
	`level` text NOT NULL,
	`eligible` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `jornadas` (
	`number` integer PRIMARY KEY NOT NULL,
	`opens` text NOT NULL,
	`closes` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`control` text NOT NULL,
	`role` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_control_unique` ON `profiles` (`control`);--> statement-breakpoint
CREATE UNIQUE INDEX `profile_email_role` ON `profiles` (`email`,`role`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`assignment` text NOT NULL,
	`batch` text NOT NULL,
	`attempt` integer NOT NULL,
	`name` text NOT NULL,
	`sha` text NOT NULL,
	`size` integer NOT NULL,
	`received` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`technical` integer,
	`documentation` integer,
	`rubric` text,
	`feedback` text,
	`lease` text,
	`leased_until` text,
	FOREIGN KEY (`assignment`) REFERENCES `assignments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `submission_attempt` ON `submissions` (`assignment`,`attempt`);