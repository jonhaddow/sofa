<script lang="ts">
	import { enhance } from '$app/forms';
	import { burstConfetti } from '#lib/confetti.ts';
	import { afterNavigate } from '$app/navigation';
	import Poster from '#lib/components/Poster.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { today } from '#lib/dates.ts';
	import { stayShowing } from '#lib/forms.ts';
	import type { BookStatus } from '#lib/server/lists.ts';
	import { formatVotes } from '#lib/titles.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const b = $derived(data.book);
	const list = $derived(data.activeList);

	let pending = $state<BookStatus | null | undefined>();
	let pendingDate = $state<string | undefined>();
	const status = $derived(pending === undefined ? data.status : pending);
	const finishedDay = $derived(pendingDate ?? data.seenAt?.slice(0, 10) ?? today());

	afterNavigate(() => {
		pending = undefined;
		pendingDate = undefined;
	});

	const colon = $derived(b.name.indexOf(': '));
	const mainTitle = $derived(colon > 0 ? b.name.slice(0, colon) : b.name);
	const subtitle = $derived(colon > 0 ? b.name.slice(colon + 2) : null);

	const facts = $derived([b.year, b.pages ? `${b.pages} pages` : null].filter(Boolean));
	const stars = (n: number) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));

	const bookStates: { key: BookStatus; label: string }[] = [
		{ key: 'want', label: 'Want' },
		{ key: 'reading', label: 'Reading' },
		{ key: 'read', label: 'Read' }
	];
</script>

<svelte:head>
	<title>{b.name} · Sofa</title>
</svelte:head>

{#if b.cover}
	<div class="backdrop" aria-hidden="true">
		<img src={b.cover} alt="" />
	</div>
{/if}

<main class="page" class:over-backdrop={!!b.cover}>
	<a class="back" href={list ? `/?listId=${list.id}${status === 'read' ? '&list=seen' : ''}` : '/'}>
		{list ? list.name : 'Lists'}
	</a>

	{#if data.bookLists.length > 1 && list}
		<div class="chips" aria-label="Choose book list">
			{#each data.bookLists as l (l.id)}
				{@const isCurrent = l.id === list.id}
				{@const inList = isCurrent ? status !== null : l.listed}
				<a
					class="chip"
					class:on={isCurrent}
					href="/book/{b.id}?list={l.id}"
					data-sveltekit-replacestate
				>
					{#if inList}<span class="in-list" aria-hidden="true">✓</span>{/if}
					{l.name}
				</a>
			{/each}
		</div>
	{/if}

	<div class="detail-layout">
		<div class="detail-lead">
			<header class="hero">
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
							class="full"
							use:enhance={stayShowing(
								() => pending,
								(v) => (pending = v),
								() => 'want' as const
							)}
						>
							<input type="hidden" name="listId" value={list.id} />
							<input type="hidden" name="id" value={b.id} />
							<input type="hidden" name="status" value="want" />
							<Button class="w-full uppercase tracking-[0.4px]">+ Want to read</Button>
						</form>
					{:else}
						<div class="status-group" role="group" aria-label="Reading status">
							{#each bookStates as s (s.key)}
								<form
									method="POST"
									action="?/bookStatus"
									use:enhance={(input) => {
										if (s.key === 'read' && pending === undefined && status !== 'read') {
											burstConfetti(input.submitter);
										}
										return stayShowing(
											() => pending,
											(v) => (pending = v),
											() => s.key
										)(input);
									}}
								>
									<input type="hidden" name="listId" value={list.id} />
									<input type="hidden" name="id" value={b.id} />
									<input type="hidden" name="status" value={s.key} />
									<button
										type={status === s.key ? 'button' : 'submit'}
										class="status-btn"
										class:active={status === s.key}
										aria-pressed={status === s.key}
									>
										{status === s.key ? `✓ ${s.label}` : s.label}
									</button>
								</form>
							{/each}
						</div>
						{#if status === 'read'}
							<form
								method="POST"
								action="?/bookFinished"
								class="finished-form"
								use:enhance={() =>
									async ({ result, update }) => {
										try {
											if (result.type === 'success') {
												await update({ reset: false, navigate: false });
											}
										} finally {
											pendingDate = undefined;
										}
									}}
							>
								<input type="hidden" name="listId" value={list.id} />
								<input type="hidden" name="id" value={b.id} />
								<label class="finished-field">
									<span class="muted">Finished</span>
									<input
										type="date"
										name="date"
										value={finishedDay}
										onchange={(e) => {
											if (!e.currentTarget.value) {
												e.currentTarget.value = finishedDay;
												return;
											}
											pendingDate = e.currentTarget.value;
											e.currentTarget.form?.requestSubmit();
										}}
									/>
								</label>
							</form>
						{/if}
						<form
							method="POST"
							action="?/remove"
							class="remove-form"
							use:enhance={stayShowing(
								() => pending,
								(v) => (pending = v),
								() => null
							)}
						>
							<input type="hidden" name="listId" value={list.id} />
							<input type="hidden" name="kind" value="book" />
							<input type="hidden" name="id" value={b.id} />
							<Button variant="destructive" size="sm" aria-label="Remove {b.name} from {list.name}">
								Remove from list
							</Button>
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
		</div>

		<div class="detail-body">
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
		</div>
	</div>
</main>

<style>
	/* Soft blurred cover wash behind the book hero, matching Film/TV backdrops. */
	.backdrop {
		position: absolute;
		inset: 0 0 auto;
		height: calc(260px + env(safe-area-inset-top));
		overflow: hidden;
		z-index: -1;
	}
	.backdrop img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		filter: blur(28px) saturate(1.2);
		scale: 1.15;
		mask-image: linear-gradient(
			to bottom,
			rgb(0 0 0 / 0.45) 0%,
			rgb(0 0 0 / 0.2) 60%,
			transparent 100%
		);
	}
	.over-backdrop .back {
		color: var(--ink);
		padding: 0 12px;
		min-height: 36px;
		border-radius: 999px;
		background: rgb(11 11 13 / 0.65);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		box-shadow: var(--shadow);
	}
	.in-list {
		margin-right: 5px;
		color: var(--accent);
	}
	.chip.on .in-list {
		color: inherit;
	}
	.detail-layout,
	.detail-lead,
	.detail-body {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	.hero {
		display: grid;
		grid-template-columns: 120px minmax(0, 1fr);
		gap: 16px;
		align-items: center;
	}
	.poster {
		box-shadow: 0 10px 28px rgb(0 0 0 / 0.4);
		border-radius: var(--radius-sm);
	}
	.heading {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
	}
	h1 {
		font-size: clamp(28px, 7.5vw, 38px);
		line-height: 0.96;
		overflow-wrap: break-word;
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
		flex-direction: column;
		gap: 8px;
	}
	.full {
		width: 100%;
	}
	.status-group {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 4px;
		padding: 4px;
		border-radius: var(--radius);
		background: var(--card);
		box-shadow: var(--shadow);
	}
	.status-group form {
		display: flex;
	}
	.status-btn {
		flex: 1;
		min-height: 42px;
		padding: 0 8px;
		border: 0;
		border-radius: calc(var(--radius) - 3px);
		background: transparent;
		color: var(--muted);
		font-size: 13px;
		font-weight: 700;
		letter-spacing: 0.4px;
		text-transform: uppercase;
		cursor: pointer;
		transition:
			background-color 0.15s,
			color 0.15s,
			opacity 0.1s;
	}
	.status-btn:hover {
		color: var(--ink);
	}
	.status-btn:active {
		opacity: 0.7;
	}
	.status-btn.active {
		background: var(--accent);
		color: var(--on-accent);
	}
	.finished-field {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 8px 12px;
		border-radius: var(--radius);
		background: var(--card);
		box-shadow: var(--shadow);
		font-size: 13px;
		font-weight: 700;
	}
	.finished-field input[type='date'] {
		border: 0;
		background: transparent;
		color: var(--ink);
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
	}
	.remove-form {
		align-self: flex-start;
	}
	.ratings {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.score {
		display: grid;
		grid-template-columns: auto auto;
		align-items: baseline;
		column-gap: 6px;
		padding: 8px 14px;
		border-radius: var(--radius);
		background: var(--card);
		box-shadow: var(--shadow);
		text-decoration: none;
		transition: background-color 0.12s;
	}
	a.score:hover {
		background: var(--card-hover);
	}
	.source {
		grid-column: 1 / -1;
		font-size: 12px;
		font-weight: 700;
		color: var(--muted);
	}
	.score strong {
		font-size: 20px;
		font-weight: 800;
		color: var(--accent);
	}
	.votes {
		font-size: 12px;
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

	@media (min-width: 960px) {
		.detail-layout {
			display: grid;
			grid-template-columns: 320px minmax(0, 1fr);
			gap: 32px;
			align-items: start;
		}
		.hero {
			grid-template-columns: minmax(0, 1fr);
			gap: 14px;
		}
		.hero .poster {
			width: 220px;
		}
	}
</style>
