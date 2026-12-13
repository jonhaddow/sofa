<script lang="ts">
	import { enhance } from '$app/forms';
	import Sheet from '#lib/components/Sheet.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { MEDIA_KINDS, MEDIA_LABELS, type MediaKind } from '#lib/titles.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type ListSummary = PageProps['data']['lists'][number];
	let sheet = $state<'closed' | 'edit' | 'new'>('closed');
	let editing = $state<ListSummary | null>(null);
	let editingName = $state('');
	let confirmingDelete = $state(false);
	let newKind = $state<MediaKind>('book');
	let newShared = $state(false);

	function openEdit(list: ListSummary) {
		editing = list;
		editingName = list.name;
		confirmingDelete = false;
		sheet = 'edit';
	}

	function openNew() {
		confirmingDelete = false;
		sheet = 'new';
	}
</script>

<svelte:head>
	<title>Settings · Sofa</title>
</svelte:head>

<main class="page">
	<h1>Settings</h1>

	<ul class="list">
		<li><a href="/services">Your services <span class="go" aria-hidden="true">→</span></a></li>
		<li><a href="/notifications">Notifications <span class="go" aria-hidden="true">→</span></a></li>
	</ul>

	<section class="group">
		<div class="group-head">
			<h2>Your lists</h2>
			<Button type="button" variant="outline" size="sm" onclick={openNew}>+ New list</Button>
		</div>
		<ul class="list lists">
			{#each data.lists as l (l.id)}
				<li>
					<a class="list-link" href="/?listId={l.id}">
						<span class="dot {l.kind}" aria-hidden="true"></span>
						<span class="text">
							<strong>{l.name}</strong>
							<span class="muted">{MEDIA_LABELS[l.kind]} · {l.shared ? 'Shared' : 'Private'}</span>
						</span>
					</a>
					<button
						type="button"
						class="edit-btn"
						aria-label="Edit {l.name}"
						onclick={() => openEdit(l)}
					>
						Edit
					</button>
				</li>
			{/each}
		</ul>
	</section>

	<section class="group">
		<h2>Import</h2>
		<ul class="list">
			<li>
				<a href="/import">Import Goodreads CSV <span class="go" aria-hidden="true">→</span></a>
			</li>
		</ul>
	</section>

	<section class="group people">
		<h2>Who can sign in</h2>
		<ul class="list">
			{#each data.people as u (u.email)}
				<li>
					<span>{u.name}</span>
					<span class="muted">{u.email}</span>
				</li>
			{/each}
		</ul>
	</section>

	<p class="muted credit">
		Film and TV information from <a href="https://www.themoviedb.org">TMDB</a>. This app uses the
		TMDB API but is not endorsed or certified by TMDB. Where to watch from
		<a href="https://www.justwatch.com">JustWatch</a>. Ratings from
		<a href="https://www.omdbapi.com">OMDb</a>. Book information and reader reviews from
		<a href="https://hardcover.app">Hardcover</a>.
	</p>

	<form method="POST" action="/logout">
		<Button variant="destructive" class="w-full">Sign out ({data.user?.name})</Button>
	</form>
</main>

<Sheet
	open={sheet !== 'closed'}
	onOpenChange={(v) => {
		if (!v) {
			sheet = 'closed';
			confirmingDelete = false;
		}
	}}
	title={sheet === 'new' ? 'New list' : 'Edit list'}
	description={sheet === 'edit' && editing
		? `${MEDIA_LABELS[editing.kind]} · ${editing.shared ? 'Shared' : 'Private'}`
		: undefined}
>
	{#if sheet === 'new'}
		<form method="POST" action="?/createList" class="sheet-form">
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
						<button type="button" class:active={newKind === k} onclick={() => (newKind = k)}>
							{MEDIA_LABELS[k]}
						</button>
					{/each}
				</div>
				<input type="hidden" name="kind" value={newKind} />
			</div>
			<div class="field">
				<span class="muted">Visibility</span>
				<div class="pill-group">
					<button type="button" class:active={!newShared} onclick={() => (newShared = false)}>
						Private
					</button>
					<button type="button" class:active={newShared} onclick={() => (newShared = true)}>
						Shared
					</button>
				</div>
				<input type="hidden" name="shared" value={newShared ? '1' : '0'} />
			</div>
			<Button type="submit" class="w-full">Create list</Button>
		</form>
	{:else if editing}
		<form
			method="POST"
			action="?/renameList"
			class="sheet-form"
			use:enhance={({ cancel }) => {
				if (!editingName.trim()) {
					cancel();
					return;
				}
				return async ({ result, update }) => {
					await update({ reset: false });
					if (result.type === 'success') sheet = 'closed';
				};
			}}
		>
			<input type="hidden" name="listId" value={editing.id} />
			<label class="field">
				<span class="muted">List name</span>
				<input
					type="text"
					name="name"
					bind:value={editingName}
					required
					maxlength="60"
					autocomplete="off"
				/>
			</label>
			<Button type="submit" class="w-full" disabled={!editingName.trim()}>Save</Button>
		</form>

		{#if data.lists.length > 1}
			<div class="danger">
				{#if confirmingDelete}
					<p class="confirm-text">
						Delete <strong>{editing.name}</strong> and all of its items? This can’t be undone.
					</p>
					<div class="confirm-row">
						<Button type="button" variant="outline" onclick={() => (confirmingDelete = false)}>
							Cancel
						</Button>
						<form
							method="POST"
							action="?/deleteList"
							use:enhance={() => {
								return async ({ result, update }) => {
									await update({ reset: false });
									if (result.type === 'success') {
										sheet = 'closed';
										confirmingDelete = false;
									}
								};
							}}
						>
							<input type="hidden" name="listId" value={editing.id} />
							<Button type="submit" variant="destructive" class="w-full">Confirm delete</Button>
						</form>
					</div>
				{:else}
					<Button
						type="button"
						variant="destructive"
						class="w-full"
						onclick={() => (confirmingDelete = true)}
					>
						Delete list
					</Button>
				{/if}
			</div>
		{/if}
	{/if}
</Sheet>

<style>
	.list li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		padding: 14px 16px;
	}
	.list a {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex: 1;
		min-width: 0;
		text-decoration: none;
		font-weight: 700;
	}
	.list li:has(> a) {
		padding: 0;
	}
	.list li > a {
		padding: 14px 16px;
		transition: background-color 0.12s;
	}
	.list li > a:hover {
		background: var(--card);
	}
	.group {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.group-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	.lists .list-link {
		justify-content: flex-start;
		gap: 12px;
	}
	.lists .text {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.lists .muted {
		font-size: 13px;
		font-weight: 400;
	}
	.dot {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		flex: none;
		background: var(--accent);
	}
	.dot.movie {
		background: #ff9f68;
	}
	.dot.book {
		background: #7dc8ff;
	}
	.edit-btn {
		flex: none;
		min-height: 44px;
		padding: 0 14px;
		margin-right: 4px;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--muted);
		font-size: 13px;
		font-weight: 700;
		cursor: pointer;
		transition:
			color 0.12s,
			background-color 0.12s;
	}
	.edit-btn:hover {
		color: var(--ink);
		background: var(--line);
	}
	.sheet-form {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.sheet-form .field {
		font-size: 13px;
		font-weight: 700;
	}
	.sheet-form input[type='text'] {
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
	.danger {
		padding-top: 12px;
		border-top: 1px solid var(--line);
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.confirm-text {
		font-size: 14px;
		color: var(--muted);
		line-height: 1.4;
	}
	.confirm-row {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
	}
	.credit {
		font-size: 13px;
		line-height: 1.5;
	}
	.people .muted {
		overflow: hidden;
		text-overflow: ellipsis;
	}
</style>
