import { apis } from '#lib/server/apis.ts';
import { listedIdsByKind, userLists } from '#lib/server/lists.ts';
import { watchlistActions } from '#lib/server/watchlist-actions.ts';
import { KINDS, type Kind } from '#lib/titles.ts';
import type { Actions, PageServerLoad } from './$types';

export type SearchKind = 'all' | Kind;

export type SearchResult = {
	kind: Kind;
	id: number;
	name: string;
	subtitle: string | null;
	poster: string | null;
	listIds: number[];
};

export const load: PageServerLoad = async ({ url, locals }) => {
	const userId = locals.user!.id;
	const lists = await userLists(locals.db, userId);
	const rawKind = url.searchParams.get('kind');
	const kind: SearchKind = rawKind === 'all' ? 'all' : (KINDS.find((k) => k === rawKind) ?? 'all');

	const listsByKind: Record<Kind, { id: number; name: string; shared: boolean }[]> = {
		movie: [],
		tv: []
	};
	for (const l of lists) {
		listsByKind[l.kind].push({ id: l.id, name: l.name, shared: l.ownerId === null });
	}

	const q = url.searchParams.get('q')?.trim().slice(0, 100) ?? '';
	if (!q) {
		return {
			q,
			kind,
			listsByKind,
			results: [] as SearchResult[],
			failed: false
		};
	}

	try {
		const { tmdb } = await apis();

		if (kind === 'all') {
			const [found, listedMovies, listedTv] = await Promise.all([
				tmdb.search(q),
				listedIdsByKind(locals.db, userId, 'movie'),
				listedIdsByKind(locals.db, userId, 'tv')
			]);
			const results: SearchResult[] = found.map((r) => ({
				kind: r.kind,
				id: r.id,
				name: r.name,
				subtitle: [r.kind === 'movie' ? 'Film' : 'TV', r.years].filter(Boolean).join(' · ') || null,
				poster: r.poster,
				listIds: (r.kind === 'movie' ? listedMovies : listedTv).get(r.id) ?? []
			}));
			return { q, kind, listsByKind, results, failed: false };
		}

		const [found, listed] = await Promise.all([
			tmdb.search(q),
			listedIdsByKind(locals.db, userId, kind)
		]);
		const results: SearchResult[] = found
			.filter((r) => r.kind === kind)
			.map((r) => ({
				kind: r.kind,
				id: r.id,
				name: r.name,
				subtitle: r.years,
				poster: r.poster,
				listIds: listed.get(r.id) ?? []
			}));
		return { q, kind, listsByKind, results, failed: false };
	} catch (e) {
		console.error(e);
		return {
			q,
			kind,
			listsByKind,
			results: [] as SearchResult[],
			failed: true
		};
	}
};

export const actions: Actions = watchlistActions;
