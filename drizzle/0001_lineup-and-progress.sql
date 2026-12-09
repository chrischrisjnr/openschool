CREATE TABLE `assessments` (
	`id` text PRIMARY KEY NOT NULL,
	`school_id` text NOT NULL,
	`student_id` text NOT NULL,
	`kind` text NOT NULL,
	`subject` text NOT NULL,
	`taken_on` text NOT NULL,
	`year_level` integer NOT NULL,
	`score` integer,
	`level` text,
	`period` text,
	`source` text DEFAULT 'manual' NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `assessments_student_idx` ON `assessments` (`student_id`,`kind`);--> statement-breakpoint
CREATE INDEX `assessments_school_idx` ON `assessments` (`school_id`,`kind`,`taken_on`);--> statement-breakpoint
CREATE TABLE `mentor_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`author_id` text,
	`category` text NOT NULL,
	`body` text NOT NULL,
	`follow_up_on` text,
	`resolved` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `mentor_notes_student_idx` ON `mentor_notes` (`student_id`);--> statement-breakpoint
CREATE TABLE `placement_links` (
	`id` text PRIMARY KEY NOT NULL,
	`round_id` text NOT NULL,
	`student_id` text NOT NULL,
	`other_id` text NOT NULL,
	`kind` text NOT NULL,
	`rank` integer DEFAULT 1 NOT NULL,
	`reason` text,
	`created_by` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`round_id`) REFERENCES `placement_rounds`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`other_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `placement_links_round_idx` ON `placement_links` (`round_id`,`kind`);--> statement-breakpoint
CREATE TABLE `placement_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`round_id` text NOT NULL,
	`student_id` text NOT NULL,
	`user_id` text,
	`body` text NOT NULL,
	`considered` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`round_id`) REFERENCES `placement_rounds`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `placement_requests_round_idx` ON `placement_requests` (`round_id`,`student_id`);--> statement-breakpoint
CREATE TABLE `placement_rounds` (
	`id` text PRIMARY KEY NOT NULL,
	`school_id` text NOT NULL,
	`name` text NOT NULL,
	`from_year_level` integer NOT NULL,
	`class_names` text NOT NULL,
	`friends_per_student` integer DEFAULT 3 NOT NULL,
	`students_open` integer DEFAULT true NOT NULL,
	`families_open` integer DEFAULT true NOT NULL,
	`status` text DEFAULT 'collecting' NOT NULL,
	`created_by` text,
	`finalised_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `placement_rounds_school_idx` ON `placement_rounds` (`school_id`);--> statement-breakpoint
CREATE TABLE `placement_students` (
	`round_id` text NOT NULL,
	`student_id` text NOT NULL,
	`gender` text,
	`academic` integer,
	`learning_support` integer DEFAULT false NOT NULL,
	`behaviour` integer DEFAULT false NOT NULL,
	`eal` integer DEFAULT false NOT NULL,
	`notes` text,
	`placed_class` integer,
	`locked` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`round_id`, `student_id`),
	FOREIGN KEY (`round_id`) REFERENCES `placement_rounds`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `wellbeing_checkins` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`week_of` text NOT NULL,
	`mood` integer NOT NULL,
	`note` text,
	`recorded_by` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recorded_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `wellbeing_student_week_idx` ON `wellbeing_checkins` (`student_id`,`week_of`);