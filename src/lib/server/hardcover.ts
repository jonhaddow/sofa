// Hardcover GraphQL API client, behind a small BookApi interface so swapping
// providers later only touches this file.
import type { Book, BookReview, BookSummary } from '../books.ts';

const ENDPOINT = 'https://api.hardcover.app/v1/graphql';

export class RateLimitError extends Error {
	readonly retryAfterMs: number;
	constructor(retryAfterMs: number) {
		super(`Hardcover rate limited (retry in ${retryAfterMs}ms)`);
		this.name = 'RateLimitError';
		this.retryAfterMs = retryAfterMs;
	}
}

export type BookApi = {
	configured: boolean;
	search(query: string): Promise<BookSummary[]>;
	book(id: number): Promise<Book | null>;
	byIsbn(isbn: string): Promise<Book | null>;
	byIsbns(isbns: string[]): Promise<Map<string, Book>>;
};

type RawContributor = { author?: { name?: string }; name?: string };
type RawTag = { tag?: string; count?: number };
type RawReview = {
	rating?: number | null;
	review_raw?: string | null;
	reviewed_at?: string | null;
	user?: { username?: string | null } | null;
};
export type RawHardcoverBook = {
	id: number;
	title?: string | null;
	slug?: string | null;
	description?: string | null;
	pages?: number | null;
	release_year?: number | null;
	release_date?: string | null;
	rating?: number | null;
	ratings_count?: number | null;
	image?: { url?: string | null } | null;
	cached_contributors?: RawContributor[] | null;
	cached_tags?: Record<string, RawTag[]> | null;
	user_books?: RawReview[] | null;
};

type RawSearchDoc = {
	id?: string | number;
	title?: string;
	author_names?: string[];
	release_year?: number;
	image?: { url?: string };
	rating?: number;
	ratings_count?: number;
};

const authorOf = (contributors: RawContributor[] | null | undefined): string | null => {
	const names = (contributors ?? [])
		.map((c) => c.author?.name ?? c.name)
		.filter((n): n is string => !!n);
	return names.length ? [...new Set(names)].slice(0, 2).join(', ') : null;
};

const genresOf = (tags: Record<string, RawTag[]> | null | undefined): string[] => {
	if (!tags) return [];
	const list = tags.Genre ?? tags.genre ?? [];
	return list
		.map((t) => t.tag)
		.filter((t): t is string => !!t)
		.slice(0, 5);
};

const yearOf = (year?: number | null, date?: string | null): string | null => {
	if (year && Number.isFinite(year)) return String(year);
	if (date && /^\d{4}/.test(date)) return date.slice(0, 4);
	return null;
};

const toBook = (raw: RawHardcoverBook): Book => ({
	id: Number(raw.id),
	name: raw.title?.trim() || 'Untitled',
	author: authorOf(raw.cached_contributors),
	year: yearOf(raw.release_year, raw.release_date),
	cover: raw.image?.url ?? null,
	rating: typeof raw.rating === 'number' ? raw.rating : null,
	ratingsCount: typeof raw.ratings_count === 'number' ? raw.ratings_count : null,
	description: raw.description?.trim() || null,
	pages: typeof raw.pages === 'number' && raw.pages > 0 ? raw.pages : null,
	genres: genresOf(raw.cached_tags),
	slug: raw.slug ?? null,
	reviews: (raw.user_books ?? [])
		.filter((r) => r.review_raw && r.review_raw.trim().length > 0)
		.map((r): BookReview => ({
			username: r.user?.username ?? 'Reader',
			rating: typeof r.rating === 'number' ? r.rating : null,
			text: r.review_raw!.trim(),
			createdAt: r.reviewed_at ?? null
		}))
});

const BOOK_FIELDS = `
	id
	title
	slug
	description
	pages
	release_year
	release_date
	rating
	ratings_count
	image { url }
	cached_contributors
	cached_tags
`;

const SEARCH_QUERY = `
	query SearchBooks($q: String!) {
		search(query: $q, query_type: "Book", per_page: 20, page: 1) {
			results
		}
	}
`;

const BOOK_QUERY = `
	query BookById($id: Int!) {
		books_by_pk(id: $id) {
			${BOOK_FIELDS}
			user_books(
				where: { review_raw: { _is_null: false, _neq: "" } }
				order_by: { likes_count: desc }
				limit: 8
			) {
				rating
				review_raw
				reviewed_at
				user { username }
			}
		}
	}
`;

const ISBNS_QUERY = `
	query BooksByIsbns($isbns: [String!]!) {
		editions(
			where: { _or: [{ isbn_13: { _in: $isbns } }, { isbn_10: { _in: $isbns } }] }
			limit: 100
		) {
			isbn_13
			isbn_10
			book {
				${BOOK_FIELDS}
			}
		}
	}
`;

export const cleanIsbn = (isbn: string | null | undefined): string =>
	isbn ? isbn.replace(/[^0-9Xx]/g, '').toUpperCase() : '';

const retryAfterMsOf = (res: Response, now = Date.now()): number => {
	const retryAfter = Number(res.headers.get('retry-after'));
	if (Number.isFinite(retryAfter) && retryAfter > 0) {
		return Math.min(65_000, Math.max(1500, Math.ceil(retryAfter * 1000)));
	}
	const reset = Number(res.headers.get('x-ratelimit-reset'));
	if (Number.isFinite(reset) && reset > 0) {
		const wait = reset * 1000 - now + 500;
		return Math.min(65_000, Math.max(1500, Math.ceil(wait)));
	}
	return 5000;
};

export function hardcover(token: string, fetcher: typeof fetch = fetch): BookApi {
	const trimmed = token.trim();
	const configured = trimmed.length > 0;
	const auth = trimmed.toLowerCase().startsWith('bearer ') ? trimmed : `Bearer ${trimmed}`;

	async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
		if (!configured) throw new Error('HARDCOVER_TOKEN is not configured');
		const res = await fetcher(ENDPOINT, {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				authorization: auth
			},
			body: JSON.stringify({ query, variables })
		});
		if (res.status === 429) throw new RateLimitError(retryAfterMsOf(res));
		if (!res.ok) throw new Error(`Hardcover ${res.status}`);
		const body = (await res.json()) as { data?: T; errors?: { message: string }[] };
		if (body.errors?.length) {
			throw new Error(body.errors[0].message);
		}
		return body.data as T;
	}

	async function byIsbns(isbns: string[]): Promise<Map<string, Book>> {
		const cleaned = [...new Set(isbns.map(cleanIsbn).filter(Boolean))];
		const out = new Map<string, Book>();
		if (!cleaned.length) return out;
		const data = await gql<{
			editions?: {
				isbn_13?: string | null;
				isbn_10?: string | null;
				book?: RawHardcoverBook | null;
			}[];
		}>(ISBNS_QUERY, { isbns: cleaned });
		for (const ed of data?.editions ?? []) {
			if (!ed.book) continue;
			const book = toBook(ed.book);
			for (const raw of [ed.isbn_13, ed.isbn_10]) {
				const key = raw ? cleanIsbn(raw) : '';
				if (key && !out.has(key)) out.set(key, book);
			}
		}
		return out;
	}

	return {
		configured,
		async search(query: string): Promise<BookSummary[]> {
			const q = query.trim();
			if (!q) return [];
			const data = await gql<{
				search?: { results?: { hits?: { document?: RawSearchDoc }[] } };
			}>(SEARCH_QUERY, { q });
			const hits = data?.search?.results?.hits ?? [];
			return hits
				.map((h) => h.document)
				.filter((d): d is RawSearchDoc => {
					const id = Number(d?.id);
					return !!d && Number.isInteger(id) && id > 0;
				})
				.map((d) => ({
					id: Number(d.id),
					name: d.title?.trim() || 'Untitled',
					author: d.author_names?.length ? d.author_names.slice(0, 2).join(', ') : null,
					year: d.release_year ? String(d.release_year) : null,
					cover: d.image?.url ?? null,
					rating: typeof d.rating === 'number' ? d.rating : null,
					ratingsCount: typeof d.ratings_count === 'number' ? d.ratings_count : null
				}));
		},
		async book(id: number): Promise<Book | null> {
			const data = await gql<{ books_by_pk?: RawHardcoverBook | null }>(BOOK_QUERY, { id });
			return data?.books_by_pk ? toBook(data.books_by_pk) : null;
		},
		async byIsbn(isbn: string): Promise<Book | null> {
			const key = cleanIsbn(isbn);
			if (!key) return null;
			return (await byIsbns([key])).get(key) ?? null;
		},
		byIsbns
	};
}
