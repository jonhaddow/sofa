<script lang="ts">
	import { enhance } from '$app/forms';
	import Poster from '#lib/components/Poster.svelte';
	import { stayShowing } from '#lib/forms.ts';
	import { formatVotes } from '#lib/titles.ts';
	import type { BookStatus } from '#lib/server/lists.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const b = $derived(data.book);
	const list = $derived(data.activeList);

	let pending = $state<BookStatus | null | undefined>();
	const status = $derived(pending === undefined ? data.status : pending);

	const colon = $derived(b.name.indexOf(': '));
	const mainTitle = $derived(colon > 0 ? b.name.slice(0, colon) : b.name);
	const subtitle = $derived(colon > 0 ? b.name.slice(colon + 2) : null);

	const facts = $derived([b.year, b.pages ? `${b.pages} pages` : null].filter(Boolean));
	const stars = (n: number) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
</script>

<svelte:head>
	<title>{b.name} · Sofa</title>
</svelte:head>

<main class="page">
	<a class="back" href={list ? `/?listId=${list.id}${status === 'read' ? '&list=seen' : ''}` : '/'}>
		{list ? list.name : 'Lists'}
	</a>

	{#if data.bookLists.length > 1 && list}
		<div class="chips" aria-label="Choose book list">
			{#each data.bookLists as l (l.id)}
				<a
					class="chip"
					class:on={l.id === list.id}
					href="/book/{b.id}?list={l.id}"
					data-sveltekit-replacestate
				>
					{l.name}
				</a>
			{/each}
		</div>
	{/if}

	<header>
		<div class="poster"><Poster path={b.cover} name={b.name} width="w342" /></div>
		<div class="heading">
			<h1>{mainTitle}</h1>
			{#if subtitle}<p class="subtitle">{subtitle}</p>{/if}
			{#if b.author}<p class="author">{b.author}</p>{/if}
			{#if facts.length}<p class="muted facts">{facts.join(' · ')}</p>{/if}
			{#if b.genres.length}<p class="muted genres">{b.genres.join(', ')}</p>{/if}
		</div>
	</header>

	{#if list}
		<div class="actions" aria-busy={pending !== undefined}>
			{#if status === null}
				<form
					method="POST"
					action="?/bookStatus"
					use:enhance={stayShowing(
						() => pending,
						(v) => (pending = v),
						() => 'want' as const
					)}
				>
					<input type="hidden" name="listId" value={list.id} />
					<input type="hidden" name="id" value={b.id} />
					<input type="hidden" name="status" value="want" />
					<button class="listed">+ Want to read</button>
				</form>
			{:else if status === 'want'}
				<form
					method="POST"
					action="?/bookStatus"
					use:enhance={stayShowing(
						() => pending,
						(v) => (pending = v),
						() => 'reading' as const
					)}
				>
					<input type="hidden" name="listId" value={list.id} />
					<input type="hidden" name="id" value={b.id} />
					<input type="hidden" name="status" value="reading" />
					<button class="listed on">Start reading</button>
				</form>
				<form
					method="POST"
					action="?/bookStatus"
					use:enhance={stayShowing(
						() => pending,
						(v) => (pending = v),
						() => 'read' as const
					)}
				>
					<input type="hidden" name="listId" value={list.id} />
					<input type="hidden" name="id" value={b.id} />
					<input type="hidden" name="status" value="read" />
					<button class="listed">Mark read</button>
				</form>
			{:else if status === 'reading'}
				<form
					method="POST"
					action="?/bookStatus"
					use:enhance={stayShowing(
						() => pending,
						(v) => (pending = v),
						() => 'read' as const
					)}
				>
					<input type="hidden" name="listId" value={list.id} />
					<input type="hidden" name="id" value={b.id} />
					<input type="hidden" name="status" value="read" />
					<button class="listed on">Mark read</button>
				</form>
				<form
					method="POST"
					action="?/bookStatus"
					use:enhance={stayShowing(
						() => pending,
						(v) => (pending = v),
						() => 'want' as const
					)}
				>
					<input type="hidden" name="listId" value={list.id} />
					<input type="hidden" name="id" value={b.id} />
					<input type="hidden" name="status" value="want" />
					<button class="listed">Back to want</button>
				</form>
			{:else}
				<form
					method="POST"
					action="?/bookStatus"
					use:enhance={stayShowing(
						() => pending,
						(v) => (pending = v),
						() => 'want' as const
					)}
				>
					<input type="hidden" name="listId" value={list.id} />
					<input type="hidden" name="id" value={b.id} />
					<input type="hidden" name="status" value="want" />
					<button class="listed on">✓ Read</button>
				</form>
			{/if}
			{#if status !== null}
				<form
					method="POST"
					action="?/remove"
					use:enhance={stayShowing(
						() => pending,
						(v) => (pending = v),
						() => null
					)}
				>
					<input type="hidden" name="listId" value={list.id} />
					<input type="hidden" name="kind" value="book" />
					<input type="hidden" name="id" value={b.id} />
					<button class="listed remove" aria-label="Remove {b.name} from {list.name}">
						Remove
					</button>
				</form>
			{/if}
		</div>
	{:else}
		<p class="note"><a href="/">Create a Books list</a> to save this book.</p>
	{/if}

	{#if b.rating != null}
		<section class="ratings" aria-label="Hardcover rating">
			{#if b.slug}
				<a class="score" href="https://hardcover.app/books/{b.slug}">
					<span class="source">Hardcover</span>
					<strong>★ {b.rating.toFixed(1)}</strong>
					{#if b.ratingsCount}<span class="votes">{formatVotes(b.ratingsCount)}</span>{/if}
				</a>
			{:else}
				<span class="score">
					<span class="source">Hardcover</span>
					<strong>★ {b.rating.toFixed(1)}</strong>
					{#if b.ratingsCount}<span class="votes">{formatVotes(b.ratingsCount)}</span>{/if}
				</span>
			{/if}
		</section>
	{/if}

	{#if b.description}
		<section class="about">
			<p>{b.description}</p>
		</section>
	{/if}

	{#if b.reviews.length}
		<section class="reviews" aria-labelledby="reviews-heading">
			<h2 id="reviews-heading">Hardcover reviews</h2>
			<ul class="review-list">
				{#each b.reviews as r, i (`${r.username}-${i}`)}
					<li class="card review">
						<div class="review-head">
							<strong>@{r.username}</strong>
							{#if r.rating != null}
								<span class="stars" aria-label="{r.rating} out of 5">{stars(r.rating)}</span>
							{/if}
						</div>
						<p>{r.text}</p>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</main>

<style>
	header {
		display: grid;
		grid-template-columns: 112px minmax(0, 1fr);
		gap: 16px;
		align-items: start;
	}
	.heading {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
	}
	h1 {
		font-size: 34px;
		line-height: 0.98;
		overflow-wrap: break-word;
		hyphens: auto;
	}
	.subtitle {
		font-size: 14px;
		line-height: 1.3;
		color: var(--muted);
		overflow-wrap: break-word;
	}
	.author {
		font-size: 16px;
		font-weight: 600;
	}
	.facts,
	.genres {
		font-size: 14px;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	.actions form {
		flex: 1 1 120px;
	}
	.listed {
		width: 100%;
		min-height: 48px;
		padding: 0 14px;
		border: 1.5px solid var(--field);
		border-radius: var(--radius);
		background: var(--card);
		color: var(--ink);
		font-size: 15px;
		font-weight: 700;
		cursor: pointer;
	}
	.listed.on {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--on-accent);
	}
	.listed.remove {
		color: var(--muted);
	}
	.ratings {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	.score {
		display: inline-flex;
		align-items: baseline;
		gap: 8px;
		padding: 10px 14px;
		border-radius: var(--radius);
		background: var(--card);
		box-shadow: var(--shadow);
		text-decoration: none;
	}
	.source {
		font-size: 13px;
		color: var(--muted);
	}
	.score strong {
		font-size: 17px;
		color: var(--accent);
	}
	.votes {
		font-size: 13px;
		color: var(--muted);
	}
	.about {
		font-size: 15px;
		line-height: 1.55;
		color: var(--ink);
	}
	.reviews {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.review-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.review {
		padding: 14px 16px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.review-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		font-size: 13px;
	}
	.stars {
		color: var(--accent);
		letter-spacing: 1px;
	}
	.review p {
		font-size: 14px;
		line-height: 1.5;
		color: var(--ink);
		white-space: pre-line;
	}
</style>
