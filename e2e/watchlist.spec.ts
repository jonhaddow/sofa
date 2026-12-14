import { expect, test } from '@playwright/test';
import { open } from './helpers.ts';

test('pick services, add from search and a title page, switch lists, filter, remove', async ({
	page
}) => {
	await open(page, '/');
	await expect(page.getByText('Nothing here yet.')).toBeVisible();

	// Services: Netflix only.
	await open(page, '/services');
	await page.getByText('Netflix', { exact: true }).click();
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page).toHaveURL(/\/settings$/);

	// From search (TV tab).
	await open(page, '/search?kind=tv&q=harbour');
	await page.getByRole('button', { name: 'Add Harbour Lights to Together · TV' }).click();
	await expect(
		page.getByRole('button', { name: 'Remove Harbour Lights from Together · TV' })
	).toBeVisible();

	// From a title page, which shows where to watch with ours first.
	await open(page, '/movie/1001');
	await expect(page.getByText('On Netflix')).toBeVisible();
	await expect(page.getByText('Rent or buy')).toBeVisible();
	await page.getByRole('button', { name: '+ Watchlist' }).click();
	await expect(page.getByRole('button', { name: '✓ Watchlist' })).toBeVisible();

	// Switch between Together · TV and Together · Films via the top list switcher.
	await open(page, '/?listId=1');
	const grid = page.getByRole('list').last();
	await expect(grid.getByRole('link')).toHaveText([/Harbour Lights/]);
	await expect(page.getByRole('link', { name: 'To rent' })).toHaveCount(0);

	await page.getByRole('button', { name: /Together · TV/ }).click();
	await page
		.getByRole('dialog', { name: 'Lists' })
		.getByRole('link', { name: /Together · Films/ })
		.click();
	await expect(grid.getByRole('link')).toHaveText([/The Long Light/]);
	await page.getByRole('link', { name: 'On our services' }).click();
	await expect(grid.getByRole('link', { name: /The Long Light.*on Netflix/ })).toBeVisible();
	await page.getByRole('link', { name: 'To rent' }).click();
	await expect(grid.getByRole('link')).toHaveText([/The Long Light/]);

	// By genre, and by a service that isn't ours, from Your services' counts.
	await open(page, '/?listId=1');
	await page.getByLabel('Genre').selectOption('Crime');
	await expect(grid.getByRole('link')).toHaveText([/Harbour Lights/]);

	await open(page, '/services');
	const most = page.getByRole('region', { name: 'Most of your watchlist' });
	await expect(most.getByRole('link')).toHaveText([/Netflix.*1 film/, /BBC iPlayer.*1 show/]);
	await most.getByRole('link', { name: /BBC iPlayer/ }).click();
	await expect(page.getByRole('link', { name: 'On BBC iPlayer: show all' })).toBeVisible();
	await expect(grid.getByRole('link')).toHaveText([/Harbour Lights/]);

	// Remove it again.
	await open(page, '/?listId=2');
	await grid.getByRole('link', { name: /The Long Light/ }).click();
	await page.getByRole('button', { name: '✓ Watchlist' }).click();
	await expect(page.getByRole('button', { name: '+ Watchlist' })).toBeVisible();
});

test('mark a film seen, find it on Seen, and put it back', async ({ page }) => {
	await open(page, '/movie/1001');
	await page.getByRole('button', { name: 'Seen it' }).click();
	await expect(page.getByRole('button', { name: '✓ Seen' })).toBeVisible();
	await expect(page.locator('.actions')).toHaveAttribute('aria-busy', 'false');

	await open(page, '/?listId=2');
	await expect(page.getByRole('link', { name: 'The Long Light' })).toHaveCount(0);
	await page.getByRole('link', { name: /^Seen/ }).click();
	await expect(page.getByRole('link', { name: /^Seen/ })).toHaveAttribute('aria-current', 'page');
	await page.getByRole('link', { name: /The Long Light/ }).click();

	// Seen by mistake: back to the watchlist.
	await page.getByRole('button', { name: '✓ Seen' }).click();
	await expect(page.getByRole('button', { name: '✓ Watchlist' })).toBeVisible();
	await expect(page.locator('.actions')).toHaveAttribute('aria-busy', 'false');
	await page.getByRole('button', { name: '✓ Watchlist' }).click();
	await expect(page.getByRole('button', { name: '+ Watchlist' })).toBeVisible();
});

test('sort a TV list by IMDb rating with unrated items last', async ({ page }) => {
	// Harbour Lights (already on Together · TV from episodes.spec? ensure both shows are added).
	await open(page, '/tv/2001');
	const addHarbour = page.getByRole('button', { name: '+ Watchlist' });
	if (await addHarbour.isVisible()) {
		await addHarbour.click();
		await expect(page.getByRole('button', { name: '✓ Watchlist' })).toBeVisible();
	}

	await open(page, '/tv/2002');
	await page.getByRole('button', { name: '+ Watchlist' }).click();
	await expect(page.getByRole('button', { name: '✓ Watchlist' })).toBeVisible();

	await open(page, '/?listId=1');
	const grid = page.getByRole('list').last();
	await page.getByLabel('Sort').selectOption('rating');
	await expect(grid.getByRole('link')).toHaveText([
		/Harbour Lights.*IMDb 8\.2/,
		/Lighthouse Kitchen/
	]);
});

test('create a private film list, add to it, and rename it in Settings', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('button', { name: /Together · TV/ }).click();
	await page
		.getByRole('dialog', { name: 'Lists' })
		.getByRole('button', { name: '+ New list' })
		.click();
	const dialog = page.getByRole('dialog', { name: 'New list' });
	await dialog.getByLabel('Name').fill('My Films');
	await dialog.getByRole('button', { name: 'Films' }).click();
	await dialog.getByRole('button', { name: 'Private' }).click();
	await dialog.getByRole('button', { name: 'Create list' }).click();

	await expect(page.getByRole('button', { name: /My Films/ })).toBeVisible();

	await open(page, '/search?kind=movie&q=light');
	await page.getByRole('button', { name: 'Choose list for The Long Light' }).click();
	const picker = page.getByRole('dialog', { name: 'Add to list' });
	const row = picker.getByRole('listitem').filter({ hasText: 'My Films' });
	await row.getByRole('button', { name: '+ Add' }).click();
	await expect(row.getByRole('button', { name: '✓ Added' })).toBeVisible();

	await open(page, '/settings');
	await page.getByRole('button', { name: 'Edit My Films' }).click();
	const editDialog = page.getByRole('dialog', { name: 'Edit list' });
	await editDialog.getByLabel('List name').fill('Weekend Films');
	await editDialog.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('link', { name: /Weekend Films/ })).toBeVisible();
});
