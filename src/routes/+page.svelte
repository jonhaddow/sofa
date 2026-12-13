<script lang="ts">
	import { enhance } from '$app/forms';
	import { afterNavigate, goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { bookPath } from '#lib/books.ts';
	import EpisodeCheck from '#lib/components/EpisodeCheck.svelte';
	import Poster from '#lib/components/Poster.svelte';
	import Sheet from '#lib/components/Sheet.svelte';
	import UndoBar from '#lib/components/UndoBar.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import {
		episodeCode,
		imageUrl,
		MEDIA_KINDS,
		MEDIA_LABELS,
		titlePath,
		type MediaKind
	} from '#lib/titles.ts';
	import { SvelteSet } from 'svelte/reactivity';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let sheet = $state<'closed' | 'switch' | 'new'>('closed');
	let newKind = $state<MediaKind>('book');
	let newShared = $state(false);

	type SortKey = 'added' | 'az' | 'sub';
	let sortBy = $state<SortKey>('added');
	let filterOpen = $state(false);
	let filterText = $state('');
	let filterInput = $state<HTMLInputElement>();

	// Optimistic overrides for Reading -> Done and floating Undo bar.
	const doneBooks = new SvelteSet<number>();
	type UndoState = {
		key: number;
		message: string;
		settled: Promise<boolean>;
		run: () => Promise<void>;
	};
	let undo = $state<UndoState | null>(null);
	let undoSeq = 0;

	let lastListKey = '';
	afterNavigate(() => {
		doneBooks.clear();
		const listKey = `${data.activeList?.id ?? ''}-${data.seen ? '1' : '0'}`;
		if (listKey !== lastListKey) {
			lastListKey = listKey;
			sortBy = 'added';
			filterOpen = false;
			filterText = '';
			undo = null;
		}
	});

	$effect(() => {
		if (filterOpen) filterInput?.focus();
	});

	const active = $derived(data.activeList);
	const isBook = $derived(active?.kind === 'book');
	const isVideo = $derived(active?.kind === 'movie' || active?.kind === 'tv');

	const visibleReading = $derived(data.reading.filter((b) => !doneBooks.has(b.id)));

	const visibleItems = $derived.by(() => {
		const q = filterText.trim().toLowerCase();
		const filtered = q
			? data.items.filter(
					(t) =>
						t.name.toLowerCase().includes(q) || (t.subtitle?.toLowerCase().includes(q) ?? false)
				)
			: data.items;
		if (sortBy === 'added') return filtered;
		return [...filtered].sort((a, b) => {
			if (sortBy === 'az') return a.name.localeCompare(b.name);
			return (
				(a.subtitle ?? '\uffff').localeCompare(b.subtitle ?? '\uffff') ||
				a.name.localeCompare(b.name)
			);
		});
	});

	const sortLabels = $derived<Record<SortKey, string>>({
		added: 'Added',
		az: 'A–Z',
		sub: isBook ? 'Author' : 'Year'
	});

	function showUndo(message: string, settled: Promise<boolean>, run: () => Promise<void>) {
		const key = ++undoSeq;
		undo = { key, message, settled, run };
		void settled.then((ok) => {
			if (!ok && undo?.key === key) undo = null;
		});
	}

	async function postAction(action: string, fields: Record<string, string | number>) {
		const body = new FormData();
		for (const [k, v] of Object.entries(fields)) body.set(k, String(v));
		await fetch(action, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		await invalidateAll();
	}

	function triggerUndo() {
		const current = undo;
		if (!current) return;
		undo = null;
		void (async () => {
			// Wait for the original POST so Undo never races ahead of it; skip if it failed.
			if (!(await current.settled)) return;
			await current.run();
		})();
	}

	/** This page's address with filters changed (null clears one). */
	function href(change: Record<string, string | null>) {
		const all = { ...Object.fromEntries(page.url.searchParams), ...change };
		if (change.listId) {
			all.list = all.mine = all.rent = all.genre = all.on = all.kind = null;
		}
		if (all.list) all.mine = null;
		if (all.list) all.rent = all.genre = null;
		const q = Object.entries(all)
			.filter((e): e is [string, string] => !!e[1])
			.map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
			.join('&');
		return q ? `/?${q}` : '/';
	}
	const toggle = (name: string, on: boolean) => href({ [name]: on ? null : '1' });

	const stateTabs = $derived(
		isBook
			? [
					{ list: null, label: 'Want to read', count: data.counts.active },
					{ list: 'seen', label: 'Read', count: data.counts.seen }
				]
			: [
					{ list: null, label: 'Watchlist', count: data.counts.active },
					{ list: 'seen', label: 'Seen', count: data.counts.seen }
				]
	);

	function itemHref(item: { kind: MediaKind; id: number }) {
		if (!active) return '/';
		return item.kind === 'book'
			? bookPath(item.id, active.id)
			: `${titlePath({ kind: item.kind, id: item.id })}?list=${active.id}`;
	}
</script>

<svelte:head>
	<title>{active ? `${active.name} · ` : ''}Sofa</title>
</svelte:head>

<main class="page">
	{#if !active}
		<section class="card empty">
			<h1>Sofa</h1>
			<p>No lists yet.</p>
			<p class="muted">Create a list for films, TV shows or books.</p>
			<Button type="button" onclick={() => (sheet = 'new')}>+ New list</Button>
		</section>
	{:else}
		<header class="masthead">
			<h1 class="sr">{active.name}</h1>
			<button
				type="button"
				class="list-trigger"
				aria-haspopup="dialog"
				aria-expanded={sheet === 'switch'}
				onclick={() => (sheet = 'switch')}
			>
				<span class="trigger-main">
					<span class="dot {active.kind}" aria-hidden="true"></span>
					<span class="trigger-name">{active.name}</span>
				</span>
				<span class="trigger-meta">
					<span class="badge" class:shared={active.shared}>
						{active.shared ? 'Shared' : 'Private'}
					</span>
					<svg
						class="chevron"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2.2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path d="m7 10 5 5 5-5" />
					</svg>
				</span>
			</button>

			<nav class="state-tabs" aria-label="List state" data-sveltekit-reset="false">
				{#each stateTabs as l (l.label)}
					{@const current = !!l.list === data.seen}
					<a
						href={href({ list: l.list })}
						class:current
						aria-current={current ? 'page' : undefined}
						data-sveltekit-replacestate
					>
						<span>{l.label}</span>
						{#if l.count > 0}
							<span class="tab-count">{l.count}</span>
						{/if}
					</a>
				{/each}
			</nav>
		</header>

		{#if !data.total && data.seen}
			<section class="card empty">
				<p class="empty-title">{isBook ? 'Nothing read yet.' : 'Nothing seen yet.'}</p>
				<p class="muted">
					{#if isBook}
						Books go here once you mark them read.
					{:else if active.kind === 'movie'}
						Films go here when you mark them seen.
					{:else}
						Shows go here once you’re caught up.
					{/if}
				</p>
			</section>
		{:else if !data.total}
			<section class="card empty">
				<p class="empty-title">Nothing here yet.</p>
				<p class="muted">
					{#if isBook}
						Search for books or import your Goodreads library.
					{:else}
						Search for {active.kind === 'movie' ? 'films' : 'shows'} and add them with
						<strong>+</strong>.
					{/if}
				</p>
				<div class="empty-actions">
					<Button href="/search?kind={active.kind}">Search</Button>
					{#if isBook}
						<Button variant="outline" href="/import?listId={active.id}">
							Import Goodreads CSV
						</Button>
					{/if}
				</div>
			</section>
		{:else}
			{#if data.upNext.length}
				<section class="up-next" aria-labelledby="up-next">
					<h2 id="up-next">Up next</h2>
					<ul class="list">
						{#each data.upNext as e (e.id)}
							{@const listId = active.id}
							<li>
								<a href="/tv/{e.id}?list={listId}">
									<span class="thumb">
										{#if e.still}
											<img src={imageUrl(e.still, 'w185')} alt="" loading="lazy" />
										{:else}
											<Poster path={e.poster} name={e.name} width="w92" />
										{/if}
									</span>
									<span class="text">
										<strong>{e.name}</strong>
										<span class="muted">{episodeCode(e)} · {e.episodeName}</span>
									</span>
								</a>
								<EpisodeCheck
									{listId}
									show={e.id}
									season={e.season}
									episode={e.number}
									watched={false}
									onchanged={(next: boolean, settled: Promise<boolean>) => {
										if (!next) return;
										const { id, season, number, name } = e;
										showUndo(`Watched ${name} ${episodeCode({ season, number })}`, settled, () =>
											postAction('?/watched', {
												listId,
												show: id,
												season,
												episode: number,
												watched: 0
											})
										);
									}}
								/>
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if visibleReading.length}
				<section class="up-next" aria-labelledby="reading">
					<h2 id="reading">Reading</h2>
					<ul class="list">
						{#each visibleReading as b (b.id)}
							{@const listId = active.id}
							<li>
								<a href={bookPath(b.id, listId)}>
									<span class="book-thumb">
										<Poster path={b.poster} name={b.name} width="w92" />
									</span>
									<span class="text">
										<strong>{b.name}</strong>
										{#if b.author}<span class="muted">{b.author}</span>{/if}
									</span>
								</a>
								<form
									method="POST"
									action="?/bookStatus"
									use:enhance={({ cancel }) => {
										const { id, name } = b;
										if (doneBooks.has(id)) return cancel();
										doneBooks.add(id);
										let finish!: (ok: boolean) => void;
										const settled = new Promise<boolean>((r) => (finish = r));
										showUndo(`Marked read: ${name}`, settled, async () => {
											doneBooks.delete(id);
											await postAction('?/bookStatus', { listId, id, status: 'reading' });
										});
										return async ({ result, update }) => {
											try {
												await update({ navigate: false });
												finish(result.type === 'success');
											} catch {
												finish(false);
											} finally {
												doneBooks.delete(id);
											}
										};
									}}
								>
									<input type="hidden" name="listId" value={listId} />
									<input type="hidden" name="id" value={b.id} />
									<input type="hidden" name="status" value="read" />
									<Button size="sm" variant="outline">Done</Button>
								</form>
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			<div class="chips" data-sveltekit-reset="false">
				{#if data.on}
					<a
						class="chip on"
						href={href({ on: null })}
						aria-label="On {data.on.name}: show all"
						data-sveltekit-replacestate
					>
						On {data.on.name} ✕
					</a>
				{/if}
				{#if isVideo && data.hasServices && !data.seen}
					<a
						class="chip"
						class:on={data.mine}
						href={toggle('mine', data.mine)}
						aria-current={data.mine ? 'true' : undefined}
						data-sveltekit-replacestate
					>
						On our services
					</a>
				{/if}
				{#if !data.seen && active.kind === 'movie'}
					<a
						class="chip"
						class:on={data.rent}
						href={toggle('rent', data.rent)}
						aria-current={data.rent ? 'true' : undefined}
						data-sveltekit-replacestate
					>
						To rent
					</a>
				{/if}
				{#if data.genres.length}
					<label class="chip select-chip" class:on={data.genre}>
						<span>{data.genre ?? 'Genre'} ▾</span>
						<select
							aria-label="Genre"
							value={data.genre ?? ''}
							onchange={(e) =>
								goto(href({ genre: e.currentTarget.value }), {
									replace: true,
									reset: false
								})}
						>
							<option value="">Any genre</option>
							{#each data.genres as g (g)}
								<option value={g}>{g}</option>
							{/each}
						</select>
					</label>
				{/if}
				{#if data.items.length > 1}
					<label class="chip select-chip" class:on={sortBy !== 'added'}>
						<span>Sort: {sortLabels[sortBy]} ▾</span>
						<select
							aria-label="Sort"
							value={sortBy}
							onchange={(e) => (sortBy = e.currentTarget.value as SortKey)}
						>
							<option value="added">Recently added</option>
							<option value="az">A–Z</option>
							<option value="sub">{sortLabels.sub}</option>
						</select>
					</label>
				{/if}
				{#if data.items.length > 1 || filterOpen}
					<button
						type="button"
						class="chip icon-chip"
						class:on={filterOpen || !!filterText.trim()}
						aria-expanded={filterOpen}
						aria-label="Filter list"
						onclick={() => {
							filterOpen = !filterOpen;
							if (!filterOpen) filterText = '';
						}}
					>
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
						>
							<circle cx="11" cy="11" r="6.5" />
							<path d="m16 16 4.5 4.5" />
						</svg>
					</button>
				{/if}
				{#if isBook && !data.seen}
					<a class="chip" href="/import?listId={active.id}">Import CSV</a>
				{/if}
			</div>

			{#if filterOpen}
				<div class="list-filter">
					<input
						bind:this={filterInput}
						type="search"
						bind:value={filterText}
						placeholder={isBook ? 'Filter by title or author' : 'Filter this list'}
						aria-label={isBook ? 'Filter by title or author' : 'Filter this list'}
						autocomplete="off"
					/>
					{#if filterText}
						<button
							type="button"
							class="clear-filter"
							aria-label="Clear filter"
							onclick={() => {
								filterText = '';
								filterInput?.focus();
							}}
						>
							✕
						</button>
					{/if}
				</div>
			{/if}

			{#if visibleItems.length}
				<ul class="grid">
					{#each visibleItems as t (`${t.kind}-${t.id}`)}
						<li>
							<a href={itemHref(t)}>
								<span class="poster" class:in-progress={!!t.next}>
									<Poster path={t.poster} name={t.name} />
									{#if t.on[0]?.logo}
										<span class="services-badge">
											<img
												class="service"
												src={imageUrl(t.on[0].logo, 'w92')}
												alt=""
												title={t.on.map((s) => s.name).join(', ')}
											/>
											{#if t.on.length > 1}
												<span class="more-services" aria-hidden="true">+{t.on.length - 1}</span>
											{/if}
										</span>
									{/if}
									{#if t.next}
										<span class="progress-pill" aria-hidden="true">{t.next}</span>
									{/if}
								</span>
								<span class="name">{t.name}</span>
								{#if isBook && t.subtitle}
									<span class="muted author">{t.subtitle}</span>
								{/if}
								{#if t.on.length}
									<span class="sr">, on {t.on.map((s) => s.name).join(', ')}</span>
								{/if}
							</a>
						</li>
					{/each}
				</ul>
			{:else if !visibleReading.length}
				<p class="muted">
					{#if data.mine || data.rent || data.genre || data.on || filterText.trim()}
						Nothing matches.
					{:else}
						No {active.kind === 'movie' ? 'films' : active.kind === 'tv' ? 'shows' : 'books'} here yet.
					{/if}
				</p>
			{/if}

			{#if isVideo && !data.hasServices && !data.seen}
				<p class="note">
					<a href="/services">Pick your streaming services</a> to see what you can watch for free.
				</p>
			{/if}
		{/if}
	{/if}
</main>

{#if undo}
	{#key undo.key}
		<UndoBar message={undo.message} onundo={triggerUndo} ondismiss={() => (undo = null)} />
	{/key}
{/if}

<Sheet
	open={sheet !== 'closed'}
	onOpenChange={(v) => {
		if (!v) sheet = 'closed';
	}}
	title={sheet === 'new' ? 'New list' : 'Lists'}
>
	{#if sheet === 'new'}
		<form method="POST" action="?/createList" class="new-form">
			<label class="field">
				<span class="muted">Name</span>
				<input
					type="text"
					name="name"
					required
					maxlength="60"
					placeholder="e.g. My Books, My Films"
					autocomplete="off"
				/>
			</label>
			<div class="field">
				<span class="muted">Type</span>
				<div class="pill-group three">
					{#each MEDIA_KINDS as k (k)}
						<button type="button" class:active={newKind === k} onclick={() => (newKind = k)}>
							{MEDIA_LABELS[k]}
						</button>
					{/each}
				</div>
				<input type="hidden" name="kind" value={newKind} />
			</div>
			<div class="field">
				<span class="muted">Visibility</span>
				<div class="pill-group">
					<button type="button" class:active={!newShared} onclick={() => (newShared = false)}>
						Private
					</button>
					<button type="button" class:active={newShared} onclick={() => (newShared = true)}>
						Shared
					</button>
				</div>
				<input type="hidden" name="shared" value={newShared ? '1' : '0'} />
			</div>
			<Button type="submit" class="w-full">Create list</Button>
		</form>
	{:else}
		<ul class="list sheet-lists">
			{#each data.lists as l (l.id)}
				{@const isCurrent = active?.id === l.id}
				<li class:current={isCurrent}>
					<a href={href({ listId: String(l.id) })} onclick={() => (sheet = 'closed')}>
						<span class="dot {l.kind}" aria-hidden="true"></span>
						<span class="text">
							<strong>{l.name}</strong>
							<span class="muted">
								{MEDIA_LABELS[l.kind]} · {l.shared ? 'Shared' : 'Private'}
							</span>
						</span>
						{#if isCurrent}
							<span class="check" aria-hidden="true">✓</span>
						{/if}
					</a>
				</li>
			{/each}
		</ul>
		<Button type="button" class="w-full" onclick={() => (sheet = 'new')}>+ New list</Button>
	{/if}
</Sheet>

<style>
	.masthead {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.list-trigger {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		width: 100%;
		min-height: 52px;
		padding: 8px 14px;
		border-radius: var(--radius);
		border: 1px solid var(--line);
		background: var(--card);
		color: var(--ink);
		text-align: left;
		cursor: pointer;
		transition:
			background-color 0.15s,
			border-color 0.15s,
			scale 0.1s;
	}
	.list-trigger:hover {
		background: var(--card-hover);
		border-color: var(--field);
	}
	.list-trigger:active {
		scale: 0.99;
	}
	.trigger-main {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}
	.trigger-name {
		font-family: var(--display);
		font-size: 30px;
		font-weight: 800;
		letter-spacing: 0.4px;
		text-transform: uppercase;
		line-height: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.trigger-meta {
		display: flex;
		align-items: center;
		gap: 8px;
		flex: none;
	}
	.dot {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		flex: none;
		background: var(--accent);
	}
	.dot.movie {
		background: #ff9f68;
	}
	.dot.book {
		background: #7dc8ff;
	}
	.badge {
		flex: none;
		font-size: 10px;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		padding: 3px 7px;
		border-radius: 4px;
		background: var(--line);
		color: var(--muted);
	}
	.badge.shared {
		background: var(--note-bg);
		color: var(--note-ink);
	}
	.chevron {
		width: 18px;
		height: 18px;
		color: var(--muted);
	}
	.state-tabs {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 4px;
		padding: 4px;
		border-radius: var(--radius);
		background: var(--card);
		box-shadow: var(--shadow);
	}
	.state-tabs a {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 7px;
		min-height: 40px;
		padding: 0 12px;
		border-radius: calc(var(--radius) - 3px);
		font-size: 13px;
		font-weight: 700;
		letter-spacing: 0.5px;
		text-transform: uppercase;
		color: var(--muted);
		text-decoration: none;
		transition:
			background-color 0.15s,
			color 0.15s,
			opacity 0.1s;
	}
	.state-tabs a:hover {
		color: var(--ink);
	}
	.state-tabs a:active {
		opacity: 0.7;
	}
	.state-tabs a.current {
		background: var(--surface-raised);
		color: var(--ink);
		box-shadow: 0 0 0 1px rgb(255 255 255 / 0.08);
	}
	.tab-count {
		font-size: 12px;
		font-weight: 700;
		color: var(--muted);
	}
	.state-tabs a.current .tab-count {
		color: var(--accent);
	}
	@media (min-width: 960px) {
		.masthead {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
			gap: 16px;
		}
		.list-trigger {
			width: auto;
			min-width: 280px;
			max-width: 460px;
		}
		.state-tabs {
			width: 300px;
			flex: none;
		}
	}
	.select-chip select {
		position: absolute;
		inset: 0;
		width: 100%;
		margin: 0;
		opacity: 0;
		font-size: 16px;
		cursor: pointer;
	}
	.select-chip:has(select:focus-visible) {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}
	.icon-chip {
		padding: 0 12px;
	}
	.icon-chip svg {
		width: 18px;
		height: 18px;
	}
	.list-filter {
		position: relative;
		display: flex;
		align-items: center;
	}
	.list-filter input {
		width: 100%;
		min-height: 44px;
		padding: 8px 42px 8px 14px;
		border-radius: var(--radius);
		border: 1.5px solid var(--field);
		background: var(--card);
		font-size: 16px;
	}
	.list-filter input::-webkit-search-cancel-button {
		-webkit-appearance: none;
		appearance: none;
	}
	.list-filter input:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
		border-color: transparent;
	}
	.clear-filter {
		position: absolute;
		right: 4px;
		width: 36px;
		height: 36px;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--muted);
		font-size: 15px;
		cursor: pointer;
	}
	.clear-filter:hover {
		color: var(--ink);
	}
	.up-next {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.up-next li {
		display: flex;
		align-items: center;
		gap: 8px;
		padding-right: 12px;
	}
	.up-next a {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 0 10px 12px;
		text-decoration: none;
	}
	.thumb {
		flex: none;
		width: 96px;
		aspect-ratio: 16 / 9;
		border-radius: var(--radius-sm);
		overflow: hidden;
		background: var(--poster);
		display: flex;
		justify-content: center;
	}
	.thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.thumb :global(.poster) {
		height: 100%;
		border-radius: 0;
	}
	.book-thumb {
		flex: none;
		width: 40px;
	}
	.up-next .text {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.up-next .muted {
		font-size: 13px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.empty {
		padding: 24px 20px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 10px;
	}
	.empty-title {
		font-size: 17px;
		font-weight: 700;
	}
	.empty-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 6px;
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 16px 12px;
	}
	@media (min-width: 960px) {
		.grid {
			grid-template-columns: repeat(5, minmax(0, 1fr));
			gap: 22px 16px;
		}
	}
	.grid a {
		display: flex;
		flex-direction: column;
		gap: 6px;
		text-decoration: none;
	}
	.grid a:active .poster {
		scale: 0.97;
	}
	.poster {
		position: relative;
		border-radius: var(--radius-sm);
		overflow: hidden;
		transition: scale 0.1s;
	}
	.poster.in-progress::after {
		content: '';
		position: absolute;
		inset: auto 0 0;
		height: 3px;
		background: var(--accent);
	}
	.services-badge {
		position: absolute;
		left: 6px;
		bottom: 6px;
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.poster.in-progress .services-badge {
		bottom: 8px;
	}
	.service {
		width: 26px;
		height: 26px;
		border-radius: var(--radius-sm);
		box-shadow:
			0 0 0 1.5px rgb(11 11 13 / 0.85),
			0 2px 8px rgb(0 0 0 / 0.55);
	}
	.more-services {
		padding: 2px 5px;
		border-radius: 4px;
		background: rgb(11 11 13 / 0.82);
		color: var(--ink);
		font-size: 10px;
		font-weight: 800;
		line-height: 1.2;
		box-shadow: 0 0 0 1px rgb(255 255 255 / 0.12);
	}
	.progress-pill {
		position: absolute;
		right: 6px;
		top: 6px;
		padding: 2px 6px;
		border-radius: 4px;
		background: rgb(11 11 13 / 0.82);
		color: var(--accent);
		font-size: 10px;
		font-weight: 800;
		letter-spacing: 0.3px;
		line-height: 1.2;
		box-shadow: 0 0 0 1px rgb(255 255 255 / 0.12);
	}
	.name {
		font-size: 13px;
		font-weight: 700;
		line-height: 1.25;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.author {
		font-size: 12px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.sheet-lists li.current {
		background: var(--note-bg);
	}
	.sheet-lists a {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 56px;
		padding: 10px 14px;
		text-decoration: none;
		transition: background-color 0.12s;
	}
	.sheet-lists a:hover {
		background: var(--card-hover);
	}
	.sheet-lists li.current a:hover {
		background: var(--note-bg);
	}
	.sheet-lists .text {
		display: flex;
		flex-direction: column;
		gap: 2px;
		flex: 1;
		min-width: 0;
	}
	.sheet-lists .muted {
		font-size: 13px;
	}
	.sheet-lists .check {
		color: var(--accent);
		font-weight: 800;
		font-size: 16px;
		flex: none;
	}
	.new-form {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.new-form .field {
		font-size: 13px;
		font-weight: 700;
	}
	.new-form input[type='text'] {
		width: 100%;
		min-height: 46px;
		padding: 10px 14px;
		border-radius: var(--radius);
		border: 1.5px solid var(--field);
		background: var(--bg);
		color: var(--ink);
		font-size: 16px;
	}
	.pill-group {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 4px;
		padding: 4px;
		border-radius: var(--radius);
		background: var(--bg);
		border: 1px solid var(--line);
	}
	.pill-group.three {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	.pill-group button {
		min-height: 40px;
		border: 0;
		border-radius: calc(var(--radius) - 3px);
		background: transparent;
		color: var(--muted);
		font-size: 13px;
		font-weight: 700;
		letter-spacing: 0.5px;
		text-transform: uppercase;
		cursor: pointer;
		transition:
			background-color 0.15s,
			color 0.15s;
	}
	.pill-group button.active {
		background: var(--ink);
		color: var(--bg);
	}
</style>
