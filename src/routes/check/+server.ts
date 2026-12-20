import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { today } from '#lib/dates.ts';
import { checkTitles, combine } from '#lib/server/alerts.ts';
import { apis } from '#lib/server/apis.ts';
import { notify, type PushPayload } from '#lib/server/push.ts';
import { pushConfig } from '#lib/server/push-config.ts';
import type { RequestHandler } from './$types';

/** Compares secrets without leaking where they differ (or their length) through timing. */
async function safeEqual(a: string, b: string) {
	const enc = new TextEncoder();
	const [ha, hb] = await Promise.all([
		crypto.subtle.digest('SHA-256', enc.encode(a)),
		crypto.subtle.digest('SHA-256', enc.encode(b))
	]);
	const x = new Uint8Array(ha);
	const y = new Uint8Array(hb);
	let diff = 0;
	for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
	return diff === 0;
}

/** Called by the hourly cron (worker/entry.js) with the cron secret. */
export const POST: RequestHandler = async ({ request, locals }) => {
	const secret = request.headers.get('x-cron-secret') ?? '';
	if (!env.CRON_SECRET || !(await safeEqual(secret, env.CRON_SECRET))) error(404);
	const notices = await checkTitles(locals.db, (await apis()).tmdb, today());
	const cfg = pushConfig();
	let sent = 0;
	if (cfg && notices.length) {
		// Group by recipient: null = whole household, number = private list owner.
		const groups = new Map<number | null, PushPayload[]>();
		for (const n of notices) {
			const arr = groups.get(n.ownerId) ?? [];
			arr.push(n.payload);
			groups.set(n.ownerId, arr);
		}
		for (const [ownerId, payloads] of groups) {
			const combined = combine(payloads);
			if (!combined) continue;
			const res = await notify(locals.db, cfg, combined, ownerId ?? undefined);
			sent += res.sent;
		}
	}
	return json({ notices: notices.map((n) => n.payload.title), sent });
};
