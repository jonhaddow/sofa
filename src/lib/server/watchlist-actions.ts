import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { KINDS, MEDIA_KINDS, type MediaKind } from '../titles.ts';
import { apis } from './apis.ts';
import { watchAll } from './episodes.ts';
import {
	addBookToList,
	addTitleToList,
	createList,
	defaultListFor,
	deleteList,
	getList,
	removeItemFromList,
	renameList,
	setBookSeenAt,
	setBookStatus,
	setFilmSeen,
	setItemRating,
	type BookStatus
} from './lists.ts';
import { ratingsFor } from './omdb.ts';

const positive = (v: FormDataEntryValue | null) => {
	const n = Number(v);
	return Number.isInteger(n) && n > 0 ? n : null;
};

const BOOK_STATUSES: readonly BookStatus[] = ['want', 'reading', 'read'];

/** Resolves the list a form targets (checking access & matching kind). */
async function resolveList(
	db: RequestEvent['locals']['db'],
	userId: number,
	form: FormData,
	kind: MediaKind
) {
	const asked = positive(form.get('listId'));
	const list = asked ? await getList(db, asked, userId) : await defaultListFor(db, userId, kind);
	return list && list.kind === kind ? list : null;
}

async function imdbRatingFor(
	db: RequestEvent['locals']['db'],
	imdbId: string | null,
	omdbKey: string | undefined,
	fetcher: typeof fetch
): Promise<number | null> {
	if (!imdbId || !omdbKey) return null;
	const r = await ratingsFor(db, imdbId, omdbKey, fetcher).catch(() => null);
	return r?.imdb ?? null;
}

/** Add, remove, status changes, and list CRUD for any page that manages lists. */
export const watchlistActions = {
	add: async ({ request, locals }: RequestEvent) => {
		const form = await request.formData();
		const kind = MEDIA_KINDS.find((k) => k === form.get('kind'));
		const id = positive(form.get('id'));
		if (!kind || !id) return fail(400);
		const userId = locals.user!.id;
		const list = await resolveList(locals.db, userId, form, kind);
		if (!list) return fail(404);

		if (kind === 'book') {
			const book = await (await apis()).books.book(id);
			if (!book) return fail(404);
			await addBookToList(locals.db, list.id, book, userId);
		} else {
			const { tmdb, omdbKey, fetcher } = await apis();
			const title = await tmdb.title(kind, id);
			if (!title) return fail(404);
			const rating = await imdbRatingFor(locals.db, title.imdbId, omdbKey, fetcher);
			await addTitleToList(locals.db, list.id, title, userId, new Date(), rating);
		}
	},

	/**
	 * Films: seen=1 marks it seen, otherwise back to the watchlist.
	 * Shows: ticks every episode out so far in that TV list.
	 */
	seen: async ({ request, locals }: RequestEvent) => {
		const form = await request.formData();
		const kind = KINDS.find((k) => k === form.get('kind'));
		const id = positive(form.get('id'));
		if (!kind || !id) return fail(400);
		const userId = locals.user!.id;
		const list = await resolveList(locals.db, userId, form, kind);
		if (!list) return fail(404);

		const { tmdb, omdbKey, fetcher } = await apis();
		const title = await tmdb.title(kind, id);
		if (!title) return fail(404);
		const rating = await imdbRatingFor(locals.db, title.imdbId, omdbKey, fetcher);
		if (kind === 'tv') {
			await watchAll(locals.db, list.id, tmdb, title, userId);
			if (rating != null) await setItemRating(locals.db, 'tv', id, rating);
		} else {
			await setFilmSeen(
				locals.db,
				list.id,
				title,
				form.get('seen') === '1',
				userId,
				new Date(),
				rating
			);
		}
	},

	/** Books: move between Want to read, Reading, and Read. */
	bookStatus: async ({ request, locals }: RequestEvent) => {
		const form = await request.formData();
		const id = positive(form.get('id'));
		const status = BOOK_STATUSES.find((s) => s === form.get('status'));
		if (!id || !status) return fail(400);
		const userId = locals.user!.id;
		const list = await resolveList(locals.db, userId, form, 'book');
		if (!list) return fail(404);

		const book = await (await apis()).books.book(id);
		if (!book) return fail(404);
		await setBookStatus(locals.db, list.id, book, status, userId);
	},

	/** Books: update the date finished (YYYY-MM-DD) for a read book. */
	bookFinished: async ({ request, locals }: RequestEvent) => {
		const form = await request.formData();
		const id = positive(form.get('id'));
		const date = String(form.get('date') ?? '').trim();
		if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail(400);
		const userId = locals.user!.id;
		const list = await resolveList(locals.db, userId, form, 'book');
		if (!list) return fail(404);
		await setBookSeenAt(locals.db, list.id, id, date);
	},

	remove: async ({ request, locals }: RequestEvent) => {
		const form = await request.formData();
		const kind = MEDIA_KINDS.find((k) => k === form.get('kind'));
		const id = positive(form.get('id'));
		if (!kind || !id) return fail(400);
		const userId = locals.user!.id;
		const list = await resolveList(locals.db, userId, form, kind);
		if (!list) return fail(404);
		await removeItemFromList(locals.db, list.id, id);
	},

	createList: async ({ request, locals }: RequestEvent) => {
		const form = await request.formData();
		const name = String(form.get('name') ?? '').trim();
		const kind = MEDIA_KINDS.find((k) => k === form.get('kind'));
		const shared = form.get('shared') === '1';
		if (!name || !kind) return fail(400, { error: 'Enter a list name.' });
		const created = await createList(locals.db, {
			name,
			kind,
			shared,
			userId: locals.user!.id
		});
		redirect(303, `/?listId=${created.id}`);
	},

	renameList: async ({ request, locals }: RequestEvent) => {
		const form = await request.formData();
		const listId = positive(form.get('listId'));
		const name = String(form.get('name') ?? '').trim();
		if (!listId || !name) return fail(400);
		const updated = await renameList(locals.db, listId, locals.user!.id, name);
		if (!updated) return fail(404);
	},

	deleteList: async ({ request, locals }: RequestEvent) => {
		const form = await request.formData();
		const listId = positive(form.get('listId'));
		if (!listId) return fail(400);
		const ok = await deleteList(locals.db, listId, locals.user!.id);
		if (!ok) return fail(404);
	}
};
