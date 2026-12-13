const COLORS = ['#e4f542', '#7dc8ff', '#7ddc9a', '#ff9f68', '#f2efe6'];
const DURATION_MS = 1600;
const COUNT = 48;

type Particle = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	w: number;
	h: number;
	color: string;
	angle: number;
	spin: number;
	tilt: number;
	tiltSpeed: number;
};

function resolveOrigin(origin?: HTMLElement | { x: number; y: number } | null): {
	x: number;
	y: number;
} {
	if (origin instanceof HTMLElement) {
		const r = origin.getBoundingClientRect();
		if (r.width || r.height) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	} else if (origin) {
		return origin;
	}
	return { x: window.innerWidth / 2, y: window.innerHeight * 0.4 };
}

/** Fires a short, self-cleaning confetti burst (skipped under reduced motion). */
export function burstConfetti(origin?: HTMLElement | { x: number; y: number } | null): void {
	if (typeof window === 'undefined') return;
	if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

	const canvas = document.createElement('canvas');
	canvas.dataset.confetti = 'true';
	canvas.setAttribute('aria-hidden', 'true');
	canvas.style.cssText =
		'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:100;';
	document.body.appendChild(canvas);

	const ctx = canvas.getContext('2d');
	if (!ctx) {
		canvas.remove();
		return;
	}

	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	const width = window.innerWidth;
	const height = window.innerHeight;
	canvas.width = Math.round(width * dpr);
	canvas.height = Math.round(height * dpr);
	ctx.scale(dpr, dpr);

	const { x: ox, y: oy } = resolveOrigin(origin);
	const particles: Particle[] = Array.from({ length: COUNT }, (_, i) => {
		const spread = -Math.PI / 2 + (Math.random() - 0.5) * (Math.PI * 0.85);
		const speed = 5 + Math.random() * 8;
		return {
			x: ox,
			y: oy,
			vx: Math.cos(spread) * speed,
			vy: Math.sin(spread) * speed - 1.5,
			w: 6 + Math.random() * 5,
			h: 4 + Math.random() * 4,
			color: COLORS[i % COLORS.length],
			angle: Math.random() * Math.PI * 2,
			spin: (Math.random() - 0.5) * 0.25,
			tilt: Math.random() * Math.PI * 2,
			tiltSpeed: 0.1 + Math.random() * 0.15
		};
	});

	const start = performance.now();
	let prev = start;

	function frame(now: number) {
		const elapsed = now - start;
		const dt = Math.min((now - prev) / 16.667, 2.5);
		prev = now;

		if (elapsed >= DURATION_MS) {
			canvas.remove();
			return;
		}

		ctx!.clearRect(0, 0, width, height);
		const alpha = elapsed > DURATION_MS - 450 ? Math.max(0, (DURATION_MS - elapsed) / 450) : 1;
		ctx!.globalAlpha = alpha;

		const drag = Math.pow(0.985, dt);
		for (const p of particles) {
			p.vx *= drag;
			p.vy = p.vy * drag + 0.28 * dt;
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			p.angle += p.spin * dt;
			p.tilt += p.tiltSpeed * dt;

			ctx!.save();
			ctx!.translate(p.x, p.y);
			ctx!.rotate(p.angle);
			ctx!.scale(1, Math.cos(p.tilt));
			ctx!.fillStyle = p.color;
			ctx!.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
			ctx!.restore();
		}

		requestAnimationFrame(frame);
	}

	requestAnimationFrame(frame);
}
