<script lang="ts">
	// "Watched Harbour Lights S2 E2. Undo", floating above the tabs after an action.
	// Shows straight away on the tap and dismisses after 5s (pausing on hover/focus).
	let {
		message,
		onundo,
		ondismiss
	}: { message: string; onundo: () => void; ondismiss?: () => void } = $props();

	let hovered = $state(false);
	let focused = $state(false);
	const paused = $derived(hovered || focused);
	let remaining = 5000;

	$effect(() => {
		if (!ondismiss || paused) return;
		const started = Date.now();
		const timer = setTimeout(ondismiss, remaining);
		return () => {
			clearTimeout(timer);
			remaining = Math.max(0, remaining - (Date.now() - started));
		};
	});
</script>

<div
	class="undo"
	class:paused
	role="status"
	onpointerenter={() => (hovered = true)}
	onpointerleave={() => (hovered = false)}
	onfocusin={() => (focused = true)}
	onfocusout={() => (focused = false)}
>
	<span>{message}</span>
	<button type="button" onclick={onundo}>Undo</button>
	{#if ondismiss}<i class="timer" aria-hidden="true"></i>{/if}
</div>

<style>
	.undo {
		position: fixed;
		left: 50%;
		bottom: calc(var(--tabs) + 14px + env(safe-area-inset-bottom));
		translate: -50% 0;
		width: min(calc(100% - 32px), 448px);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 6px 6px 6px 16px;
		border-radius: var(--radius);
		overflow: hidden;
		background: var(--ink);
		color: var(--bg);
		font-size: 14px;
		font-weight: 600;
		box-shadow: 0 10px 30px rgb(0 0 0 / 0.45);
		animation: rise 0.18s ease-out;
		z-index: 30;
	}
	span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	button {
		flex: none;
		min-height: 36px;
		padding: 0 14px;
		border: 0;
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--bg) 16%, transparent);
		color: inherit;
		font-size: 13px;
		font-weight: 800;
		letter-spacing: 0.4px;
		text-transform: uppercase;
		cursor: pointer;
		transition: background-color 0.1s;
	}
	button:hover {
		background: color-mix(in srgb, var(--bg) 24%, transparent);
	}
	button:active {
		background: color-mix(in srgb, var(--bg) 32%, transparent);
	}
	.timer {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 3px;
		background: var(--accent);
		transform-origin: left;
		animation: drain 5s linear forwards;
	}
	.paused .timer {
		animation-play-state: paused;
	}
	@keyframes rise {
		from {
			opacity: 0;
			translate: -50% 12px;
		}
	}
	@keyframes drain {
		to {
			scale: 0 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.undo,
		.timer {
			animation: none;
		}
	}
</style>
