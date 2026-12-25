import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { user } from './db/schema.ts';
import { fakeFetch } from './fake-apis.ts';
import {
	addTitleToList,
	createList,
	getList,
	listItems,
	refreshListedTitle,
	renameList,
	setItemRating,
	userLists
} from './lists.ts';
import { testDb } from './test-db.ts';
import { tmdb } from './tmdb.ts';

const video = tmdb('fake', fakeFetch);

describe('lists', () => {
	it('keeps private lists hidden from other household members', async () => {
		const db = await testDb();
		await db.insert(user).values([
			{ email: 'a@example.com', name: 'A' },
			{ email: 'b@example.com', name: 'B' }
		]);
		const aFilms = await createList(db, {
			name: 'A Films',
			kind: 'movie',
			shared: false,
			userId: 1
		});
		await createList(db, { name: 'B Films', kind: 'movie', shared: false, userId: 2 });

		const aLists = await userLists(db, 1);
		expect(aLists.map((l) => l.name)).toEqual(['Together · TV', 'Together · Films', 'A Films']);
		expect(await getList(db, aFilms.id, 1)).not.toBeNull();
		expect(await getList(db, aFilms.id, 2)).toBeNull();

		expect((await renameList(db, aFilms.id, 1, 'Weekend Films'))?.name).toBe('Weekend Films');
		expect(await renameList(db, aFilms.id, 2, 'Hacked')).toBeNull();
	});

	it('stores and updates ratings for video titles', async () => {
		const db = await testDb();
		await db.insert(user).values({ email: 'a@example.com', name: 'A' });
		const film = (await video.title('movie', 1001))!;
		await addTitleToList(db, 2, film, 1, new Date(), 7.8);
		expect((await listItems(db, 2))[0].rating).toBe(7.8);

		await setItemRating(db, 'movie', 1001, 8.1);
		expect((await listItems(db, 2))[0].rating).toBe(8.1);
	});

	it('skips no-op updates in refreshListedTitle while still returning listed rows', async () => {
		const db = await testDb();
		await db.insert(user).values({ email: 'a@example.com', name: 'A' });
		const film = (await video.title('movie', 1001))!;
		await addTitleToList(db, 2, film, 1, new Date(), 7.8);

		await db.run(sql`CREATE TEMP TABLE _item_writes (n INTEGER)`);
		await db.run(
			sql`CREATE TEMP TRIGGER _count_item_writes AFTER UPDATE ON sofa_list_item BEGIN INSERT INTO _item_writes VALUES (1); END`
		);
		const writes = async () =>
			(await db.all<{ count: number }>(sql`SELECT COUNT(*) AS count FROM _item_writes`))[0].count;

		// Unchanged metadata: 0 row writes, still returns existing row (with rating).
		const same = await refreshListedTitle(db, film);
		expect(same.map((r) => [r.listId, r.rating])).toEqual([[2, 7.8]]);
		expect(await writes()).toBe(0);

		// Nullable column change (null -> non-null): triggers 1 row write and returns updated row.
		const addedPoster = await refreshListedTitle(db, { ...film, poster: '/updated.jpg' });
		expect(addedPoster[0].poster).toBe('/updated.jpg');
		expect(await writes()).toBe(1);

		// Repeating with same poster: 0 new writes.
		await refreshListedTitle(db, { ...film, poster: '/updated.jpg' });
		expect(await writes()).toBe(1);

		// Nullable column change (non-null -> null): triggers 1 row write.
		const clearedPoster = await refreshListedTitle(db, { ...film, poster: null });
		expect(clearedPoster[0].poster).toBeNull();
		expect(await writes()).toBe(2);

		// Repeating with poster still null: IS NOT treats null === null, so 0 new writes.
		await refreshListedTitle(db, { ...film, poster: null });
		expect(await writes()).toBe(2);

		// Non-nullable field change (name): triggers 1 more row write.
		const renamed = await refreshListedTitle(db, { ...film, name: 'New Name', poster: null });
		expect(renamed[0].name).toBe('New Name');
		expect(await writes()).toBe(3);
	});
});
