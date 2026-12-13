<script lang="ts">
	import { imageUrl, type ImageWidth } from '#lib/titles.ts';

	let {
		path,
		name,
		width = 'w185'
	}: { path: string | null; name: string; width?: ImageWidth } = $props();

	const initials = $derived(
		name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((w) => w[0]?.toUpperCase() ?? '')
			.join('')
	);
</script>

<!-- 2:3, like every poster. No image: styled typographic card (monogram at w92). -->
<div class="poster" class:empty={!path}>
	{#if path}
		<img src={imageUrl(path, width)} alt="" loading="lazy" decoding="async" />
	{:else if width === 'w92'}
		<span class="monogram" aria-hidden="true">{initials}</span>
	{:else}
		<span class="title" aria-hidden="true">{name}</span>
	{/if}
</div>

<style>
	.poster {
		aspect-ratio: 2 / 3;
		border-radius: var(--radius-sm);
		overflow: hidden;
		background: var(--poster);
		display: grid;
		place-items: center;
	}
	.poster.empty {
		background: linear-gradient(155deg, #24232c 0%, #17161d 100%);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.06);
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.title {
		padding: 10px 8px;
		font-family: var(--display);
		font-size: 16px;
		font-weight: 800;
		letter-spacing: 0.4px;
		line-height: 1.05;
		text-transform: uppercase;
		text-align: center;
		color: var(--muted);
		overflow: hidden;
		display: -webkit-box;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		-webkit-box-orient: vertical;
	}
	.monogram {
		font-family: var(--display);
		font-size: 20px;
		font-weight: 800;
		letter-spacing: 0.5px;
		color: var(--muted);
		opacity: 0.8;
	}
</style>
