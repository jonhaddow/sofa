import { today } from '#lib/dates.ts';
import { apis } from '#lib/server/apis.ts';
import { episodeActions } from '#lib/server/episode-actions.ts';
import { bookStatusOf, isItemDone, listItems, nextOut, userLists } from '#lib/server/lists.ts';
import { services } from '#lib/server/watchlist.ts';
import { watchlistActions } from '#lib/server/watchlist-actions.ts';
import { episodeCode, MEDIA_KINDS } from '#lib/titles.ts';
import type { Actions, PageServerLoad } from './$types';

/** The list last opened, so Home reopens on it. */
const LIST_COOKIE = 'active_list';

export const load: PageServerLoad = async ({ locals, url, cookies }) => {
	const userId = locals.user!.id;
	const [lists, ours] = await Promise.all([userLists(locals.db, userId), services(locals.db)]);
	const param = (name: string) => url.searchParams.get(name);
	const seen = param('list') === 'seen';

	// Resolve which list is active: explicit ?listId, else ?kind (e.g. from /services),
	// else last-opened cookie, else first visible list.
	const askedId = Number(param('listId')) || null;
	const askedKind = MEDIA_KINDS.find((k) => k === param('kind'));
	const cookieId = Number(cookies.get(LIST_COOKIE)) || null;
	const activeList =
		(askedId ? lists.find((l) => l.id === askedId) : null) ??
		(askedKind ? lists.find((l) => l.kind === askedKind) : null) ??
		(cookieId ? lists.find((l) => l.id === cookieId) : null) ??
		lists[0] ??
		null;

	if (activeList && (askedId || askedKind || !cookieId)) {
		cookies.set(LIST_COOKIE, String(activeList.id), { path: '/', maxAge: 60 * 60 * 24 * 365 });
	}

	if (!activeList) {
		return {
			lists: [] as {
				id: number;
				name: string;
				kind: (typeof MEDIA_KINDS)[number];
				shared: boolean;
			}[],
			activeList: null,
			seen,
			upNext: [],
			reading: [],
			mine: false,
			rent: false,
			genre: null,
			genres: [],
			on: null,
			total: 0,
			counts: { active: 0, seen: 0 },
			hasServices: ours.length > 0,
			items: []
		};
	}

	const all = await listItems(locals.db, activeList.id);
	const kind = activeList.kind;
	const isVideo = kind === 'movie' || kind === 'tv';
	const mine = isVideo && !seen && param('mine') === '1';
	const rent = kind === 'movie' && !seen && param('rent') === '1';
	const genre = seen ? null : param('genre');
	const onId = isVideo ? Number(param('on')) || null : null;
	const on = onId
		? (ours.find((s) => s.id === onId) ??
			(await (await apis()).tmdb.services()).find((s) => s.id === onId) ??
			null)
		: null;

	const ourIds = new Set(ours.map((s) => s.id));
	const day = today();
	const activeRows = all.filter((r) => !isItemDone(r, kind, day));
	const seenRows = all.filter((r) => isItemDone(r, kind, day));
	const rows = seen ? seenRows : activeRows;
	if (seen) {
		rows.sort((a, b) =>
			(b.seenAt ?? b.watchedAt ?? '').localeCompare(a.seenAt ?? a.watchedAt ?? '')
		);
	}

	const upNext =
		kind === 'tv' && !seen
			? rows
					.filter((r) => r.nextEpisode && nextOut(r, day))
					.sort((a, b) => (b.watchedAt ?? '').localeCompare(a.watchedAt ?? ''))
					.map((r) => ({
						id: r.itemId,
						name: r.name,
						poster: r.poster,
						still: r.nextStill,
						season: r.nextSeason!,
						number: r.nextEpisode!,
						episodeName: r.nextName ?? ''
					}))
			: [];

	const reading =
		kind === 'book' && !seen
			? rows
					.filter((r) => bookStatusOf(r) === 'reading')
					.sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''))
					.map((r) => ({
						id: r.itemId,
						name: r.name,
						author: r.subtitle,
						poster: r.poster
					}))
			: [];

	// For books on Want to read, currently-reading books live in the pinned Reading card.
	const gridSource =
		kind === 'book' && !seen ? rows.filter((r) => bookStatusOf(r) === 'want') : rows;

	const items = gridSource
		.filter(
			(r) =>
				(!mine || r.watchableOn.some((id) => ourIds.has(id))) &&
				(!rent || r.toRent) &&
				(!genre || r.genres.includes(genre)) &&
				(!on || r.watchableOn.includes(on.id))
		)
		.map((r) => ({
			kind,
			id: r.itemId,
			name: r.name,
			subtitle: r.subtitle,
			poster: r.poster,
			rating: r.rating,
			finishedAt: seen ? (r.seenAt ?? r.watchedAt) : null,
			on: isVideo ? ours.filter((s) => r.watchableOn.includes(s.id)) : [],
			next:
				kind === 'tv' && !seen && r.nextSeason && r.nextEpisode
					? episodeCode({ season: r.nextSeason, number: r.nextEpisode })
					: null
		}));

	return {
		lists: lists.map((l) => ({
			id: l.id,
			name: l.name,
			kind: l.kind,
			shared: l.ownerId === null
		})),
		activeList: {
			id: activeList.id,
			name: activeList.name,
			kind: activeList.kind,
			shared: activeList.ownerId === null
		},
		seen,
		upNext,
		reading,
		mine,
		rent,
		genre,
		genres: seen ? [] : [...new Set(rows.flatMap((r) => r.genres))].sort(),
		on,
		total: rows.length,
		counts: { active: activeRows.length, seen: seenRows.length },
		hasServices: ours.length > 0,
		items
	};
};

export const actions: Actions = { ...watchlistActions, ...episodeActions };
