import { expect, test } from '@playwright/test';
import { open } from './helpers.ts';

test('search, open a film and see its ratings and trailer', async ({ page }) => {
	await open(page, '/search?kind=movie');
	await page.getByRole('searchbox', { name: 'Search films' }).fill('light');
	await expect(page).toHaveURL(/q=light/);

	await page.getByRole('link', { name: /The Long Light/ }).click();
	await expect(page.getByRole('heading', { name: 'The Long Light' })).toBeVisible();
	await expect(page.getByText('Film · 2024 · 1h 52m')).toBeVisible();
	await expect(page.getByRole('link', { name: /IMDb\s*7\.8/ })).toBeVisible();
	await expect(page.getByText('91%')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Watch the trailer' })).toBeVisible();
	await expect(page.getByRole('link', { name: /Open on YouTube/ })).toHaveAttribute(
		'href',
		'https://www.youtube.com/watch?v=fakeTrailer1'
	);

	// The browser's Back keeps the search; the page's goes to the list.
	await page.goBack();
	await expect(page).toHaveURL(/q=light/);
	await expect(page.getByRole('searchbox')).toHaveValue('light');
	await page.getByRole('link', { name: /The Long Light/ }).click();
	await page.getByRole('link', { name: 'Together · Films', exact: true }).click();
	await expect(page.getByRole('link', { name: /^Watchlist/ })).toHaveAttribute(
		'aria-current',
		'page'
	);
});

test('a show that is still running', async ({ page }) => {
	await open(page, '/tv/2001');
	await expect(page.getByText('TV · 2022– · 3 seasons · 45m')).toBeVisible();
	await expect(page.getByRole('link', { name: /IMDb\s*8\.2/ })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Watch the trailer' })).toHaveCount(0);
});

test('an unknown title', async ({ page }) => {
	const res = await page.goto('/movie/999');
	expect(res?.status()).toBe(404);
});
