<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { bookPath } from '#lib/books.ts';
	import EpisodeCheck from '#lib/components/EpisodeCheck.svelte';
	import Poster from '#lib/components/Poster.svelte';
	import Sheet from '#lib/components/Sheet.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import {
		episodeCode,
		imageUrl,
		MEDIA_KINDS,
		MEDIA_LABELS,
		titlePath,
		type MediaKind
	} from '#lib/titles.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let sheet = $state<'closed' | 'switch' | 'new'>('closed');
	let newKind = $state<MediaKind>('book');
	let newShared = $state(false);

	const active = $derived(data.activeList);
	const isBook = $derived(active?.kind === 'book');
	const isVideo = $derived(active?.kind === 'movie' || active?.kind === 'tv');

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
							<li>
								<a href="/tv/{e.id}?list={active.id}">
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
									listId={active.id}
									show={e.id}
									season={e.season}
									episode={e.number}
									watched={false}
								/>
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if data.reading.length}
				<section class="up-next" aria-labelledby="reading">
					<h2 id="reading">Reading</h2>
					<ul class="list">
						{#each data.reading as b (b.id)}
							<li>
								<a href={bookPath(b.id, active.id)}>
									<span class="book-thumb">
										<Poster path={b.poster} name={b.name} width="w92" />
									</span>
									<span class="text">
										<strong>{b.name}</strong>
										{#if b.author}<span class="muted">{b.author}</span>{/if}
									</span>
								</a>
								<form method="POST" action="?/bookStatus" use:enhance>
									<input type="hidden" name="listId" value={active.id} />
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
					<label class="chip genre" class:on={data.genre}>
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
				{#if isBook && !data.seen}
					<a class="chip" href="/import?listId={active.id}">Import CSV</a>
				{/if}
			</div>

			{#if data.items.length}
				<ul class="grid">
					{#each data.items as t (`${t.kind}-${t.id}`)}
						<li>
							<a href={itemHref(t)}>
								<span class="poster">
									<Poster path={t.poster} name={t.name} />
									{#if t.on[0]?.logo}
										<img
											class="service"
											src={imageUrl(t.on[0].logo, 'w92')}
											alt=""
											title={t.on.map((s) => s.name).join(', ')}
										/>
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
			{:else if !data.reading.length}
				<p class="muted">
					{#if data.mine || data.rent || data.genre || data.on}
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
	.genre select {
		position: absolute;
		inset: 0;
		width: 100%;
		margin: 0;
		opacity: 0;
		font-size: 16px;
		cursor: pointer;
	}
	.genre:has(select:focus-visible) {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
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
		transition: scale 0.1s;
	}
	.service {
		position: absolute;
		left: 6px;
		bottom: 6px;
		width: 28px;
		height: 28px;
		border-radius: var(--radius-sm);
		box-shadow: 0 2px 6px rgb(0 0 0 / 0.45);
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
