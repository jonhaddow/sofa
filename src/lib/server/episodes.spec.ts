import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { listItem, user } from './db/schema.ts';
import {
	airedEpisodes,
	nextAfter,
	setWatched,
	updateProgress,
	watchAll,
	watchedEpisodes
} from './episodes.ts';
import { fakeFetch } from './fake-apis.ts';
import { createList } from './lists.ts';
import { testDb } from './test-db.ts';
import { tmdb } from './tmdb.ts';

const seasons = [1, 2, 3].map((n) => ({ number: n, name: `S${n}`, episodes: 3, airDate: null }));
const ep = (season: number, episode: number) => ({ season, episode });

describe('nextAfter', () => {
	it('follows the latest watched, into the next season, until caught up', () => {
		expect(nextAfter(seasons, [])).toBeNull();
		expect(nextAfter(seasons, [ep(1, 1)])).toEqual(ep(1, 2));
		expect(nextAfter(seasons, [ep(1, 3), ep(1, 1)])).toEqual(ep(2, 1));
		expect(nextAfter(seasons, [ep(3, 1)])).toEqual(ep(3, 2));
		expect(nextAfter(seasons, [ep(3, 3)])).toBeNull();
	});
});

describe('tracking', () => {
	it('ticks and unticks a long season (past D1’s bound value limit)', async () => {
		const db = await testDb();
		await db.insert(user).values({ email: 'a@example.com', name: 'A' });
		const all = Array.from({ length: 120 }, (_, i) => i + 1);
		await setWatched(db, 1, 2001, 1, all, true, 1);
		expect(await watchedEpisodes(db, 1, 2001)).toHaveLength(120);
		await setWatched(db, 1, 2001, 1, all.slice(1), false, 1);
		expect(await watchedEpisodes(db, 1, 2001)).toEqual([ep(1, 1)]);
	});

	const api = tmdb('token', fakeFetch);

	it('ticks and unticks per list, keeping personal and shared TV progress separate', async () => {
		const db = await testDb();
		await db.insert(user).values({ email: 'a@example.com', name: 'A' });
		const mine = await createList(db, { name: 'My TV', kind: 'tv', shared: false, userId: 1 });
		const show = (await api.title('tv', 2001))!;

		await setWatched(db, 1, 2001, 1, [1, 2, 3], true, 1);
		const next = await updateProgress(db, 1, api, show, { tickedBy: 1 });
		expect([next?.season, next?.number, next?.name]).toEqual([2, 1, 'Harbour Lights 2.1']);
		expect(await watchedEpisodes(db, mine.id, 2001)).toEqual([]);

		const [row] = await db.select().from(listItem);
		expect([row.name, row.nextSeason, row.nextEpisode]).toEqual(['Harbour Lights', 2, 1]);
		expect(row.watchedAt).not.toBeNull();

		await setWatched(db, 1, 2001, 1, [2, 3], false, 1);
		expect(await watchedEpisodes(db, 1, 2001)).toEqual([ep(1, 1)]);
		expect((await updateProgress(db, 1, api, show))?.number).toBe(2);

		await setWatched(db, 1, 2001, 1, [1], false, 1);
		await updateProgress(db, 1, api, show);
		expect((await db.select().from(listItem))[0].watchedAt).toBeNull();
	});

	it('marks a whole show watched: what’s out, and onto the list', async () => {
		const db = await testDb();
		await db.insert(user).values({ email: 'a@example.com', name: 'A' });
		const show = (await api.title('tv', 2001))!;
		const aired = airedEpisodes(show);
		expect(aired.at(-1)).toEqual(ep(show.latest!.season, show.latest!.number));
		expect((await watchAll(db, 1, api, show, 1))?.number).toBe(show.latest!.number + 1);
		expect(await watchedEpisodes(db, 1, 2001)).toHaveLength(aired.length);
		expect((await db.select().from(listItem))[0].watchedAt).not.toBeNull();
	});

	it('skips no-op writes in updateProgress when next episode is unchanged', async () => {
		const db = await testDb();
		await db.insert(user).values({ email: 'a@example.com', name: 'A' });
		const show = (await api.title('tv', 2001))!;
		await setWatched(db, 1, 2001, 1, [1], true, 1);
		await updateProgress(db, 1, api, show, { tickedBy: 1 });

		await db.run(sql`CREATE TEMP TABLE _progress_writes (n INTEGER)`);
		await db.run(
			sql`CREATE TEMP TRIGGER _count_progress_writes AFTER UPDATE ON sofa_list_item BEGIN INSERT INTO _progress_writes VALUES (1); END`
		);

		await updateProgress(db, 1, api, show);
		const [{ count }] = await db.all<{ count: number }>(
			sql`SELECT COUNT(*) AS count FROM _progress_writes`
		);
		expect(count).toBe(0);
	});
});
