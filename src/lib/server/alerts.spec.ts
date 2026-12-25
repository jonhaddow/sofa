import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import type { Title } from '../titles.ts';
import { checkTitles, combine, news } from './alerts.ts';
import { listItem, user, type ListItemRow } from './db/schema.ts';
import { setWatched } from './episodes.ts';
import { fakeFetch } from './fake-apis.ts';
import { addTitleToList, createList } from './lists.ts';
import { testDb } from './test-db.ts';
import { tmdb } from './tmdb.ts';
import { setServices } from './watchlist.ts';

const api = tmdb('token', fakeFetch);
const TODAY = '2026-11-05';
const ours = [{ id: 8, name: 'Netflix' }];

const show = (latest: Title['latest'], providers: number[] = []): Title => ({
	kind: 'tv',
	id: 7,
	name: 'Show',
	years: '2020–',
	poster: null,
	overview: '',
	tagline: null,
	backdrop: null,
	genres: [],
	runtime: null,
	certificate: null,
	seasons: [],
	imdbId: null,
	trailer: null,
	providers: {
		link: null,
		stream: providers.map((id) => ({ id, name: `P${id}`, logo: null })),
		free: [],
		buy: []
	},
	latest
});
const episode = (season: number, number: number, airDate: string) => ({
	season,
	number,
	name: `Ep ${number}`,
	airDate,
	runtime: null,
	still: null,
	overview: ''
});
const row = (r: Partial<ListItemRow>) =>
	({
		listId: 1,
		watchableOn: [],
		checkedAt: '2026-11-04T10:00:00Z',
		latestAired: '2x3',
		watchedAt: null,
		...r
	}) as ListItemRow;

describe('news', () => {
	it('tells of every new episode of a show being watched', () => {
		const t = show(episode(2, 4, '2026-11-04'));
		const [n] = news(row({ watchedAt: '2026-11-01' }), t, ours, TODAY);
		expect([n.title, n.body, n.url]).toEqual(['New Show', 'S2 E4 · Ep 4', '/tv/7?list=1']);
		expect(news(row({ watchedAt: 'x', latestAired: '2x4' }), t, ours, TODAY)).toEqual([]);
	});

	it('says nothing of a show part way through', () => {
		const t = show(episode(3, 1, '2026-11-04'));
		const behind = row({ watchedAt: 'x', nextSeason: 2, nextEpisode: 2 });
		expect(news(behind, t, ours, TODAY)).toEqual([]);
		const waiting = row({ watchedAt: 'x', nextSeason: 2, nextEpisode: 4 });
		expect(news(waiting, t, ours, TODAY)).toHaveLength(1);
	});

	it('says nothing of a show not started, even a new season', () => {
		expect(news(row({}), show(episode(3, 1, '2026-11-05')), ours, TODAY)).toEqual([]);
	});

	it('ignores old episodes, and anything on the first check', () => {
		const old = show(episode(2, 4, '2026-10-20'));
		expect(news(row({ watchedAt: 'x' }), old, ours, TODAY)).toEqual([]);
		const fresh = show(episode(2, 4, '2026-11-05'), [8]);
		expect(news(row({ watchedAt: 'x', checkedAt: null }), fresh, ours, TODAY)).toEqual([]);
	});

	it('tells when a title arrives on one of our services', () => {
		const t = show(null, [8, 9]);
		expect(news(row({}), t, ours, TODAY).map((n) => n.title)).toEqual(['Show is on Netflix']);
		expect(news(row({ watchableOn: [8] }), t, ours, TODAY)).toEqual([]);
	});
});

describe('combine', () => {
	it('sends one as it is, and several as one', () => {
		const n = (title: string) => ({ title, body: '', url: '/x', badge: 0 });
		expect(combine([])).toBeNull();
		expect(combine([n('A')])).toEqual(n('A'));
		expect(combine([n('A'), n('B')])).toMatchObject({
			title: '2 updates',
			body: 'A · B',
			url: '/'
		});
	});
});

describe('checkTitles', () => {
	it('checks the longest-unchecked titles first and scopes private alerts', async () => {
		const db = await testDb();
		await db.insert(user).values({ email: 'a@example.com', name: 'A' });
		const myFilms = await createList(db, {
			name: 'My Films',
			kind: 'movie',
			shared: false,
			userId: 1
		});
		await setServices(db, [{ id: 8, name: 'Netflix', logo: null }]);
		const base = { addedBy: 1, subtitle: null, poster: null, addedAt: '2026-11-01' };
		await db.insert(listItem).values([
			{
				...base,
				listId: myFilms.id,
				itemId: 1001,
				name: 'Old',
				watchableOn: [],
				checkedAt: '2026-11-01'
			},
			{ ...base, listId: 1, itemId: 2001, name: 'Harbour Lights', watchableOn: [38] }
		]);

		// Never-checked TV show first.
		expect(await checkTitles(db, api, TODAY, { limit: 1 })).toEqual([]);
		const notices = await checkTitles(db, api, TODAY, { limit: 1 });
		expect(notices.map((n) => [n.ownerId, n.payload.title])).toEqual([
			[1, 'The Long Light is on Netflix']
		]);

		const rows = await db.select().from(listItem);
		const byId = new Map(rows.map((r) => [r.itemId, r]));
		expect([byId.get(1001)?.name, byId.get(1001)?.watchableOn]).toEqual(['The Long Light', [8]]);
		expect([byId.get(2001)?.name, byId.get(2001)?.latestAired]).toEqual(['Harbour Lights', '3x2']);
	});

	it('leaves seen films alone', async () => {
		const db = await testDb();
		await db.insert(user).values({ email: 'a@example.com', name: 'A' });
		const film = { listId: 2, watchableOn: [], addedAt: '2026-11-01' };
		await db.insert(listItem).values([
			{ ...film, itemId: 1001, name: 'Seen', seenAt: '2026-11-02' },
			{ ...film, itemId: 1002, name: 'Not seen' }
		]);
		await checkTitles(db, api, TODAY);
		const rows = await db.select().from(listItem);
		expect(rows.map((r) => [r.itemId, !!r.checkedAt])).toEqual([
			[1001, false],
			[1002, true]
		]);
	});

	it('writes a watched TV show row only once per check', async () => {
		const db = await testDb();
		await db.insert(user).values({ email: 'a@example.com', name: 'A' });
		const showTitle = (await api.title('tv', 2001))!;
		await addTitleToList(db, 1, showTitle, 1);
		await setWatched(db, 1, 2001, 1, [1], true, 1);
		await db
			.update(listItem)
			.set({ watchedAt: '2026-11-01T10:00:00Z' })
			.where(sql`${listItem.listId} = 1 AND ${listItem.itemId} = 2001`);

		await db.run(sql`CREATE TEMP TABLE _alert_writes (n INTEGER)`);
		await db.run(
			sql`CREATE TEMP TRIGGER _count_alert_writes AFTER UPDATE ON sofa_list_item BEGIN INSERT INTO _alert_writes VALUES (1); END`
		);

		await checkTitles(db, api, TODAY);

		const [{ count }] = await db.all<{ count: number }>(
			sql`SELECT COUNT(*) AS count FROM _alert_writes`
		);
		expect(count).toBe(1);

		const [row] = await db.select().from(listItem);
		expect(row.checkedAt).not.toBeNull();
		expect(row.latestAired).toBe('3x2');
		expect([row.nextSeason, row.nextEpisode]).toEqual([1, 2]);
	});
});
