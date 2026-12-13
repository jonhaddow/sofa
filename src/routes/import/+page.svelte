<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.ts';
	import { parseGoodreadsCsv } from '#lib/goodreads.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let targetListId = $state<number | null>(null);
	$effect(() => {
		if (targetListId === null) targetListId = data.selectedListId;
	});
	let status = $state<'idle' | 'running' | 'done' | 'error'>('idle');
	let waiting = $state(false);
	let progress = $state({ done: 0, total: 0, imported: 0, unmatched: [] as string[] });
	let errorMsg = $state<string | null>(null);
	let resultListId = $state<number | null>(null);

	const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

	const pct = $derived(
		progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0
	);

	async function onFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		errorMsg = null;

		const parsed = parseGoodreadsCsv(await file.text());
		if (!parsed.length) {
			status = 'error';
			errorMsg = 'That file does not look like a Goodreads export CSV.';
			return;
		}

		status = 'running';
		waiting = false;
		progress = { done: 0, total: parsed.length, imported: 0, unmatched: [] };
		let listId = targetListId;
		let offset = 0;
		let stalledRetries = 0;

		try {
			while (offset < parsed.length) {
				const chunk = parsed.slice(offset, offset + 15);
				const res = await fetch('/import/batch', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ listId, rows: chunk })
				});
				if (!res.ok) {
					status = 'error';
					errorMsg = `Import failed (${res.status}).`;
					return;
				}
				const out = (await res.json()) as {
					listId: number;
					imported: number;
					unmatched: string[];
					retryFrom?: number;
					retryAfterMs?: number;
				};
				listId = out.listId;
				if (targetListId === null) targetListId = out.listId;
				resultListId = out.listId;
				const advanced = out.retryFrom != null ? out.retryFrom : chunk.length;
				offset += advanced;
				progress = {
					done: Math.min(offset, parsed.length),
					total: parsed.length,
					imported: progress.imported + out.imported,
					unmatched: [...progress.unmatched, ...out.unmatched]
				};
				if (out.retryFrom != null) {
					stalledRetries = advanced === 0 ? stalledRetries + 1 : 0;
					if (stalledRetries >= 6) {
						status = 'error';
						errorMsg =
							'Hardcover rate limit reached. Wait a minute and upload your CSV again to finish.';
						return;
					}
					waiting = true;
					await sleep(out.retryAfterMs ?? 5000);
					waiting = false;
				} else {
					stalledRetries = 0;
				}
			}
			status = 'done';
		} catch {
			status = 'error';
			errorMsg = 'Connection lost while importing. Please try again.';
		} finally {
			waiting = false;
		}
	}
</script>

<svelte:head>
	<title>Import Goodreads · Sofa</title>
</svelte:head>

<main class="page">
	<a class="back" href={targetListId ? `/?listId=${targetListId}` : '/settings'}>Back</a>
	<h1>Import Goodreads</h1>
	<p class="muted">
		Export your library from Goodreads (My Books → Import and export → Export Library) and choose
		the CSV file here. Books are matched via Hardcover into Want to read, Reading and Read.
	</p>

	<section class="card box">
		{#if data.lists.length}
			<label class="field">
				<span class="muted">Target list</span>
				<select bind:value={targetListId}>
					{#each data.lists as l (l.id)}
						<option value={l.id}>{l.name} ({l.shared ? 'Shared' : 'Private'})</option>
					{/each}
				</select>
			</label>
		{:else}
			<p class="muted">A new private <strong>My Books</strong> list will be created for you.</p>
		{/if}

		<label class="upload" class:disabled={status === 'running'}>
			<span>{status === 'running' ? 'Importing…' : 'Choose goodreads_library_export.csv'}</span>
			<input type="file" accept=".csv,text/csv" onchange={onFile} disabled={status === 'running'} />
		</label>
	</section>

	{#if status === 'running'}
		<section class="card box" aria-live="polite">
			<div class="progress-head">
				<span>
					{waiting
						? `Pausing for Hardcover rate limit (${progress.done}/${progress.total})…`
						: `Importing ${progress.done} of ${progress.total} books…`}
				</span>
				<strong>{pct}%</strong>
			</div>
			<div
				class="progress-track"
				role="progressbar"
				aria-valuenow={pct}
				aria-valuemin={0}
				aria-valuemax={100}
			>
				<div class="progress-fill" style:width="{pct}%"></div>
			</div>
		</section>
	{:else if status === 'error' && errorMsg}
		<p class="error">{errorMsg}</p>
	{:else if status === 'done'}
		<section class="card box">
			<p>
				Imported <strong>{progress.imported}</strong> of {progress.total} books.
			</p>
			{#if progress.unmatched.length}
				<p class="muted">
					Could not match ({progress.unmatched.length}): {progress.unmatched
						.slice(0, 10)
						.join(', ')}
					{progress.unmatched.length > 10 ? '…' : ''}
				</p>
			{/if}
			{#if resultListId}
				<Button href="/?listId={resultListId}">Open list</Button>
			{/if}
		</section>
	{/if}
</main>

<style>
	.box {
		padding: 18px 16px;
		display: flex;
		flex-direction: column;
		gap: 14px;
		align-items: flex-start;
	}
	.field {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 13px;
		font-weight: 700;
	}
	select {
		width: 100%;
		min-height: 44px;
		padding: 8px 12px;
		border-radius: var(--radius);
		border: 1.5px solid var(--field);
		background: var(--bg);
		color: var(--ink);
		font-size: 15px;
	}
	.upload {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		min-height: 48px;
		border-radius: var(--radius);
		background: var(--accent);
		color: var(--on-accent);
		font-weight: 700;
		cursor: pointer;
		transition: opacity 0.15s;
	}
	.upload.disabled {
		opacity: 0.5;
		cursor: default;
	}
	.upload input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}
	.progress-head {
		width: 100%;
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		font-size: 14px;
	}
	.progress-head strong {
		color: var(--accent);
	}
	.progress-track {
		width: 100%;
		height: 6px;
		border-radius: 999px;
		background: var(--line);
		overflow: hidden;
	}
	.progress-fill {
		height: 100%;
		border-radius: 999px;
		background: var(--accent);
		transition: width 0.2s ease-out;
	}
</style>
