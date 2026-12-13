<script lang="ts">
	let { path = '/' }: { path?: string } = $props();

	const variant = $derived<'detail' | 'rows' | 'grid'>(
		/^\/(movie|tv|book)\//.test(path)
			? 'detail'
			: /^\/(search|settings|services|notifications|import)/.test(path)
				? 'rows'
				: 'grid'
	);
</script>

<!-- A page still loading, after a tap: grey shapes shaped for the destination page. -->
<main class="page" aria-busy="true" aria-label="Loading">
	{#if variant === 'detail'}
		<span class="bone back-bone"></span>
		<div class="hero">
			<span class="bone detail-poster"></span>
			<div class="hero-lines">
				<span class="bone title-bone"></span>
				<span class="bone meta-bone"></span>
				<span class="bone meta-bone short"></span>
			</div>
		</div>
		<div class="actions-bone">
			<span class="bone btn-bone"></span>
			<span class="bone btn-bone"></span>
		</div>
		<div class="rows">
			{#each { length: 3 }, i (i)}<span class="bone row-bone"></span>{/each}
		</div>
	{:else if variant === 'rows'}
		<span class="bone heading"></span>
		<div class="rows">
			{#each { length: 5 }, i (i)}<span class="bone row-bone"></span>{/each}
		</div>
	{:else}
		<div class="masthead-bone">
			<span class="bone switcher-bone"></span>
			<span class="bone tabs-bone"></span>
		</div>
		<div class="grid">
			{#each { length: 9 }, i (i)}<span class="bone poster"></span>{/each}
		</div>
	{/if}
</main>

<style>
	.heading {
		width: 45%;
		height: 36px;
	}
	.masthead-bone {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.switcher-bone {
		width: 100%;
		height: 52px;
	}
	.tabs-bone {
		width: 100%;
		height: 48px;
	}
	@media (min-width: 960px) {
		.masthead-bone {
			flex-direction: row;
			justify-content: space-between;
		}
		.switcher-bone {
			width: 300px;
		}
		.tabs-bone {
			width: 300px;
		}
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 16px 12px;
	}
	.poster {
		aspect-ratio: 2 / 3;
		border-radius: var(--radius-sm);
	}
	@media (min-width: 960px) {
		.grid {
			grid-template-columns: repeat(5, minmax(0, 1fr));
			gap: 22px 16px;
		}
	}
	.back-bone {
		width: 110px;
		height: 24px;
	}
	.hero {
		display: grid;
		grid-template-columns: 120px minmax(0, 1fr);
		gap: 16px;
		align-items: end;
	}
	.detail-poster {
		aspect-ratio: 2 / 3;
		border-radius: var(--radius-sm);
	}
	.hero-lines {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.title-bone {
		width: 80%;
		height: 34px;
	}
	.meta-bone {
		width: 65%;
		height: 16px;
	}
	.meta-bone.short {
		width: 45%;
	}
	.actions-bone {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
	}
	.btn-bone {
		height: 50px;
	}
	.rows {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.row-bone {
		height: 56px;
	}
</style>
