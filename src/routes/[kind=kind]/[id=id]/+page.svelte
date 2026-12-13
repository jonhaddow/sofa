<script lang="ts">
	import { enhance } from '$app/forms';
	import { afterNavigate } from '$app/navigation';
	import Poster from '#lib/components/Poster.svelte';
	import ShowEpisodes from '#lib/components/ShowEpisodes.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import WhereToWatch from '#lib/components/WhereToWatch.svelte';
	import { stayShowing } from '#lib/forms.ts';
	import { formatRuntime, formatVotes, imageUrl } from '#lib/titles.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = $derived(data.title);
	const list = $derived(data.activeList);

	const facts = $derived(
		[
			t.kind === 'movie' ? 'Film' : 'TV',
			t.years,
			t.seasons.length ? `${t.seasons.length} season${t.seasons.length === 1 ? '' : 's'}` : null,
			t.runtime ? formatRuntime(t.runtime) : null
		].filter(Boolean)
	);

	// What a tap has just changed, shown before the server answers.
	type Listing = { seen: boolean; listed: boolean };
	let pending = $state<Listing>();
	const show = (v: Listing | undefined) => (pending = v);
	const now = $derived(pending ?? { seen: data.seen, listed: data.listed });

	let playingTrailer = $state(false);
	let trailerThumbBroken = $state(false);
	afterNavigate(({ from, to }) => {
		pending = undefined;
		if (from?.url.pathname !== to?.url.pathname) {
			playingTrailer = false;
			trailerThumbBroken = false;
		}
	});

	/** CSP-safe fallback when a YouTube thumbnail 404s or returns its 120px grey placeholder. */
	function onThumbError(img: HTMLImageElement) {
		const fail = () => (trailerThumbBroken = true);
		const check = () => {
			if (img.naturalWidth <= 120) fail();
		};
		img.addEventListener('error', fail);
		img.addEventListener('load', check);
		if (img.complete) check();
		return () => {
			img.removeEventListener('error', fail);
			img.removeEventListener('load', check);
		};
	}

	// A seen film goes back to the watchlist (seen by mistake); otherwise add or remove.
	const main = $derived(
		data.seen
			? {
					action: t.kind === 'movie' ? '?/seen' : '?/remove',
					next: { seen: false, listed: t.kind === 'movie' }
				}
			: data.listed
				? { action: '?/remove', next: { seen: false, listed: false } }
				: { action: '?/add', next: { seen: false, listed: true } }
	);
	const label = $derived(now.seen ? '✓ Seen' : now.listed ? '✓ Watchlist' : '+ Watchlist');
</script>

<svelte:head>
	<title>{t.name} · Sofa</title>
</svelte:head>

{#if t.backdrop}
	<div class="backdrop" aria-hidden="true">
		<img src={imageUrl(t.backdrop, 'w780')} alt="" />
	</div>
{/if}

<main class="page" class:over-backdrop={!!t.backdrop}>
	<!-- To the list it's on. -->
	<a class="back" href={list ? `/?listId=${list.id}${data.seen ? '&list=seen' : ''}` : '/'}>
		{list ? list.name : 'Back'}
	</a>

	{#if data.matchingLists.length > 1 && list}
		<div class="chips" aria-label="Choose list">
			{#each data.matchingLists as l (l.id)}
				{@const isCurrent = l.id === list.id}
				{@const inList = isCurrent ? now.listed || now.seen : l.listed}
				<a
					class="chip"
					class:on={isCurrent}
					href="/{t.kind}/{t.id}?list={l.id}"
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
				<div class="poster"><Poster path={t.poster} name={t.name} width="w342" /></div>
				<div class="heading">
					<h1>{t.name}</h1>
					<p class="muted facts">
						{facts.join(' · ')}
						{#if t.certificate}<span class="cert">{t.certificate}</span>{/if}
					</p>
					{#if t.genres.length}
						<p class="muted genres">{t.genres.join(', ')}</p>
					{/if}
				</div>
			</header>

			{#if list}
				<div class="actions" aria-busy={pending !== undefined}>
					<form
						method="POST"
						action={main.action}
						use:enhance={stayShowing(
							() => pending,
							show,
							() => main.next
						)}
					>
						<input type="hidden" name="listId" value={list.id} />
						<input type="hidden" name="kind" value={t.kind} />
						<input type="hidden" name="id" value={t.id} />
						<Button
							variant={now.listed || now.seen ? 'secondary' : 'default'}
							class="w-full uppercase tracking-[0.4px]"
						>
							{label}
						</Button>
					</form>
					{#if !now.seen && (t.kind === 'movie' || t.latest)}
						<form
							method="POST"
							action="?/seen"
							use:enhance={stayShowing(
								() => pending,
								show,
								() => ({ seen: true, listed: true })
							)}
						>
							<input type="hidden" name="listId" value={list.id} />
							<input type="hidden" name="kind" value={t.kind} />
							<input type="hidden" name="id" value={t.id} />
							<input type="hidden" name="seen" value="1" />
							<Button variant="secondary" class="w-full uppercase tracking-[0.4px]">Seen it</Button>
						</form>
					{/if}
				</div>
			{:else}
				<p class="note">
					<a href="/">Create a {t.kind === 'movie' ? 'Films' : 'TV'} list</a> to save this.
				</p>
			{/if}

			{#if t.imdbId}
				<section class="ratings" aria-label="Ratings">
					{#await data.ratings}
						<span class="score loading">IMDb …</span>
					{:then r}
						{#if r?.imdb != null}
							<a class="score imdb" href="https://www.imdb.com/title/{t.imdbId}/">
								<span class="source">IMDb</span>
								<strong>{r.imdb.toFixed(1)}</strong>
								{#if r.imdbVotes}<span class="votes">{formatVotes(r.imdbVotes)}</span>{/if}
							</a>
						{/if}
						{#if r?.rottenTomatoes != null}
							<span class="score">
								<span class="source">Rotten Tomatoes</span>
								<strong>{r.rottenTomatoes}%</strong>
							</span>
						{/if}
						{#if r?.metacritic != null}
							<span class="score">
								<span class="source">Metacritic</span>
								<strong>{r.metacritic}</strong>
							</span>
						{/if}
					{/await}
				</section>
			{/if}
		</div>

		<div class="detail-body">
			{#if t.seasons.length && list}
				<ShowEpisodes
					listId={list.id}
					show={t.id}
					seasons={t.seasons}
					watchedBySeason={data.watchedBySeason}
					watchedAny={data.watchedAny}
					next={data.next}
				/>
			{/if}

			<WhereToWatch providers={t.providers} ours={data.ours} />

			{#if t.trailer}
				<section class="trailer-section" aria-label="Trailer">
					<div class="trailer">
						{#if playingTrailer}
							<iframe
								src="https://www.youtube-nocookie.com/embed/{t.trailer}?autoplay=1&rel=0"
								title="Trailer for {t.name}"
								referrerpolicy="strict-origin-when-cross-origin"
								allow="autoplay; encrypted-media; picture-in-picture"
								allowfullscreen
							></iframe>
						{:else}
							<button type="button" class="trailer-trigger" onclick={() => (playingTrailer = true)}>
								{#if !trailerThumbBroken}
									<img
										src="https://i.ytimg.com/vi/{t.trailer}/hqdefault.jpg"
										alt=""
										loading="lazy"
										{@attach onThumbError}
									/>
								{:else}
									<span class="trailer-fallback" aria-hidden="true"></span>
								{/if}
								<span class="play">
									<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5Z" /></svg>
									Watch the trailer
								</span>
							</button>
						{/if}
					</div>
					<a
						class="muted yt-link"
						href="https://www.youtube.com/watch?v={t.trailer}"
						target="_blank"
						rel="noreferrer"
					>
						Open on YouTube ↗
					</a>
				</section>
			{/if}

			{#if t.tagline || t.overview}
				<section class="about">
					{#if t.tagline}<p class="tagline">{t.tagline}</p>{/if}
					{#if t.overview}<p>{t.overview}</p>{/if}
				</section>
			{/if}
		</div>
	</div>
</main>

<style>
	/* The film's still, fading smoothly into the dark page behind the hero. */
	.backdrop {
		position: absolute;
		inset: 0 0 auto;
		height: calc(280px + env(safe-area-inset-top));
		overflow: hidden;
		z-index: -1;
	}
	.backdrop img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		mask-image: linear-gradient(
			to bottom,
			rgb(0 0 0 / 0.6) 0%,
			rgb(0 0 0 / 0.35) 55%,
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
		font-size: clamp(30px, 8vw, 40px);
		line-height: 0.96;
		overflow-wrap: break-word;
	}
	.facts,
	.genres {
		font-size: 14px;
	}
	.cert {
		display: inline-block;
		margin-left: 4px;
		padding: 0 6px;
		border: 1.5px solid currentColor;
		border-radius: var(--radius-sm);
		font-size: 12px;
		font-weight: 800;
		line-height: 18px;
	}
	.actions {
		display: flex;
		gap: 10px;
	}
	.actions form {
		flex: 1;
	}
	.ratings {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		min-height: 52px;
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
	.score .source {
		grid-column: 1 / -1;
		font-size: 12px;
		font-weight: 700;
		color: var(--muted);
	}
	.score strong {
		font-size: 20px;
		font-weight: 800;
	}
	.score .votes {
		font-size: 12px;
		color: var(--muted);
	}
	.imdb strong {
		color: #f5c518;
	}
	.loading {
		color: var(--muted);
		align-content: center;
	}
	.trailer-section {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.trailer {
		position: relative;
		aspect-ratio: 16 / 9;
		border-radius: var(--radius);
		overflow: hidden;
		background: var(--poster);
		box-shadow: var(--shadow);
	}
	.trailer:has(:focus-visible) {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}
	.trailer iframe {
		width: 100%;
		height: 100%;
		border: 0;
		display: block;
	}
	.trailer-trigger {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		padding: 0;
		border: 0;
		background: transparent;
		cursor: pointer;
	}
	.trailer-trigger:focus-visible {
		outline: none;
	}
	.trailer-trigger img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
		transition: scale 0.2s ease-out;
	}
	.trailer-trigger:hover img {
		scale: 1.02;
	}
	.trailer-fallback {
		display: block;
		width: 100%;
		height: 100%;
		background: linear-gradient(155deg, #24232c 0%, #15151a 100%);
	}
	.play {
		position: absolute;
		left: 12px;
		bottom: 12px;
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 8px 14px 8px 10px;
		border-radius: var(--radius-sm);
		background: var(--accent);
		color: var(--on-accent);
		font-weight: 800;
		font-size: 15px;
		box-shadow: 0 4px 16px rgb(0 0 0 / 0.45);
	}
	.play svg {
		width: 20px;
		height: 20px;
		fill: currentColor;
	}
	.yt-link {
		align-self: flex-end;
		font-size: 12px;
		text-decoration: none;
	}
	.yt-link:hover {
		color: var(--ink);
		text-decoration: underline;
	}
	.about {
		display: flex;
		flex-direction: column;
		gap: 10px;
		line-height: 1.55;
	}
	.tagline {
		font-style: italic;
		color: var(--muted);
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
