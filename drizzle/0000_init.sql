CREATE TABLE `sofa_episode_watch` (
	`show_id` integer NOT NULL,
	`season` integer NOT NULL,
	`episode` integer NOT NULL,
	`watched_by` integer,
	`watched_at` text NOT NULL,
	PRIMARY KEY(`show_id`, `season`, `episode`),
	FOREIGN KEY (`watched_by`) REFERENCES `sofa_user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `sofa_list_episode_watch` (
	`list_id` integer NOT NULL,
	`show_id` integer NOT NULL,
	`season` integer NOT NULL,
	`episode` integer NOT NULL,
	`watched_by` integer,
	`watched_at` text NOT NULL,
	PRIMARY KEY(`list_id`, `show_id`, `season`, `episode`),
	FOREIGN KEY (`list_id`) REFERENCES `sofa_media_list`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`watched_by`) REFERENCES `sofa_user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `sofa_list_item` (
	`list_id` integer NOT NULL,
	`item_id` integer NOT NULL,
	`name` text NOT NULL,
	`subtitle` text,
	`poster` text,
	`watchable_on` text DEFAULT '[]' NOT NULL,
	`to_rent` integer DEFAULT false NOT NULL,
	`genres` text DEFAULT '[]' NOT NULL,
	`rating` real,
	`added_by` integer,
	`added_at` text NOT NULL,
	`started_at` text,
	`next_season` integer,
	`next_episode` integer,
	`next_name` text,
	`next_air_date` text,
	`next_still` text,
	`watched_at` text,
	`seen_at` text,
	`checked_at` text,
	`latest_aired` text,
	PRIMARY KEY(`list_id`, `item_id`),
	FOREIGN KEY (`list_id`) REFERENCES `sofa_media_list`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`added_by`) REFERENCES `sofa_user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `sofa_list_item_added_idx` ON `sofa_list_item` (`list_id`,`added_at`);--> statement-breakpoint
CREATE TABLE `sofa_media_list` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`owner_id` integer,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `sofa_user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sofa_media_list_owner_idx` ON `sofa_media_list` (`owner_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `sofa_push_subscription` (
	`endpoint` text PRIMARY KEY NOT NULL,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL,
	`user_id` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `sofa_user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `sofa_rating` (
	`imdb_id` text PRIMARY KEY NOT NULL,
	`imdb` real,
	`imdb_votes` integer,
	`rotten_tomatoes` integer,
	`metacritic` integer,
	`fetched_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sofa_service` (
	`provider_id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`logo` text,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sofa_session` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `sofa_user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sofa_session_user_idx` ON `sofa_session` (`user_id`);--> statement-breakpoint
CREATE TABLE `sofa_user` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sofa_user_email_unique` ON `sofa_user` (`email`);--> statement-breakpoint
CREATE TABLE `sofa_watchlist` (
	`kind` text NOT NULL,
	`tmdb_id` integer NOT NULL,
	`name` text NOT NULL,
	`years` text,
	`poster` text,
	`watchable_on` text NOT NULL,
	`to_rent` integer DEFAULT false NOT NULL,
	`genres` text DEFAULT '[]' NOT NULL,
	`added_by` integer,
	`added_at` text NOT NULL,
	`next_season` integer,
	`next_episode` integer,
	`next_name` text,
	`next_air_date` text,
	`next_still` text,
	`watched_at` text,
	`seen_at` text,
	`checked_at` text,
	`latest_aired` text,
	PRIMARY KEY(`kind`, `tmdb_id`),
	FOREIGN KEY (`added_by`) REFERENCES `sofa_user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `sofa_watchlist_added_idx` ON `sofa_watchlist` (`added_at`);--> statement-breakpoint
INSERT INTO `sofa_media_list` (`id`, `name`, `kind`, `owner_id`, `sort_order`, `created_at`) VALUES
	(1, 'Together · TV', 'tv', NULL, 0, '2026-01-01T00:00:00.000Z'),
	(2, 'Together · Films', 'movie', NULL, 1, '2026-01-01T00:00:00.000Z');
