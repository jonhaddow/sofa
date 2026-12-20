<script lang="ts">
	import type { LayoutProps } from './$types';
	import {
		afterNavigate,
		beforeNavigate,
		invalidateAll,
		onNavigate,
		snapshot
	} from '$app/navigation';
	import { navigating, page, updated } from '$app/state';
	import Skeleton from '#lib/components/Skeleton.svelte';
	// Served with the app (not Google Fonts): no extra connections before text shows.
	import '@fontsource-variable/instrument-sans';
	import sans from '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2?url';
	import display from '@fontsource-variable/big-shoulders-display/files/big-shoulders-display-latin-wght-normal.woff2?url';
	import './app.css';

	let { data, children }: LayoutProps = $props();

	// The pages scroll in here, not the window, so SvelteKit's own scroll handling
	// doesn't reach them: back and forward return to where the page was left, and
	// going somewhere new (or tapping a tab again) starts at the top. It also takes
	// the focus SvelteKit gives the body, so the keys (Space, arrows) scroll it.
	let scroller = $state<HTMLElement>();
	let leftAt: number | undefined;
	beforeNavigate(() => (leftAt ??= scroller?.scrollTop));
	snapshot({
		id: 'scroll',
		// Where it was when the navigation began: a skeleton may have replaced the page since.
		capture: () => leftAt ?? scroller?.scrollTop ?? 0,
		restore: (top: number) => scroller?.scrollTo(0, top)
	});
	afterNavigate(({ type, from, to }) => {
		leftAt = undefined;
		if (type === 'link' || (type === 'goto' && from?.url.pathname !== to?.url.pathname)) {
			scroller?.scrollTo(0, 0);
		}
		if (document.activeElement === document.body) scroller?.focus({ preventScroll: true });
	});

	// A tapped link or Back to another page: if its data takes over 100ms, its skeleton
	// shows meanwhile, shaped for the destination page.
	let loadingPath = $state<string | null>(null);
	$effect(() => {
		const { to, type } = navigating;
		if (!to || (type !== 'link' && type !== 'popstate')) return;
		if (to.url.pathname === page.url.pathname) return;
		const dest = to.url.pathname;
		const timer = setTimeout(() => (loadingPath = dest), 100);
		return () => {
			clearTimeout(timer);
			loadingPath = null;
		};
	});

	// The tab being opened lights up on the tap, not when its page has loaded.
	const path = $derived((navigating.to?.url ?? page.url).pathname);
	const tabs = $derived([
		{ href: '/', label: 'Lists', icon: 'watchlist', active: path === '/' },
		{ href: '/search', label: 'Search', icon: 'search', active: path === '/search' },
		{
			href: '/settings',
			label: 'Settings',
			icon: 'settings',
			active: ['/settings', '/services', '/notifications'].includes(path)
		}
	]);

	// A new version was deployed: load it fully on the next tap.
	beforeNavigate(({ willUnload, to }) => {
		if (updated.current && !willUnload && to?.url) location.href = to.url.href;
	});

	// Coming back to the app from the background: check for a new deploy and reload
	// the page's data in parallel so fresh numbers don't wait on the version check.
	function onVisible() {
		if (document.visibilityState !== 'visible') return;
		if (data.user) void invalidateAll().catch(() => {});
		void updated
			.check()
			.then((changed) => {
				if (changed) location.reload();
			})
			.catch(() => {});
	}

	// Pages crossfade into each other (app.css), where the browser can. The tabs stay put.
	onNavigate((navigation) => {
		if (!document.startViewTransition || navigation.to?.url.pathname === page.url.pathname) return;
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
		});
	});
</script>

<svelte:head>
	<link rel="preload" href={sans} as="font" type="font/woff2" crossorigin="anonymous" />
	<link rel="preload" href={display} as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

<svelte:document onvisibilitychange={onVisible} />

{#if data.user}
	<!-- Each tab's code loads straight away, so the first tap only waits for data. -->
	<nav class="tabs" aria-label="Main" data-sveltekit-preload-code="eager">
		{#each tabs as tab (tab.href)}
			<a href={tab.href} class:active={tab.active} aria-current={tab.active ? 'page' : undefined}>
				<span class="icon">
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.8"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						{#if tab.icon === 'watchlist'}
							<path d="M7 3.5h10a1 1 0 0 1 1 1v16l-6-4-6 4v-16a1 1 0 0 1 1-1Z" />
						{:else if tab.icon === 'search'}
							<circle cx="11" cy="11" r="6.5" />
							<path d="m16 16 4.5 4.5" />
						{:else}
							<circle cx="12" cy="12" r="3" />
							<path
								d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4.9a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.5a7 7 0 0 0-2 1.2l-2.4-.9-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-.9a7 7 0 0 0 2 1.2L10 21h4l.5-2.5a7 7 0 0 0 2-1.2l2.4.9 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z"
							/>
						{/if}
					</svg>
				</span>
				<span class="label">{tab.label}</span>
			</a>
		{/each}
	</nav>
{/if}

<div class="scroll" tabindex="-1" bind:this={scroller}>
	{#if loadingPath}
		<Skeleton path={loadingPath} />
	{:else}
		{@render children()}
	{/if}
</div>

<style>
	.scroll {
		position: relative;
		flex: 1;
		min-height: 0;
		overflow-x: hidden;
		overflow-y: auto;
		outline: none;
	}

	/* Flush along the bottom, frosted; the page scrolls under it. The tab you're
	   on is lit in the accent, with a bar along its top edge. */
	nav {
		view-transition-name: tabs;
		position: absolute;
		inset: auto 0 0;
		z-index: 10;
		height: calc(var(--tabs) + env(safe-area-inset-bottom));
		padding-bottom: env(safe-area-inset-bottom);
		background: color-mix(in srgb, var(--bg) 85%, transparent);
		backdrop-filter: blur(20px) saturate(1.4);
		-webkit-backdrop-filter: blur(20px) saturate(1.4);
		border-top: 1px solid var(--line);
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	nav a {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 3px;
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.6px;
		text-transform: uppercase;
		color: var(--muted);
		text-decoration: none;
		transition: color 0.2s;
	}
	nav a::before {
		content: '';
		position: absolute;
		top: -1px;
		width: 32px;
		height: 3px;
		background: var(--accent);
		scale: 0 1;
		transition: scale 0.2s ease-out;
	}
	nav a.active::before {
		scale: 1;
	}
	.icon {
		position: relative;
		display: flex;
	}
	.icon svg {
		width: 24px;
		height: 24px;
		transition: scale 0.1s ease-out;
	}
	/* Pressed: the icon shrinks a little. */
	nav a:active .icon svg {
		scale: 0.85;
	}
	nav a.active {
		color: var(--accent);
	}

	/* Laptops: a top masthead aligned with .page (960px - 64px padding = 896px -> 448px half). */
	@media (min-width: 960px) {
		nav {
			position: static;
			z-index: auto;
			flex: none;
			height: 60px;
			padding: 0 max(32px, calc(50% - 448px));
			display: flex;
			align-items: center;
			gap: 28px;
			border-top: 0;
			border-bottom: 1px solid var(--line);
			background: var(--bg);
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
		}
		nav::before {
			content: 'Sofa';
			margin-right: auto;
			font-family: var(--display);
			font-size: 30px;
			font-weight: 800;
			letter-spacing: 0.5px;
			text-transform: uppercase;
			line-height: 1;
			color: var(--accent);
		}
		nav a {
			flex-direction: row;
			gap: 6px;
			height: 100%;
			font-size: 12px;
			letter-spacing: 0.8px;
		}
		nav a:hover {
			color: var(--ink);
		}
		nav a.active:hover {
			color: var(--accent);
		}
		nav a::before {
			top: auto;
			bottom: -1px;
			width: 100%;
		}
		.icon {
			display: none;
		}
	}
</style>
