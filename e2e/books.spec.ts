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
	await expect(page.getByRole('region', { name: 'Reading' })).toHaveCount(0);

	// Now appears on Read.
	await page.getByRole('link', { name: /^Read/ }).click();
	await expect(page.getByRole('link', { name: /The Glass Library/ })).toBeVisible();

	// Rename the list from Settings (via the Edit list sheet).
	await open(page, '/settings');
	await page.getByRole('button', { name: 'Edit My Books' }).click();
	const editDialog = page.getByRole('dialog', { name: 'Edit list' });
	await editDialog.getByLabel('List name').fill('Reading List');
	await editDialog.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('link', { name: /Reading List/ })).toBeVisible();
});
