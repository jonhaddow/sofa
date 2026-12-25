// The hourly check (worker/entry.js → /check): checks listed films and TV shows
// (not seen films) on TMDB once a day, keeps their copies current, and says
// what's new: an episode of a show we're caught up on, or a title arriving on
// one of our services. Private list alerts go only to the owner.
import { and, asc, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { addDays } from '../dates.ts';
import {
	episodeCode,
	listedCopy,
	titlePath,
	watchableOn,
	type Kind,
	type Title
} from '../titles.ts';
import type { DB } from './db/index.ts';
import { listItem, mediaList, type ListItemRow } from './db/schema.ts';
import { computeProgress } from './episodes.ts';
import type { PushPayload } from './push.ts';
import type { Tmdb } from './tmdb.ts';
import { services } from './watchlist.ts';

/** Titles a run: each is one or two TMDB calls. */
const PER_RUN = 12;

/** A title is checked once a day: 23 hours, so its hourly slot doesn't drift later. */
const RECHECK_HOURS = 23;

/** Episodes older than this when first seen aren't news (a missed check, say). */
const NEWS_DAYS = 3;

const airedKey = (t: Title) => (t.latest ? `${t.latest.season}x${t.latest.number}` : null);

export type TargetedNotice = {
	/** Null means shared household list (send to everyone); otherwise private list owner. */
	ownerId: number | null;
	payload: PushPayload;
};

/** What's new about one listed title since it was last checked. */
export function news(
	row: Pick<
		ListItemRow,
		| 'listId'
		| 'checkedAt'
		| 'watchableOn'
		| 'latestAired'
		| 'nextSeason'
		| 'nextEpisode'
		| 'watchedAt'
	>,
	t: Title,
	ours: { id: number; name: string }[],
	today: string
): PushPayload[] {
	// The first check only takes note.
	if (!row.checkedAt) return [];
	const notices: PushPayload[] = [];
	const url = `${titlePath(t)}?list=${row.listId}`;

	const before = new Set(row.watchableOn);
	const after = new Set(watchableOn(t.providers));
	const arrived = ours.filter((s) => after.has(s.id) && !before.has(s.id));
	if (arrived.length) {
		notices.push({
			title: `${t.name} is on ${arrived.map((s) => s.name).join(' and ')}`,
			body: 'From your watchlist.',
			url,
			badge: 0,
			tag: `on-${row.listId}-${t.kind}-${t.id}`
		});
	}

	const latest = t.latest;
	const key = airedKey(t);
	const fresh = latest?.airDate && latest.airDate >= addDays(today, -NEWS_DAYS);
	if (latest && key !== row.latestAired && fresh) {
		const [seenSeason, seenEpisode] = (row.latestAired ?? '0x0').split('x').map(Number);
		const caughtUp =
			row.nextSeason == null ||
			row.nextSeason > seenSeason ||
			(row.nextSeason === seenSeason && (row.nextEpisode ?? 0) > seenEpisode);
		if (row.watchedAt && caughtUp) {
			notices.push({
				title: `New ${t.name}`,
				body: `${episodeCode(latest)} · ${latest.name}`,
				url,
				badge: 0,
				tag: `ep-${row.listId}-${t.id}`
			});
		}
	}
	return notices;
}

/**
 * One notification for a run's notices: each push is an outbound request, and a
 * run has 50 for everything. Several become "3 updates", listing them.
 */
export function combine(notices: PushPayload[]): PushPayload | null {
	if (notices.length <= 1) return notices[0] ?? null;
	return {
		title: `${notices.length} updates`,
		body: notices.map((n) => n.title).join(' · '),
		url: '/',
		badge: 0,
		tag: 'updates'
	};
}

/** Checks the next few video titles due; returns targeted notices (shared or private). */
export async function checkTitles(
	db: DB,
	tmdb: Tmdb,
	today: string,
	{ limit = PER_RUN } = {}
): Promise<TargetedNotice[]> {
	const now = new Date();
	const due = new Date(now.getTime() - RECHECK_HOURS * 3600_000).toISOString();
	const [rows, ours] = await Promise.all([
		db
			.select({
				row: listItem,
				kind: mediaList.kind,
				ownerId: mediaList.ownerId
			})
			.from(listItem)
			.innerJoin(mediaList, eq(listItem.listId, mediaList.id))
			.where(
				and(isNull(listItem.seenAt), or(isNull(listItem.checkedAt), lt(listItem.checkedAt, due)))
			)
			.orderBy(sql`${listItem.checkedAt} IS NOT NULL`, asc(listItem.checkedAt))
			.limit(limit),
		services(db)
	]);

	const results = await Promise.all(
		rows.map(async ({ row, kind, ownerId }) => {
			const videoKind = kind as Kind;
			const t = await tmdb.title(videoKind, row.itemId).catch((e: unknown) => {
				console.error('Check', videoKind, row.itemId, e);
				return null;
			});
			const progress =
				t && videoKind === 'tv' && row.watchedAt
					? await computeProgress(db, row.listId, tmdb, t)
							.then((p) => p.fields)
							.catch((e: unknown) => {
								console.error('Progress', row.itemId, e);
								return null;
							})
					: null;
			const copy = t ? listedCopy(t) : null;
			await db
				.update(listItem)
				.set({
					checkedAt: now.toISOString(),
					...(copy && {
						name: copy.name,
						subtitle: copy.years,
						poster: copy.poster,
						watchableOn: copy.watchableOn,
						toRent: copy.toRent,
						genres: copy.genres,
						latestAired: airedKey(t!)
					}),
					...progress
				})
				.where(and(eq(listItem.listId, row.listId), eq(listItem.itemId, row.itemId)));
			return t ? news(row, t, ours, today).map((payload) => ({ ownerId, payload })) : [];
		})
	);
	return results.flat();
}
