import { error, json } from '@sveltejs/kit';
import type { Book } from '#lib/books.ts';
import type { GoodreadsRow } from '#lib/goodreads.ts';
import { apis } from '#lib/server/apis.ts';
import { RateLimitError } from '#lib/server/hardcover.ts';
import { addBookToList, createList, getList } from '#lib/server/lists.ts';
import type { RequestHandler } from './$types';

const MAX_BATCH = 15;

const normIsbn = (raw: string | null | undefined) =>
	raw ? raw.replace(/[^0-9Xx]/g, '').toUpperCase() : '';

/** Strips Goodreads' trailing series tag, e.g. "Title (Series Name, #1)". */
const cleanSearchTitle = (title: string) => title.replace(/\s*\([^)]*#\d[^)]*\)\s*$/, '').trim();

export const POST: RequestHandler = async ({ request, locals }) => {
	const userId = locals.user!.id;
	const body = (await request.json().catch(() => null)) as {
		listId?: number | null;
		rows?: GoodreadsRow[];
	} | null;
	if (!body || !Array.isArray(body.rows)) error(400, 'Invalid payload');

	let list;
	if (body.listId != null) {
		if (!Number.isInteger(body.listId) || body.listId <= 0) error(400, 'Invalid list');
		list = await getList(locals.db, body.listId, userId);
		if (!list) error(404, 'List not found');
		if (list.kind !== 'book') error(400, 'Target list must be a Books list');
	} else {
		list = await createList(locals.db, {
			name: 'My Books',
			kind: 'book',
			shared: false,
			userId
		});
	}

	const { books } = await apis();
	if (!books.configured) error(503, 'HARDCOVER_TOKEN is not configured');

	const batch = body.rows.slice(0, MAX_BATCH);
	const isbns = batch.flatMap((r) => [normIsbn(r.isbn13), normIsbn(r.isbn)].filter(Boolean));
	let byIsbn = new Map<string, Book>();
	if (isbns.length) {
		try {
			byIsbn = await books.byIsbns(isbns);
		} catch (e) {
			if (e instanceof RateLimitError) {
				return json({
					listId: list.id,
					imported: 0,
					unmatched: [],
					retryFrom: 0,
					retryAfterMs: e.retryAfterMs
				});
			}
			console.error('Goodreads batch ISBN lookup failed', e);
		}
	}

	let imported = 0;
	const unmatched: string[] = [];

	for (let i = 0; i < batch.length; i++) {
		const row = batch[i];
		if (!row.title) continue;
		try {
			let found: Pick<Book, 'id' | 'name' | 'author' | 'cover' | 'genres'> | null =
				byIsbn.get(normIsbn(row.isbn13)) ?? byIsbn.get(normIsbn(row.isbn)) ?? null;
			if (!found) {
				const title = cleanSearchTitle(row.title) || row.title;
				const q = row.author ? `${title} ${row.author}` : title;
				let hits = await books.search(q);
				if (!hits.length && title.includes(':')) {
					const main = title.split(':')[0].trim();
					if (main) hits = await books.search(row.author ? `${main} ${row.author}` : main);
				}
				// Avoid a third fetch per row; opening the book refreshes genres.
				if (hits[0]) found = { ...hits[0], genres: [] };
			}
			if (!found) {
				unmatched.push(row.title);
				continue;
			}
			await addBookToList(locals.db, list.id, found, userId, {
				status: row.shelf,
				seenAt: row.shelf === 'read' && row.dateRead ? `${row.dateRead}T12:00:00.000Z` : undefined
			});
			imported++;
		} catch (e) {
			if (e instanceof RateLimitError) {
				return json({
					listId: list.id,
					imported,
					unmatched,
					retryFrom: i,
					retryAfterMs: e.retryAfterMs
				});
			}
			console.error('Goodreads import row failed', row.title, e);
			unmatched.push(row.title);
		}
	}

	return json({ listId: list.id, imported, unmatched });
};
