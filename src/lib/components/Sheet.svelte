<script lang="ts">
	import { Dialog } from 'bits-ui';
	import type { Snippet } from 'svelte';

	let {
		open = $bindable(false),
		onOpenChange,
		title,
		description,
		children
	}: {
		open: boolean;
		onOpenChange?: (open: boolean) => void;
		title: string;
		description?: string;
		children: Snippet;
	} = $props();
</script>

<Dialog.Root bind:open {onOpenChange}>
	<Dialog.Portal>
		<Dialog.Overlay
			class="fixed inset-0 z-40 bg-black/75 backdrop-blur-[2px] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 duration-150"
		/>
		<Dialog.Content
			class="sheet-panel fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85dvh] w-full max-w-[520px] flex-col gap-3.5 overflow-y-auto rounded-t-[16px] border-t border-border bg-popover px-4 pt-2.5 pb-[calc(24px+env(safe-area-inset-bottom))] text-popover-foreground shadow-2xl outline-none data-open:animate-in data-open:slide-in-from-bottom-6 data-open:fade-in-0 data-closed:animate-out data-closed:slide-out-to-bottom-4 data-closed:fade-out-0 duration-200 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-[14px] sm:border sm:pb-6"
		>
			<div class="handle" aria-hidden="true"></div>
			<div class="sheet-head">
				<Dialog.Title class="sheet-title">{title}</Dialog.Title>
				<Dialog.Close class="sheet-close" aria-label="Close">
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						aria-hidden="true"
					>
						<path d="M6 6l12 12M18 6 6 18" />
					</svg>
				</Dialog.Close>
			</div>
			{#if description}
				<Dialog.Description class="sheet-desc">{description}</Dialog.Description>
			{/if}
			{@render children()}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

<style>
	.handle {
		width: 36px;
		height: 4px;
		border-radius: 999px;
		background: var(--field);
		margin: 0 auto 2px;
		flex: none;
	}
	@media (min-width: 640px) {
		.handle {
			display: none;
		}
	}
	.sheet-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	:global(.sheet-title) {
		margin: 0;
		font-family: var(--display);
		font-size: 24px;
		font-weight: 800;
		letter-spacing: 0.5px;
		text-transform: uppercase;
		line-height: 1;
	}
	:global(.sheet-close) {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		margin: -6px -8px -6px 0;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--muted);
		cursor: pointer;
		transition:
			color 0.15s,
			background-color 0.15s;
	}
	:global(.sheet-close:hover) {
		color: var(--ink);
		background: var(--line);
	}
	:global(.sheet-close svg) {
		width: 18px;
		height: 18px;
	}
	:global(.sheet-desc) {
		margin: -6px 0 0;
		font-size: 14px;
		color: var(--muted);
	}
</style>
