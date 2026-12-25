// Episode tracking, scoped to a specific TV list: a show in Together · TV and a
// personal TV list tracks watched episodes independently.
import { and, eq, or, sql } from 'drizzle-orm';
import type { Season, Title } from '../titles.ts';
import type { DB } from './db/index.ts';
import { listEpisodeWatch, listItem } from './db/schema.ts';
import { addTitleToList } from './lists.ts';
import type { Tmdb } from './tmdb.ts';

export type EpisodeRef = { season: number; episode: number };

/** A show's watched episodes in one TV list. */
export function watchedEpisodes(db: DB, listId: number, showId: number): Promise<EpisodeRef[]> {
	return db
		.select({ season: listEpisodeWatch.season, episode: listEpisodeWatch.episode })
		.from(listEpisodeWatch)
		.where(and(eq(listEpisodeWatch.listId, listId), eq(listEpisodeWatch.showId, showId)));
}

/**
 * The episode after the latest one watched: the next in its season, else the
 * first of the next season. Null before any are watched, or when caught up.
 * Gaps before the latest are left alone (someone may have started midway).
 */
export function nextAfter(seasons: Season[], watched: EpisodeRef[]): EpisodeRef | null {
	if (!watched.length) return null;
	const latest = watched.reduce((a, b) =>
		b.season > a.season || (b.season === a.season && b.episode > a.episode) ? b : a
	);
	const current = seasons.find((s) => s.number === latest.season);
	if (current && latest.episode < current.episodes)
		return { season: latest.season, episode: latest.episode + 1 };
	const following = seasons.find((s) => s.number > latest.season);
	return following ? { season: following.number, episode: 1 } : null;
}

/**
 * Marks episodes watched in one statement, however many: they go in as one JSON
 * value (D1 takes at most 100 bound values, and 50 queries a request).
 */
async function tick(
	db: DB,
	listId: number,
	showId: number,
	episodes: EpisodeRef[],
	userId: number,
	at: string
) {
	if (!episodes.length) return;
	await db.run(sql`
		INSERT INTO sofa_list_episode_watch (list_id, show_id, season, episode, watched_by, watched_at)
		SELECT ${listId}, ${showId}, json_extract(value, '$.season'), json_extract(value, '$.episode'), ${userId}, ${at}
		FROM json_each(${JSON.stringify(episodes)})
		WHERE true -- SQLite needs it before ON CONFLICT in an INSERT … SELECT
		ON CONFLICT DO NOTHING`);
}

/** Marks episodes of one season watched (or not) in a specific TV list. */
export async function setWatched(
	db: DB,
	listId: number,
	showId: number,
	season: number,
	episodes: number[],
	watched: boolean,
	userId: number,
	now = new Date()
) {
	if (watched) {
		const refs = episodes.map((episode) => ({ season, episode }));
		await tick(db, listId, showId, refs, userId, now.toISOString());
	} else {
		await db
			.delete(listEpisodeWatch)
			.where(
				and(
					eq(listEpisodeWatch.listId, listId),
					eq(listEpisodeWatch.showId, showId),
					eq(listEpisodeWatch.season, season),
					sql`${listEpisodeWatch.episode} IN (SELECT value FROM json_each(${JSON.stringify(episodes)}))`
				)
			);
	}
}

/** Every episode out so far, from the show's seasons and its latest episode. */
export function airedEpisodes(show: Title): EpisodeRef[] {
	const latest = show.latest;
	if (!latest) return [];
	return show.seasons
		.filter((s) => s.number <= latest.season)
		.flatMap((s) =>
			Array.from({ length: s.number === latest.season ? latest.number : s.episodes }, (_, i) => ({
				season: s.number,
				episode: i + 1
			}))
		);
}

/** Marks the whole show watched (what's out of it), putting it on the list. */
export async function watchAll(
	db: DB,
	listId: number,
	tmdb: Tmdb,
	show: Title,
	userId: number,
	now = new Date(),
	rating: number | null = null
) {
	await tick(db, listId, show.id, airedEpisodes(show), userId, now.toISOString());
	return updateProgress(db, listId, tmdb, show, { tickedBy: userId, now, rating });
}

/** Computes a show's next episode and the list_item progress fields to store. */
export async function computeProgress(
	db: DB,
	listId: number,
	tmdb: Tmdb,
	show: Title,
	{
		tickedBy,
		now = new Date(),
		rating = null
	}: { tickedBy?: number; now?: Date; rating?: number | null } = {}
) {
	const watched = await watchedEpisodes(db, listId, show.id);
	const next = nextAfter(show.seasons, watched);
	const episode = next
		? ((await tmdb.season(show.id, next.season))?.find((e) => e.number === next.episode) ?? null)
		: null;
	const watchedAt = tickedBy !== undefined ? now.toISOString() : watched.length ? undefined : null;
	const fields = {
		nextSeason: episode?.season ?? null,
		nextEpisode: episode?.number ?? null,
		nextName: episode?.name ?? null,
		nextAirDate: episode?.airDate ?? null,
		nextStill: episode?.still ?? null,
		...(watchedAt !== undefined && { watchedAt }),
		...(rating != null && { rating })
	};
	return { episode, fields };
}

/**
 * Works out a show's next episode in one list and copies it to its list_item row.
 * `tickedBy`: someone just ticked an episode, so the show goes on the list if it
 * isn't there and Up next puts it first.
 */
export async function updateProgress(
	db: DB,
	listId: number,
	tmdb: Tmdb,
	show: Title,
	options: { tickedBy?: number; now?: Date; rating?: number | null } = {}
) {
	const { episode, fields } = await computeProgress(db, listId, tmdb, show, options);
	if (options.tickedBy !== undefined) {
		await addTitleToList(db, listId, show, options.tickedBy, options.now, options.rating);
	}
	await db
		.update(listItem)
		.set(fields)
		.where(
			and(
				eq(listItem.listId, listId),
				eq(listItem.itemId, show.id),
				or(
					sql`${listItem.nextSeason} IS NOT ${fields.nextSeason}`,
					sql`${listItem.nextEpisode} IS NOT ${fields.nextEpisode}`,
					sql`${listItem.nextName} IS NOT ${fields.nextName}`,
					sql`${listItem.nextAirDate} IS NOT ${fields.nextAirDate}`,
					sql`${listItem.nextStill} IS NOT ${fields.nextStill}`,
					...(fields.watchedAt !== undefined
						? [sql`${listItem.watchedAt} IS NOT ${fields.watchedAt}`]
						: []),
					...(fields.rating !== undefined ? [sql`${listItem.rating} IS NOT ${fields.rating}`] : [])
				)
			)
		);
	return episode;
}
