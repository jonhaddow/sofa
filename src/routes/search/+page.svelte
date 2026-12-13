<script lang="ts">
	import { enhance } from '$app/forms';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { bookPath } from '#lib/books.ts';
	import Poster from '#lib/components/Poster.svelte';
	import Sheet from '#lib/components/Sheet.svelte';
	import { stayShowing } from '#lib/forms.ts';
	import { MEDIA_LABELS, titlePath } from '#lib/titles.ts';
	import { SvelteMap } from 'svelte/reactivity';
	import type { PageProps } from './$types';
	import type { SearchKind, SearchResult } from './+page.server.ts';

	let { data }: PageProps = $props();
	// Added or removed on the tap, before the server answers.
	const adding = new SvelteMap<string, boolean>();
	let picker = $state<SearchResult | null>(null);
	let pickerOpen = $state(false);
	const currentPicker = $derived(
		picker
			? (data.results.find((r) => r.id === picker!.id && r.kind === picker!.kind) ?? picker)
			: null
	);
	const pickerLists = $derived(currentPicker ? data.listsByKind[currentPicker.kind] : []);

	let text = $state(page.url.searchParams.get('q') ?? '');
	let searchInput = $state<HTMLInputElement>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let debouncing = $state(false);

	const searching = $derived(
		debouncing ||
			(navigating.to?.url.pathname === '/search' && navigating.to.url.search !== page.url.search)
	);

	beforeNavigate(() => {
		clearTimeout(timer);
		debouncing = false;
	});
	afterNavigate(({ type }) => {
		debouncing = false;
		if (type !== 'goto') text = page.url.searchParams.get('q') ?? '';
	});
	$effect(() => () => clearTimeout(timer));

	const kindTabs: { key: SearchKind; label: string }[] = [
		{ key: 'all', label: 'Films & TV' },
		{ key: 'movie', label: 'Films' },
		{ key: 'tv', label: 'TV' },
		{ key: 'book', label: 'Books' }
	];

	function searchUrl(q: string, kind: SearchKind) {
		return q
			? `/search?kind=${encodeURIComponent(kind)}&q=${encodeURIComponent(q)}`
			: `/search?kind=${encodeURIComponent(kind)}`;
	}

	function onInput() {
		const q = text.trim();
		clearTimeout(timer);
		if (q === data.q) {
			debouncing = false;
			return;
		}
		debouncing = true;
		timer = setTimeout(() => {
			debouncing = false;
			void goto(searchUrl(q, data.kind), { replace: true, reset: false });
		}, 300);
	}

	function clearSearch() {
		clearTimeout(timer);
		debouncing = false;
		text = '';
		void goto(searchUrl('', data.kind), { replace: true, reset: false });
		searchInput?.focus();
	}

	function resultHref(t: SearchResult) {
		const listId = t.listIds[0] ?? data.listsByKind[t.kind][0]?.id;
		return t.kind === 'book'
			? bookPath(t.id, listId)
			: `${titlePath({ kind: t.kind, id: t.id })}${listId ? `?list=${listId}` : ''}`;
	}

	const placeholder = $derived(
		data.kind === 'book'
			? 'Search books or authors'
			: data.kind === 'movie'
				? 'Search films'
				: data.kind === 'tv'
					? 'Search TV shows'
					: 'Search films and TV shows'
	);

	const hasAnyListForTab = $derived(
		data.kind === 'all'
			? data.listsByKind.movie.length > 0 || data.listsByKind.tv.length > 0
			: data.listsByKind[data.kind].length > 0
	);
</script>

<svelte:head>
	<title>{data.q ? `${data.q} · ` : ''}Search · Sofa</title>
</svelte:head>

<main class="page">
	<h1>Search</h1>

	<nav class="segments" aria-label="Search type" data-sveltekit-reset="false">
		{#each kindTabs as tab (tab.key)}
			<a
				href={searchUrl(text.trim(), tab.key)}
				aria-current={data.kind === tab.key ? 'page' : undefined}
				data-sveltekit-replacestate
			>
				{tab.label}
			</a>
		{/each}
	</nav>

	<form method="GET" role="search" class="search-box">
		<input type="hidden" name="kind" value={data.kind} />
		<input
			bind:this={searchInput}
			type="search"
			name="q"
			bind:value={text}
			oninput={onInput}
			{placeholder}
			aria-label={placeholder}
			autocomplete="off"
			enterkeyhint="search"
		/>
		{#if searching}
			<span class="spinner" aria-hidden="true"></span>
		{:else if text}
			<button type="button" class="clear-btn" aria-label="Clear search" onclick={clearSearch}>
				✕
			</button>
		{/if}
	</form>

	{#if !hasAnyListForTab}
		<p class="note">
			You don’t have a {data.kind === 'all' ? 'film or TV' : MEDIA_LABELS[data.kind].toLowerCase()}
			list yet. <a href="/">Create one on Lists</a> to save results.
		</p>
	{/if}

	{#if data.unconfigured}
		<p class="error">Book search needs a Hardcover API token (HARDCOVER_TOKEN).</p>
	{:else if data.failed}
		<p class="error">Search isn’t working right now. Please try again in a moment.</p>
	{:else if data.q && !data.results.length}
		<p class="muted">Nothing found for “{data.q}”.</p>
	{:else if !data.q && !text.trim()}
		<p class="muted prompt">
			{#if data.kind === 'book'}
				Type a book title or author to search Hardcover.
			{:else if data.kind === 'movie'}
				Type a film title to search TMDB.
			{:else if data.kind === 'tv'}
				Type a TV show title to search TMDB.
			{:else}
				Type any film or TV show title — tap <strong>+</strong> to add straight to a list.
			{/if}
		</p>
	{/if}

	{#if data.results.length}
		<ul class="list results">
			{#each data.results as t (`${t.kind}-${t.id}`)}
				{@const matchingLists = data.listsByKind[t.kind]}
				{@const singleList = matchingLists.length === 1 ? matchingLists[0] : null}
				{@const key = `${t.kind}-${t.id}-${singleList?.id ?? 0}`}
				{@const isListed = singleList
					? (adding.get(key) ?? t.listIds.includes(singleList.id))
					: t.listIds.length > 0}
				<li>
					<a href={resultHref(t)}>
						<Poster path={t.poster} name={t.name} width="w92" />
						<span class="text">
							<strong>{t.name}</strong>
							<span class="muted">
								{[t.subtitle, t.rating != null ? `★ ${t.rating.toFixed(1)}` : null]
									.filter(Boolean)
									.join(' · ') || MEDIA_LABELS[t.kind]}
							</span>
						</span>
					</a>
					{#if singleList}
						<form
							method="POST"
							action={t.listIds.includes(singleList.id) ? '?/remove' : '?/add'}
							use:enhance={stayShowing(
								() => adding.get(key),
								(v) => (v === undefined ? adding.delete(key) : adding.set(key, v)),
								() => !t.listIds.includes(singleList.id)
							)}
						>
							<input type="hidden" name="listId" value={singleList.id} />
							<input type="hidden" name="kind" value={t.kind} />
							<input type="hidden" name="id" value={t.id} />
							<button
								class="add"
								class:on={isListed}
								aria-label={isListed
									? `Remove ${t.name} from ${singleList.name}`
									: `Add ${t.name} to ${singleList.name}`}
							>
								{isListed ? '✓' : '+'}
							</button>
						</form>
					{:else if matchingLists.length > 1}
						<button
							type="button"
							class="add"
							class:on={isListed}
							aria-label="Choose list for {t.name}"
							onclick={() => {
								picker = t;
								pickerOpen = true;
							}}
						>
							{isListed ? '✓' : '+'}
						</button>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</main>

<Sheet bind:open={pickerOpen} title="Add to list" description={currentPicker?.name}>
	{#if currentPicker}
		<ul class="list picker-lists">
			{#each pickerLists as l (l.id)}
				{@const key = `${currentPicker.kind}-${currentPicker.id}-${l.id}`}
				{@const on = adding.get(key) ?? currentPicker.listIds.includes(l.id)}
				<li>
					<span class="text">
						<strong>{l.name}</strong>
						<span class="muted">{l.shared ? 'Shared' : 'Private'}</span>
					</span>
					<form
						method="POST"
						action={currentPicker.listIds.includes(l.id) ? '?/remove' : '?/add'}
						use:enhance={stayShowing(
							() => adding.get(key),
							(v) => (v === undefined ? adding.delete(key) : adding.set(key, v)),
							() => !currentPicker.listIds.includes(l.id)
						)}
					>
						<input type="hidden" name="listId" value={l.id} />
						<input type="hidden" name="kind" value={currentPicker.kind} />
						<input type="hidden" name="id" value={currentPicker.id} />
						<button class="chip" class:on>{on ? '✓ Added' : '+ Add'}</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</Sheet>

<style>
	.search-box {
		position: relative;
		display: flex;
		align-items: center;
	}
	input[type='search'] {
		width: 100%;
		min-height: 52px;
		padding: 12px 48px 12px 18px;
		border-radius: var(--radius);
		border: 1.5px solid var(--field);
		background: var(--card);
		font-size: 17px;
	}
	input[type='search']::-webkit-search-cancel-button {
		-webkit-appearance: none;
		appearance: none;
	}
	input[type='search']:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
		border-color: transparent;
	}
	.clear-btn {
		position: absolute;
		right: 6px;
		width: 40px;
		height: 40px;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--muted);
		font-size: 16px;
		cursor: pointer;
	}
	.clear-btn:hover {
		color: var(--ink);
	}
	.spinner {
		position: absolute;
		right: 16px;
		width: 18px;
		height: 18px;
		border: 2px solid var(--field);
		border-top-color: var(--accent);
		border-radius: 50%;
		animation: spin 0.7s linear infinite;
	}
	@keyframes spin {
		to {
			rotate: 360deg;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.spinner {
			animation: none;
		}
	}
	.prompt {
		font-size: 14px;
		line-height: 1.5;
	}
	.results li {
		display: flex;
		align-items: center;
		padding-right: 10px;
	}
	.results a {
		flex: 1;
		min-width: 0;
		display: grid;
		grid-template-columns: 48px 1fr;
		gap: 14px;
		align-items: center;
		padding: 10px 14px;
		text-decoration: none;
		transition: background-color 0.12s;
	}
	.results a:hover {
		background: var(--card);
	}
	.results a:active {
		background: var(--line);
	}
	.add {
		width: 44px;
		height: 44px;
		border: 0;
		border-radius: var(--radius);
		background: var(--line);
		color: var(--ink);
		font-size: 22px;
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color 0.15s,
			color 0.15s,
			scale 0.1s;
	}
	.add:active {
		scale: 0.9;
	}
	.add.on {
		background: var(--accent);
		color: var(--on-accent);
		animation: add-pop 0.24s cubic-bezier(0.22, 1.35, 0.36, 1);
	}
	@keyframes add-pop {
		0% {
			scale: 0.86;
		}
		55% {
			scale: 1.08;
		}
		100% {
			scale: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.add.on {
			animation: none;
		}
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	strong {
		font-size: 16px;
		font-weight: 700;
	}
	.text .muted {
		font-size: 14px;
	}
	.picker-lists li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 12px 14px;
	}
</style>
