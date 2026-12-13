import { error } from '@sveltejs/kit';
import { today } from '#lib/dates.ts';
import { apis } from '#lib/server/apis.ts';
import { episodeActions } from '#lib/server/episode-actions.ts';
import { updateProgress, watchedEpisodes } from '#lib/server/episodes.ts';
import {
	getListItem,
	isItemDone,
	refreshListedTitle,
	setItemRating,
	userLists
} from '#lib/server/lists.ts';
import { ratingsFor } from '#lib/server/omdb.ts';
import { services } from '#lib/server/watchlist.ts';
import { watchlistActions } from '#lib/server/watchlist-actions.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, locals }) => {
	const { tmdb, omdbKey, fetcher } = await apis();
	const title = await tmdb.title(params.kind, params.id);
	if (!title) error(404, 'Not found');

	const userId = locals.user!.id;
	const isShow = title.kind === 'tv';
	const [allLists, refreshed, ours] = await Promise.all([
		userLists(locals.db, userId),
		refreshListedTitle(locals.db, title),
		services(locals.db)
	]);

	const listedIds = new Set(refreshed.map((r) => r.listId));
	const matchingLists = allLists
		.filter((l) => l.kind === title.kind)
		.map((l) => ({
			id: l.id,
			name: l.name,
			shared: l.ownerId === null,
			listed: listedIds.has(l.id)
		}));
	const askedId = Number(url.searchParams.get('list')) || null;
	const activeList =
		(askedId ? matchingLists.find((l) => l.id === askedId) : null) ??
		matchingLists.find((l) => l.listed) ??
		matchingLists[0] ??
		null;

	const [row, watched] = activeList
		? await Promise.all([
				getListItem(locals.db, activeList.id, title.id),
				isShow ? watchedEpisodes(locals.db, activeList.id, title.id) : []
			])
		: [null, []];

	const kept =
		row?.nextSeason && row.nextEpisode
			? {
					season: row.nextSeason,
					number: row.nextEpisode,
					name: row.nextName ?? '',
					airDate: row.nextAirDate
				}
			: null;
	const waiting = !kept || !kept.airDate || kept.airDate > today();
	const next =
		activeList && row && watched.length && waiting
			? await updateProgress(locals.db, activeList.id, tmdb, title)
			: kept;

	return {
		title,
		matchingLists,
		activeList,
		listed: !!row,
		seen:
			!!row &&
			isItemDone(
				{ ...row, nextSeason: next?.season ?? null, nextAirDate: next?.airDate ?? null },
				title.kind,
				today()
			),
		ours: ours.map((s) => s.id),
		watchedBySeason: Object.fromEntries(
			title.seasons.map((s) => [s.number, watched.filter((w) => w.season === s.number).length])
		),
		watchedAny: watched.length > 0,
		next,
		ratings:
			title.imdbId && omdbKey
				? ratingsFor(locals.db, title.imdbId, omdbKey, fetcher)
						.then(async (r) => {
							if (r?.imdb != null && refreshed.some((row) => row.rating !== r.imdb)) {
								await setItemRating(locals.db, title.kind, title.id, r.imdb).catch((e: unknown) =>
									console.error('Rating sync', e)
								);
							}
							return r;
						})
						.catch((e: unknown) => {
							console.error('Ratings', e);
							return null;
						})
				: Promise.resolve(null)
	};
};

export const actions: Actions = { ...watchlistActions, ...episodeActions };
