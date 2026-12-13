import { expect, test } from '@playwright/test';
import { open } from './helpers.ts';

test('create a private book list, search Hardcover, read reviews, track reading states', async ({
	page
}) => {
	await open(page, '/');
	await page.getByRole('button', { name: /Together · TV/ }).click();
	await page
		.getByRole('dialog', { name: 'Lists' })
		.getByRole('button', { name: '+ New list' })
		.click();
	const dialog = page.getByRole('dialog', { name: 'New list' });
	await dialog.getByLabel('Name').fill('My Books');
	await dialog.getByRole('button', { name: 'Books' }).click();
	await dialog.getByRole('button', { name: 'Private' }).click();
	await dialog.getByRole('button', { name: 'Create list' }).click();

	await expect(page.getByRole('button', { name: /My Books/ })).toBeVisible();
	await expect(page.getByRole('link', { name: /^Want to read/ })).toHaveAttribute(
		'aria-current',
		'page'
	);

	// Search books and open a book detail page with Hardcover ratings & reviews.
	await open(page, '/search?kind=book&q=glass');
	await page.getByRole('link', { name: /The Glass Library/ }).click();
	await expect(page.getByRole('heading', { name: 'The Glass Library' })).toBeVisible();
	await expect(page.getByText('Clara Finch')).toBeVisible();
	await expect(page.getByText('★ 4.4')).toBeVisible();
	await expect(page.getByText('@maren_reads')).toBeVisible();

	// Add to Want to read, then move to Reading.
	await page.getByRole('button', { name: '+ Want to read' }).click();
	await expect(page.getByRole('button', { name: '✓ Want' })).toBeVisible();
	await expect(page.locator('.actions')).toHaveAttribute('aria-busy', 'false');
	await page.getByRole('button', { name: 'Reading' }).click();
	await expect(page.getByRole('button', { name: '✓ Reading' })).toBeVisible();
	await expect(page.locator('.actions')).toHaveAttribute('aria-busy', 'false');

	// Pinned in Reading at the top of the Books list; tap Done to mark Read.
	await page.getByRole('link', { name: 'My Books', exact: true }).click();
	const reading = page.getByRole('region', { name: 'Reading' });
	await expect(reading.getByText('The Glass Library')).toBeVisible();
	await reading.getByRole('button', { name: 'Done' }).click();
	await expect(page.locator('canvas[data-confetti]')).toBeVisible();
	await expect(page.getByRole('region', { name: 'Reading' })).toHaveCount(0);
	await expect(page.locator('canvas[data-confetti]')).toHaveCount(0);

	// Now appears on Read; toggling via Reading -> Read on the book page also triggers confetti.
	await page.getByRole('link', { name: /^Read/ }).click();
	await expect(page.getByRole('link', { name: /The Glass Library/ })).toBeVisible();
	await page.getByRole('link', { name: /The Glass Library/ }).click();
	await page.getByRole('button', { name: 'Reading' }).click();
	await expect(page.locator('.actions')).toHaveAttribute('aria-busy', 'false');
	await page.getByRole('button', { name: 'Read', exact: true }).click();
	await expect(page.locator('canvas[data-confetti]')).toBeVisible();
	await expect(page.locator('.actions')).toHaveAttribute('aria-busy', 'false');

	// Rename the list from Settings (via the Edit list sheet).
	await open(page, '/settings');
	await page.getByRole('button', { name: 'Edit My Books' }).click();
	const editDialog = page.getByRole('dialog', { name: 'Edit list' });
	await editDialog.getByLabel('List name').fill('Reading List');
	await editDialog.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('link', { name: /Reading List/ })).toBeVisible();
});

test('sort a book list by rating', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('button', { name: /Together · TV/ }).click();
	await page
		.getByRole('dialog', { name: 'Lists' })
		.getByRole('button', { name: '+ New list' })
		.click();
	const dialog = page.getByRole('dialog', { name: 'New list' });
	await dialog.getByLabel('Name').fill('Rated Books');
	await dialog.getByRole('button', { name: 'Books' }).click();
	await dialog.getByRole('button', { name: 'Create list' }).click();
	await expect(page.getByRole('button', { name: /Rated Books/ })).toBeVisible();

	for (const [q, name] of [
		['glass', 'The Glass Library'],
		['winter', 'Winter Notes: Essays on Coastal Weather, Walking, and Superintelligence'],
		['orbit', 'Orbit of Salt']
	]) {
		await open(page, `/search?kind=book&q=${q}`);
		await page.getByRole('button', { name: `Choose list for ${name}` }).click();
		const picker = page.getByRole('dialog', { name: 'Add to list' });
		const row = picker.getByRole('listitem').filter({ hasText: 'Rated Books' });
		await row.getByRole('button', { name: '+ Add' }).click();
		await expect(row.getByRole('button', { name: '✓ Added' })).toBeVisible();
	}

	await open(page, '/');
	const grid = page.getByRole('list').last();
	await expect(grid.getByRole('link')).toHaveText([
		/Orbit of Salt/,
		/Winter Notes/,
		/The Glass Library/
	]);

	await page.getByLabel('Sort').selectOption('rating');
	await expect(grid.getByRole('link')).toHaveText([
		/Orbit of Salt.*★ 4\.6/,
		/The Glass Library.*★ 4\.4/,
		/Winter Notes.*★ 4\.1/
	]);
});
