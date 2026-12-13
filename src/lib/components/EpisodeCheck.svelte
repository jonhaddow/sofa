<script lang="ts">
	import { enhance } from '$app/forms';
	import { episodeCode } from '#lib/titles.ts';

	let {
		listId,
		show,
		season,
		episode,
		watched,
		onchanged
	}: {
		listId: number;
		show: number;
		season: number;
		episode: number;
		watched: boolean;
		onchanged?: (next: boolean, settled: Promise<boolean>) => void;
	} = $props();

	const code = $derived(episodeCode({ season, number: episode }));
	// Ticked or not on the tap, before the server answers.
	let pending = $state<boolean>();
	const on = $derived(pending ?? watched);
</script>

<!-- A round tick: tap to mark the episode watched, tap again to undo. -->
<form
	method="POST"
	action="?/watched"
	use:enhance={({ cancel }) => {
		if (pending !== undefined) return cancel();
		const next = !watched;
		pending = next;
		let finish!: (ok: boolean) => void;
		const settled = new Promise<boolean>((r) => (finish = r));
		onchanged?.(next, settled);
		return async ({ result, update }) => {
			try {
				await update({ navigate: false });
				finish(result.type === 'success');
			} catch {
				finish(false);
			} finally {
				pending = undefined;
			}
		};
	}}
>
	<input type="hidden" name="listId" value={listId} />
	<input type="hidden" name="show" value={show} />
	<input type="hidden" name="season" value={season} />
	<input type="hidden" name="episode" value={episode} />
	<input type="hidden" name="watched" value={watched ? '0' : '1'} />
	<button class:on aria-label={on ? `${code} watched; mark not watched` : `Mark ${code} watched`}>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12.5 4 4 8-9" /></svg>
	</button>
</form>

<style>
	button {
		width: 44px;
		height: 44px;
		border-radius: var(--radius);
		border: 2px solid var(--field);
		background: transparent;
		color: var(--muted);
		display: grid;
		place-items: center;
		cursor: pointer;
		transition:
			background-color 0.15s,
			border-color 0.15s,
			color 0.15s,
			scale 0.1s;
	}
	button:hover {
		border-color: var(--muted);
		color: var(--ink);
	}
	button:active {
		scale: 0.9;
	}
	button.on {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--on-accent);
		animation: check-pop 0.24s cubic-bezier(0.22, 1.35, 0.36, 1);
	}
	svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	@keyframes check-pop {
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
		button.on {
			animation: none;
		}
	}
</style>
