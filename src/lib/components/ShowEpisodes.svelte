<script lang="ts">
	import EpisodeCheck from '#lib/components/EpisodeCheck.svelte';
	import { formatDate, today } from '#lib/dates.ts';
	import { episodeCode, type Episode, type Season } from '#lib/titles.ts';

	let {
		listId,
		show,
		seasons,
		watchedBySeason,
		watchedAny,
		next
	}: {
		listId: number;
		show: number;
		seasons: Season[];
		watchedBySeason: Record<number, number>;
		watchedAny: boolean;
		next: Pick<Episode, 'season' | 'number' | 'name' | 'airDate'> | null;
	} = $props();

	const day = today();
	const nextOut = $derived(!!next?.airDate && next.airDate <= day);
</script>

<section class="episodes" aria-labelledby="episodes">
	<h2 id="episodes">Episodes</h2>

	{#if next && nextOut}
		<div class="card next">
			<span class="text">
				<span class="muted label">Up next · {episodeCode(next)}</span>
				<strong>{next.name}</strong>
			</span>
			<EpisodeCheck {listId} {show} season={next.season} episode={next.number} watched={false} />
		</div>
	{:else if next}
		<p class="note">
			{`${episodeCode(next)} ${next.airDate ? `is out ${formatDate(next.airDate, day)}` : 'has no date yet'}.`}
		</p>
	{:else if watchedAny}
		<p class="note">All caught up.</p>
	{/if}

	<ul class="list">
		{#each seasons as s (s.number)}
			{@const seen = watchedBySeason[s.number] ?? 0}
			{@const done = seen >= s.episodes && s.episodes > 0}
			{@const pct = s.episodes > 0 ? Math.min(100, Math.round((seen / s.episodes) * 100)) : 0}
			<li>
				<a href="/tv/{show}/season/{s.number}?list={listId}">
					<span class="row">
						<span>{s.name}</span>
						<span class="muted" class:done>
							{done ? '✓ Watched' : seen ? `${seen} of ${s.episodes}` : `${s.episodes} episodes`}
							<span class="go" aria-hidden="true">→</span>
						</span>
					</span>
					{#if seen > 0}
						<span class="bar" aria-hidden="true">
							<span class="fill" class:done style:width="{pct}%"></span>
						</span>
					{/if}
				</a>
			</li>
		{/each}
	</ul>
</section>

<style>
	.episodes {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.next {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 12px 12px 12px 16px;
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.label {
		font-size: 13px;
		font-weight: 700;
	}
	.list a {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 14px 16px;
		text-decoration: none;
		font-weight: 700;
		transition: background-color 0.12s;
	}
	.list a:hover {
		background: var(--card);
	}
	.row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
	}
	.done {
		color: var(--good);
	}
	.bar {
		height: 3px;
		border-radius: 999px;
		background: var(--line);
		overflow: hidden;
	}
	.fill {
		display: block;
		height: 100%;
		border-radius: 999px;
		background: var(--accent);
		transition: width 0.25s ease-out;
	}
	.fill.done {
		background: var(--good);
	}
</style>
