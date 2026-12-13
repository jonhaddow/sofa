// Books as the app uses them, whichever API they came from. Shared by server and pages.

export type BookSummary = {
	/** Hardcover's numeric book id. */
	id: number;
	name: string;
	author: string | null;
	year: string | null;
	cover: string | null;
	rating: number | null;
	ratingsCount: number | null;
};

export type BookReview = {
	username: string;
	rating: number | null;
	text: string;
	createdAt: string | null;
};

export type Book = BookSummary & {
	description: string | null;
	pages: number | null;
	genres: string[];
	slug: string | null;
	reviews: BookReview[];
};

/** What a list_item row copies from Hardcover so book lists load without calling it. */
export const bookListedCopy = (
	b: Pick<Book, 'name' | 'author' | 'cover' | 'genres' | 'rating'>
) => ({
	name: b.name,
	subtitle: b.author,
	poster: b.cover,
	watchableOn: [] as number[],
	toRent: false,
	genres: b.genres,
	rating: b.rating ?? null
});

/** The page for a book, optionally carrying the active list id. */
export const bookPath = (id: number, listId?: number) =>
	listId ? `/book/${id}?list=${listId}` : `/book/${id}`;
