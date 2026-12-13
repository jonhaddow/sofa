import { describe, expect, it } from 'vitest';
import { fakeFetch } from './fake-apis.ts';
import { hardcover, RateLimitError } from './hardcover.ts';

describe('hardcover', () => {
	const api = hardcover('fake', fakeFetch);

	it('searches books and loads book details with reviews', async () => {
		const results = await api.search('glass');
		expect(results).toHaveLength(1);
		expect([results[0].id, results[0].name, results[0].author]).toEqual([
			5001,
			'The Glass Library',
			'Clara Finch'
		]);

		const detail = await api.book(5001);
		expect(detail?.pages).toBe(312);
		expect(detail?.rating).toBe(4.4);
		expect(detail?.reviews).toHaveLength(2);
		expect(detail?.reviews[0].username).toBe('maren_reads');
	});

	it('finds a book by ISBN-13 and batches multiple ISBNs in one query', async () => {
		const book = await api.byIsbn('978-0000005002');
		expect(book?.name).toBe('Orbit of Salt');

		let calls = 0;
		const countingFetch: typeof fetch = (input, init) => {
			calls++;
			return fakeFetch(input, init);
		};
		const batchApi = hardcover('fake', countingFetch);
		const map = await batchApi.byIsbns([
			'978-0000005001',
			'9780000005002',
			'9780000005002',
			'9999999999999'
		]);
		expect(calls).toBe(1);
		expect(map.get('9780000005001')?.name).toBe('The Glass Library');
		expect(map.get('9780000005002')?.name).toBe('Orbit of Salt');
		expect(map.has('9999999999999')).toBe(false);
	});

	it('throws RateLimitError with retry delay on HTTP 429', async () => {
		const limitedFetch: typeof fetch = async () =>
			new Response('Too Many Requests', { status: 429, headers: { 'retry-after': '7' } });
		const limited = hardcover('fake', limitedFetch);
		await expect(limited.byIsbns(['9780000005001'])).rejects.toMatchObject({
			name: 'RateLimitError',
			retryAfterMs: 7000
		});
		await expect(limited.search('glass')).rejects.toBeInstanceOf(RateLimitError);
	});
});
