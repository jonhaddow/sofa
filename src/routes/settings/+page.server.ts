import { allowedUsers } from '#lib/server/auth.ts';
import { userLists } from '#lib/server/lists.ts';
import { watchlistActions } from '#lib/server/watchlist-actions.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const [people, lists] = await Promise.all([
		allowedUsers(locals.db),
		userLists(locals.db, locals.user!.id)
	]);
	return {
		people,
		lists: lists.map((l) => ({
			id: l.id,
			name: l.name,
			kind: l.kind,
			shared: l.ownerId === null
		}))
	};
};

export const actions: Actions = {
	createList: watchlistActions.createList,
	renameList: watchlistActions.renameList,
	deleteList: watchlistActions.deleteList
};
