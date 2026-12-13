// Custom lists (shared household or private per user) and their items.
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { bookListedCopy, type Book } from '../books.ts';
import { listedCopy, type Kind, type MediaKind, type Title } from '../titles.ts';
import type { DB } from './db/index.ts';
import { listItem, mediaList, type ListItemRow, type MediaList } from './db/schema.ts';

export type BookStatus = 'want' | 'reading' | 'read';

/** Lists a user can see: shared household lists first, then their private ones. */
export function userLists(db: DB, userId: number): Promise<MediaList[]> {
	return db
		.select()
		.from(mediaList)
		.where(or(isNull(mediaList.ownerId), eq(mediaList.ownerId, userId)))
		.orderBy(sql`${mediaList.ownerId} IS NOT NULL`, asc(mediaList.sortOrder), asc(mediaList.id));
}

/** One list, if it exists and this user is allowed to access it. */
export async function getList(db: DB, listId: number, userId: number): Promise<MediaList | null> {
	const [row] = await db
		.select()
		.from(mediaList)
		.where(
			and(eq(mediaList.id, listId), or(isNull(mediaList.ownerId), eq(mediaList.ownerId, userId)))
		);
	return row ?? null;
}

/** First visible list of a given media kind (shared first, then private). */
export async function defaultListFor(
	db: DB,
	userId: number,
	kind: MediaKind
): Promise<MediaList | null> {
	const lists = await userLists(db, userId);
	return lists.find((l) => l.kind === kind) ?? null;
}

/** Creates a new shared or private list. */
export async function createList(
	db: DB,
	{
		name,
		kind,
		shared,
		userId,
		now = new Date()
	}: { name: string; kind: MediaKind; shared: boolean; userId: number; now?: Date }
): Promise<MediaList> {
	const existing = await userLists(db, userId);
	const sortOrder = existing.length;
	const [created] = await db
		.insert(mediaList)
		.values({
			name: name.trim().slice(0, 60),
			kind,
			ownerId: shared ? null : userId,
			sortOrder,
			createdAt: now.toISOString()
		})
		.returning();
	return created;
}

export async function renameList(db: DB, listId: number, userId: number, name: string) {
	const trimmed = name.trim().slice(0, 60);
	if (!trimmed) return null;
	const list = await getList(db, listId, userId);
	if (!list) return null;
	const [updated] = await db
		.update(mediaList)
		.set({ name: trimmed })
		.where(eq(mediaList.id, listId))
		.returning();
	return updated ?? null;
}

export async function deleteList(db: DB, listId: number, userId: number): Promise<boolean> {
	const list = await getList(db, listId, userId);
	if (!list) return false;
	await db.delete(mediaList).where(eq(mediaList.id, listId));
	return true;
}

/** All items in a list, newest first. */
export function listItems(db: DB, listId: number): Promise<ListItemRow[]> {
	return db
		.select()
		.from(listItem)
		.where(eq(listItem.listId, listId))
		.orderBy(desc(listItem.addedAt));
}

/** One item in a list. */
export async function getListItem(
	db: DB,
	listId: number,
	itemId: number
): Promise<ListItemRow | null> {
	const [row] = await db
		.select()
		.from(listItem)
		.where(and(eq(listItem.listId, listId), eq(listItem.itemId, itemId)));
	return row ?? null;
}

/**
 * Visible list ids of `kind` that contain `itemId`, plus a map of all listed
 * item ids across a user's visible lists of `kind` (for Search badges).
 */
export async function listedIdsByKind(
	db: DB,
	userId: number,
	kind: MediaKind
): Promise<Map<number, number[]>> {
	const lists = (await userLists(db, userId)).filter((l) => l.kind === kind);
	if (!lists.length) return new Map();
	const rows = await db
		.select({ listId: listItem.listId, itemId: listItem.itemId })
		.from(listItem)
		.where(
			inArray(
				listItem.listId,
				lists.map((l) => l.id)
			)
		);
	const map = new Map<number, number[]>();
	for (const r of rows) {
		const arr = map.get(r.itemId) ?? [];
		arr.push(r.listId);
		map.set(r.itemId, arr);
	}
	return map;
}

/** Adds a film or TV show to a list. */
export async function addTitleToList(
	db: DB,
	listId: number,
	t: Title,
	userId: number,
	now = new Date(),
	rating: number | null = null
) {
	const copy = listedCopy(t);
	await db
		.insert(listItem)
		.values({
			listId,
			itemId: t.id,
			name: copy.name,
			subtitle: copy.years,
			poster: copy.poster,
			watchableOn: copy.watchableOn,
			toRent: copy.toRent,
			genres: copy.genres,
			rating,
			addedBy: userId,
			addedAt: now.toISOString()
		})
		.onConflictDoNothing();
}

/** Adds a book to a book list (optionally directly as Reading or Read). */
export async function addBookToList(
	db: DB,
	listId: number,
	b: Pick<Book, 'id' | 'name' | 'author' | 'cover' | 'genres' | 'rating'>,
	userId: number,
	{
		status = 'want',
		seenAt,
		now = new Date()
	}: { status?: BookStatus; seenAt?: string | null; now?: Date } = {}
) {
	const iso = now.toISOString();
	await db
		.insert(listItem)
		.values({
			listId,
			itemId: b.id,
			...bookListedCopy(b),
			addedBy: userId,
			addedAt: iso,
			startedAt: status === 'reading' ? iso : null,
			seenAt: status === 'read' ? (seenAt ?? iso) : null
		})
		.onConflictDoNothing();
}

export async function removeItemFromList(db: DB, listId: number, itemId: number) {
	await db.delete(listItem).where(and(eq(listItem.listId, listId), eq(listItem.itemId, itemId)));
}

/** A show's next episode is out (so it's Up next). */
export const nextOut = (row: Pick<ListItemRow, 'nextSeason' | 'nextAirDate'>, today: string) =>
	!!row.nextSeason && !!row.nextAirDate && row.nextAirDate <= today;

/**
 * Done state:
 * - film: marked Seen (`seenAt`)
 * - book: marked Read (`seenAt`)
 * - tv: ticked up to its latest aired episode (no next episode out)
 */
export function isItemDone(
	row: Pick<ListItemRow, 'seenAt' | 'watchedAt' | 'nextSeason' | 'nextAirDate'>,
	kind: MediaKind,
	today: string
) {
	if (kind === 'tv') return !!row.watchedAt && !nextOut(row, today);
	return !!row.seenAt;
}

export function bookStatusOf(row: Pick<ListItemRow, 'startedAt' | 'seenAt'>): BookStatus {
	if (row.seenAt) return 'read';
	if (row.startedAt) return 'reading';
	return 'want';
}

/** Marks a film seen (adding it to the list if needed), or back to the watchlist. */
export async function setFilmSeen(
	db: DB,
	listId: number,
	film: Title,
	seen: boolean,
	userId: number,
	now = new Date(),
	rating: number | null = null
) {
	if (seen) await addTitleToList(db, listId, film, userId, now, rating);
	await db
		.update(listItem)
		.set({ seenAt: seen ? now.toISOString() : null, ...(rating != null && { rating }) })
		.where(and(eq(listItem.listId, listId), eq(listItem.itemId, film.id)));
}

/** Sets a book's status (want / reading / read), adding it to the list if needed. */
export async function setBookStatus(
	db: DB,
	listId: number,
	book: Pick<Book, 'id' | 'name' | 'author' | 'cover' | 'genres' | 'rating'>,
	status: BookStatus,
	userId: number,
	now = new Date()
) {
	await addBookToList(db, listId, book, userId, { status, now });
	const iso = now.toISOString();
	await db
		.update(listItem)
		.set({
			startedAt: status === 'reading' ? iso : null,
			seenAt: status === 'read' ? iso : null,
			...(book.rating != null && { rating: book.rating })
		})
		.where(and(eq(listItem.listId, listId), eq(listItem.itemId, book.id)));
}

/** Updates the finished date of a read book in a list. */
export async function setBookSeenAt(db: DB, listId: number, itemId: number, date: string) {
	await db
		.update(listItem)
		.set({ seenAt: `${date}T12:00:00.000Z`, startedAt: null })
		.where(and(eq(listItem.listId, listId), eq(listItem.itemId, itemId)));
}

/** Keeps a listed film/show's TMDB copy current across every list it appears in. */
export async function refreshListedTitle(db: DB, t: Title) {
	const lists = await db
		.select({ id: mediaList.id })
		.from(mediaList)
		.where(eq(mediaList.kind, t.kind));
	if (!lists.length) return [];
	const copy = listedCopy(t);
	return db
		.update(listItem)
		.set({
			name: copy.name,
			subtitle: copy.years,
			poster: copy.poster,
			watchableOn: copy.watchableOn,
			toRent: copy.toRent,
			genres: copy.genres
		})
		.where(
			and(
				inArray(
					listItem.listId,
					lists.map((l) => l.id)
				),
				eq(listItem.itemId, t.id)
			)
		)
		.returning();
}

/** Updates the stored rating for a film/show across every list of its kind. */
export async function setItemRating(db: DB, kind: Kind, itemId: number, rating: number) {
	const lists = await db
		.select({ id: mediaList.id })
		.from(mediaList)
		.where(eq(mediaList.kind, kind));
	if (!lists.length) return;
	await db
		.update(listItem)
		.set({ rating })
		.where(
			and(
				inArray(
					listItem.listId,
					lists.map((l) => l.id)
				),
				eq(listItem.itemId, itemId)
			)
		);
}

/** Keeps a listed book's Hardcover copy current across every book list it appears in. */
export async function refreshListedBook(db: DB, b: Book) {
	const lists = await db
		.select({ id: mediaList.id })
		.from(mediaList)
		.where(eq(mediaList.kind, 'book'));
	if (!lists.length) return [];
	return db
		.update(listItem)
		.set(bookListedCopy(b))
		.where(
			and(
				inArray(
					listItem.listId,
					lists.map((l) => l.id)
				),
				eq(listItem.itemId, b.id)
			)
		)
		.returning();
}

/** All visible video items (for the streaming services summary). */
export async function visibleVideoItems(
	db: DB,
	userId: number
): Promise<{ row: ListItemRow; kind: Kind }[]> {
	const lists = (await userLists(db, userId)).filter((l) => l.kind === 'movie' || l.kind === 'tv');
	if (!lists.length) return [];
	const kindByList = new Map(lists.map((l) => [l.id, l.kind as Kind]));
	const rows = await db
		.select()
		.from(listItem)
		.where(
			inArray(
				listItem.listId,
				lists.map((l) => l.id)
			)
		);
	return rows.map((row) => ({ row, kind: kindByList.get(row.listId)! }));
}
