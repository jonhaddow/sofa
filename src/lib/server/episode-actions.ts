import { fail, type RequestEvent } from '@sveltejs/kit';
import { today } from '../dates.ts';
import { apis } from './apis.ts';
import { setWatched, updateProgress } from './episodes.ts';
import { defaultListFor, getList } from './lists.ts';
import { imdbRatingFor } from './omdb.ts';

const positive = (v: FormDataEntryValue | null) => {
	const n = Number(v);
	return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * Tick an episode (listId, show, season, episode, watched) or a whole season's
 * aired episodes (no episode), for any page that shows them.
 */
export const episodeActions = {
	watched: async ({ request, locals }: RequestEvent) => {
		const form = await request.formData();
		const showId = positive(form.get('show'));
		const season = positive(form.get('season'));
		const episode = positive(form.get('episode'));
		const watched = form.get('watched') === '1';
		if (!showId || !season) return fail(400);

		const userId = locals.user!.id;
		const askedListId = positive(form.get('listId'));
		const list = askedListId
			? await getList(locals.db, askedListId, userId)
			: await defaultListFor(locals.db, userId, 'tv');
		if (!list || list.kind !== 'tv') return fail(404);

		const { tmdb, omdbKey, fetcher } = await apis();
		const show = await tmdb.title('tv', showId);
		if (!show) return fail(404);
		const day = today();
		const episodes = episode
			? [episode]
			: ((await tmdb.season(showId, season)) ?? [])
					// Marking a season watched: not the episodes still to come.
					.filter((e) => !watched || (e.airDate && e.airDate <= day))
					.map((e) => e.number);
		const rating = watched ? await imdbRatingFor(locals.db, show.imdbId, omdbKey, fetcher) : null;
		await setWatched(locals.db, list.id, showId, season, episodes, watched, userId);
		await updateProgress(locals.db, list.id, tmdb, show, {
			tickedBy: watched ? userId : undefined,
			rating
		});
	}
};
