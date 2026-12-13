import { describe, expect, it } from 'vitest';
import { user } from './db/schema.ts';
import { fakeFetch } from './fake-apis.ts';
import { hardcover } from './hardcover.ts';
import {
	addBookToList,
	addTitleToList,
	bookStatusOf,
	createList,
	getList,
	listItems,
	refreshListedBook,
	renameList,
	setBookStatus,
	setItemRating,
	userLists
} from './lists.ts';
import { testDb } from './test-db.ts';
import { tmdb } from './tmdb.ts';

const books = hardcover('fake', fakeFetch);
const video = tmdb('fake', fakeFetch);

describe('lists', () => {
	it('keeps private lists hidden from other household members', async () => {
		const db = await testDb();
		await db.insert(user).values([
			{ email: 'a@example.com', name: 'A' },
			{ email: 'b@example.com', name: 'B' }
		]);
		const aBooks = await createList(db, {
			name: 'A Books',
			kind: 'book',
			shared: false,
			userId: 1
		});
		await createList(db, { name: 'B Books', kind: 'book', shared: false, userId: 2 });

		const aLists = await userLists(db, 1);
		expect(aLists.map((l) => l.name)).toEqual(['Together · TV', 'Together · Films', 'A Books']);
		expect(await getList(db, aBooks.id, 1)).not.toBeNull();
		expect(await getList(db, aBooks.id, 2)).toBeNull();

		expect((await renameList(db, aBooks.id, 1, 'Reading List'))?.name).toBe('Reading List');
		expect(await renameList(db, aBooks.id, 2, 'Hacked')).toBeNull();
	});

	it('tracks Want to read, Reading and Read states for books', async () => {
		const db = await testDb();
		await db.insert(user).values({ email: 'a@example.com', name: 'A' });
		const list = await createList(db, { name: 'My Books', kind: 'book', shared: false, userId: 1 });
		const book = (await books.book(5001))!;

		await addBookToList(db, list.id, book, 1);
		expect(bookStatusOf((await listItems(db, list.id))[0])).toBe('want');

		await setBookStatus(db, list.id, book, 'reading', 1);
		expect(bookStatusOf((await listItems(db, list.id))[0])).toBe('reading');

		await setBookStatus(db, list.id, book, 'read', 1);
		expect(bookStatusOf((await listItems(db, list.id))[0])).toBe('read');
	});

	it('stores and updates ratings for books and video titles', async () => {
		const db = await testDb();
		await db.insert(user).values({ email: 'a@example.com', name: 'A' });
		const bookList = await createList(db, {
			name: 'My Books',
			kind: 'book',
			shared: false,
			userId: 1
		});
		const book = (await books.book(5001))!;
		await addBookToList(db, bookList.id, book, 1);
		expect((await listItems(db, bookList.id))[0].rating).toBe(4.4);

		await refreshListedBook(db, { ...book, rating: 4.7 });
		expect((await listItems(db, bookList.id))[0].rating).toBe(4.7);

		const film = (await video.title('movie', 1001))!;
		await addTitleToList(db, 2, film, 1, new Date(), 7.8);
		expect((await listItems(db, 2))[0].rating).toBe(7.8);

		await setItemRating(db, 'movie', 1001, 8.1);
		expect((await listItems(db, 2))[0].rating).toBe(8.1);
	});
});
