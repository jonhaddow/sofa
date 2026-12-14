import { dev } from '$app/env';
import { env } from 'cloudflare:workers';
import { tmdb } from './tmdb.ts';

/**
 * TMDB and OMDb for this request. Local development and the end-to-end tests
 * use made-up stand-ins (fake-apis.ts) when FAKE_APIS is set or TMDB_TOKEN
 * isn't in .dev.vars.
 */
export async function apis() {
	const useFakeTmdb = dev && (!!process.env.FAKE_APIS || !env.TMDB_TOKEN);
	// Unbound: Workers' fetch throws "Illegal invocation" when called as a method.
	const liveFetch: typeof fetch = (input, init) => fetch(input, init);
	const fetcher = useFakeTmdb ? (await import('./fake-apis.ts')).fakeFetch : liveFetch;
	return {
		tmdb: tmdb(useFakeTmdb ? 'fake' : (env.TMDB_TOKEN ?? ''), fetcher),
		omdbKey: useFakeTmdb ? 'fake' : env.OMDB_KEY,
		fetcher
	};
}
