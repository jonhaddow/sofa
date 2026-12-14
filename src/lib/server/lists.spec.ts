import { describe, expect, it } from 'vitest';
import { user } from './db/schema.ts';
import { fakeFetch } from './fake-apis.ts';
import {
	addTitleToList,
	createList,
	getList,
	listItems,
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
});
