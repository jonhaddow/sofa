import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { KINDS } from '../../titles.ts';

// Days are UK dates as YYYY-MM-DD text; times are ISO timestamps.

/** People who can sign in (Google accounts). */
export const user = sqliteTable('sofa_user', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	email: text('email').notNull().unique(),
	name: text('name').notNull()
});

export type User = typeof user.$inferSelect;

/** Signed-in sessions. The id is the SHA-256 of the cookie's token, never the token itself. */
export const session = sqliteTable(
	'sofa_session',
	{
		id: text('id').primaryKey(),
		userId: integer('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		expiresAt: text('expires_at').notNull()
	},
	(t) => [index('sofa_session_user_idx').on(t.userId)]
);

/** Devices that asked for push notifications (one row per browser/phone). */
export const pushSubscription = sqliteTable('sofa_push_subscription', {
	endpoint: text('endpoint').primaryKey(),
	p256dh: text('p256dh').notNull(),
	auth: text('auth').notNull(),
	userId: integer('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	createdAt: text('created_at').notNull()
});

/**
 * IMDb, Rotten Tomatoes and Metacritic scores from OMDb, by IMDb id. Kept for a
 * week, so a title's page doesn't use one of the free key's 1,000 daily lookups
 * each time it opens.
 */
export const rating = sqliteTable('sofa_rating', {
	imdbId: text('imdb_id').primaryKey(),
	/** Out of 10, e.g. 8.7. */
	imdb: real('imdb'),
	imdbVotes: integer('imdb_votes'),
	/** Percent. */
	rottenTomatoes: integer('rotten_tomatoes'),
	/** Out of 100. */
	metacritic: integer('metacritic'),
	fetchedAt: text('fetched_at').notNull()
});

export type Rating = typeof rating.$inferSelect;

/** The streaming services the household has (TMDB's provider ids). */
export const service = sqliteTable('sofa_service', {
	providerId: integer('provider_id').primaryKey(),
	name: text('name').notNull(),
	logo: text('logo'),
	sortOrder: integer('sort_order').notNull().default(0)
});

/**
 * Films and shows the household wants to watch or has seen: one shared list,
 * split by `isSeen` (watchlist.ts). Name, poster and where to watch are copied
 * from TMDB, so the list loads without calling it; where to watch is refreshed
 * whenever the title's page opens.
 */
export const watchlist = sqliteTable(
	'sofa_watchlist',
	{
		kind: text('kind', { enum: KINDS }).notNull(),
		tmdbId: integer('tmdb_id').notNull(),
		name: text('name').notNull(),
		years: text('years'),
		poster: text('poster'),
		/** Ids of the services showing it at no extra cost (JSON array). */
		watchableOn: text('watchable_on', { mode: 'json' }).$type<number[]>().notNull(),
		/** Somewhere rents or sells it (so it's out, not just in cinemas or coming). */
		toRent: integer('to_rent', { mode: 'boolean' }).notNull().default(false),
		/** Film and TV genres in one set of names (`listGenres`), for the filter. */
		genres: text('genres', { mode: 'json' }).$type<string[]>().notNull().default([]),
		addedBy: integer('added_by').references(() => user.id, { onDelete: 'set null' }),
		addedAt: text('added_at').notNull(),
		// Shows: the episode after the latest one watched (episodes.ts), copied so
		// Up next loads without TMDB. Null before any are watched, or when caught up.
		nextSeason: integer('next_season'),
		nextEpisode: integer('next_episode'),
		nextName: text('next_name'),
		/** UK date, YYYY-MM-DD; null if not announced. */
		nextAirDate: text('next_air_date'),
		nextStill: text('next_still'),
		/** When an episode was last ticked: Up next puts the latest first. */
		watchedAt: text('watched_at'),
		/** Films: when marked seen. Shows are seen by their episodes (`isSeen`). */
		seenAt: text('seen_at'),
		/** When the hourly check (alerts.ts) last looked at it on TMDB. */
		checkedAt: text('checked_at'),
		/** Shows: the latest episode out when last checked ("3x4"), to spot new ones. */
		latestAired: text('latest_aired')
	},
	(t) => [
		primaryKey({ columns: [t.kind, t.tmdbId] }),
		index('sofa_watchlist_added_idx').on(t.addedAt)
	]
);

export type WatchlistRow = typeof watchlist.$inferSelect;

/** Legacy shared episode table (kept for zero-downtime deploy; replaced by list_episode_watch). */
export const episodeWatch = sqliteTable(
	'sofa_episode_watch',
	{
		showId: integer('show_id').notNull(),
		season: integer('season').notNull(),
		episode: integer('episode').notNull(),
		watchedBy: integer('watched_by').references(() => user.id, { onDelete: 'set null' }),
		watchedAt: text('watched_at').notNull()
	},
	(t) => [primaryKey({ columns: [t.showId, t.season, t.episode] })]
);

/**
 * Custom lists: each list holds one media kind (movie or tv) and is either
 * shared with the whole household (ownerId = null) or private to one user.
 */
export const mediaList = sqliteTable(
	'sofa_media_list',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		name: text('name').notNull(),
		kind: text('kind', { enum: KINDS }).notNull(),
		/** Null means shared with the household; otherwise private to this user. */
		ownerId: integer('owner_id').references(() => user.id, { onDelete: 'cascade' }),
		sortOrder: integer('sort_order').notNull().default(0),
		createdAt: text('created_at').notNull()
	},
	(t) => [index('sofa_media_list_owner_idx').on(t.ownerId, t.sortOrder)]
);

export type MediaList = typeof mediaList.$inferSelect;

/**
 * Items in a list (films or shows). Metadata is copied from TMDB so lists load
 * without calling external APIs.
 */
export const listItem = sqliteTable(
	'sofa_list_item',
	{
		listId: integer('list_id')
			.notNull()
			.references(() => mediaList.id, { onDelete: 'cascade' }),
		/** TMDB id. */
		itemId: integer('item_id').notNull(),
		name: text('name').notNull(),
		/** Years ("2022–", "2024"). */
		subtitle: text('subtitle'),
		/** TMDB relative path ("/abc.jpg"). */
		poster: text('poster'),
		/** Ids of streaming services showing it at no extra cost. */
		watchableOn: text('watchable_on', { mode: 'json' }).$type<number[]>().notNull().default([]),
		/** Films: somewhere rents or sells it. */
		toRent: integer('to_rent', { mode: 'boolean' }).notNull().default(false),
		/** Genres for filtering. */
		genres: text('genres', { mode: 'json' }).$type<string[]>().notNull().default([]),
		/** IMDb rating (0–10). */
		rating: real('rating'),
		addedBy: integer('added_by').references(() => user.id, { onDelete: 'set null' }),
		addedAt: text('added_at').notNull(),
		/** Legacy column (kept for zero-downtime deploy). */
		startedAt: text('started_at'),
		// Shows: next episode after the latest watched in this list.
		nextSeason: integer('next_season'),
		nextEpisode: integer('next_episode'),
		nextName: text('next_name'),
		/** UK date, YYYY-MM-DD; null if not announced. */
		nextAirDate: text('next_air_date'),
		nextStill: text('next_still'),
		/** Shows: when an episode was last ticked in this list. */
		watchedAt: text('watched_at'),
		/** Films: when marked Seen. */
		seenAt: text('seen_at'),
		/** When the hourly check last looked at it on TMDB. */
		checkedAt: text('checked_at'),
		/** Shows: latest episode out when last checked ("3x4"). */
		latestAired: text('latest_aired')
	},
	(t) => [
		primaryKey({ columns: [t.listId, t.itemId] }),
		index('sofa_list_item_added_idx').on(t.listId, t.addedAt)
	]
);

export type ListItemRow = typeof listItem.$inferSelect;

/** Episodes watched for a show, scoped to a specific TV list. */
export const listEpisodeWatch = sqliteTable(
	'sofa_list_episode_watch',
	{
		listId: integer('list_id')
			.notNull()
			.references(() => mediaList.id, { onDelete: 'cascade' }),
		showId: integer('show_id').notNull(),
		season: integer('season').notNull(),
		episode: integer('episode').notNull(),
		watchedBy: integer('watched_by').references(() => user.id, { onDelete: 'set null' }),
		watchedAt: text('watched_at').notNull()
	},
	(t) => [primaryKey({ columns: [t.listId, t.showId, t.season, t.episode] })]
);
