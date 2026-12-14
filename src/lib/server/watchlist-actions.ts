import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { KINDS, type Kind } from '../titles.ts';
import { apis } from './apis.ts';
import { watchAll } from './episodes.ts';
import {
	addTitleToList,
	createList,
	defaultListFor,
	deleteList,
	getList,
	removeItemFromList,
	renameList,
	setFilmSeen
} from './lists.ts';
import { imdbRatingFor } from './omdb.ts';

const positive = (v: FormDataEntryValue | null) => {
	const n = Number(v);
	return Number.isInteger(n) && n > 0 ? n : null;
};

/** Resolves the list a form targets (checking access & matching kind). */
async function resolveList(
	db: RequestEvent['locals']['db'],
	userId: number,
	form: FormData,
	kind: Kind
) {
	const asked = positive(form.get('listId'));
	const list = asked ? await getList(db, asked, userId) : await defaultListFor(db, userId, kind);
	return list && list.kind === kind ? list : null;
}

/** Add, remove, status changes, and list CRUD for any page that manages lists. */
export const watchlistActions = {
	add: async ({ request, locals }: RequestEvent) => {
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
		await addTitleToList(locals.db, list.id, title, userId, new Date(), rating);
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
			await watchAll(locals.db, list.id, tmdb, title, userId, new Date(), rating);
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

	remove: async ({ request, locals }: RequestEvent) => {
		const form = await request.formData();
		const kind = KINDS.find((k) => k === form.get('kind'));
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
		const kind = KINDS.find((k) => k === form.get('kind'));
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
