CREATE TABLE `rush_best` (
	`player` text PRIMARY KEY NOT NULL,
	`entry` text NOT NULL,
	`initials` text NOT NULL,
	`score` integer NOT NULL,
	`yards` integer NOT NULL,
	`posted` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `by_points` ON `rush_best` (`score`,`yards`,`posted`,`entry`);--> statement-breakpoint
CREATE TABLE `rush_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`player` text NOT NULL,
	`created` integer NOT NULL,
	`seed` integer NOT NULL,
	`posted` integer,
	`initials` text,
	`score` integer,
	`yards` integer
);
--> statement-breakpoint
CREATE INDEX `ticket_age` ON `rush_runs` (`created`);