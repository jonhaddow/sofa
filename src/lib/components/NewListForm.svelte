<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.ts';
	import { MEDIA_KINDS, MEDIA_LABELS, type MediaKind } from '#lib/titles.ts';

	let kind = $state<MediaKind>('book');
	let shared = $state(false);
</script>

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
				<button
					type="button"
					class:active={kind === k}
					aria-pressed={kind === k}
					onclick={() => (kind = k)}
				>
					{MEDIA_LABELS[k]}
				</button>
			{/each}
		</div>
		<input type="hidden" name="kind" value={kind} />
	</div>
	<div class="field">
		<span class="muted">Visibility</span>
		<div class="pill-group">
			<button
				type="button"
				class:active={!shared}
				aria-pressed={!shared}
				onclick={() => (shared = false)}
			>
				Private
			</button>
			<button
				type="button"
				class:active={shared}
				aria-pressed={shared}
				onclick={() => (shared = true)}
			>
				Shared
			</button>
		</div>
		<input type="hidden" name="shared" value={shared ? '1' : '0'} />
	</div>
	<Button type="submit" class="w-full">Create list</Button>
</form>

<style>
	.new-form {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.field {
		font-size: 13px;
		font-weight: 700;
	}
	input[type='text'] {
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
