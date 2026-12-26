/*
 * A working mock of "swipe up on the card opens the Explore page".
 *
 * One number holds where the buyer is: `s`.
 *   0         the card, the film playing
 *   0 … R     the page on its way up, under the finger
 *   R … max   the page, scrolled
 *   max …     pulled past the end: the next place's card
 *
 * Way "a": the card itself becomes the page's top and the film plays on.
 * Way "b": today's Explore page rises over the card, photos first.
 */
const BASE = "/demos/swipe-up-explore-v1/";
const EDGE = 11; // the card's gutter, `GUTTER` in the app
const ASPECT = 0.685; // the film's shape
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const lerp = (a, b, t) => a + (b - a) * t;
const el = (html) => {
	const t = document.createElement("template");
	t.innerHTML = html.trim();
	return t.content.firstElementChild;
};
const svg = (d, w = 1.9) =>
	`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
	mute: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
	sound: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11"/>'),
	heart: svg('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.2a4.3 4.3 0 017.5 2.6C19.500 15.400 12 20 12 20z"/>'),
	share: svg('<path d="M20.500 3.500L10 14M20.500 3.500L14 20.500l-4-6.500-6.500-4z"/>'),
	back: svg('<path d="M14.500 5.500L8 12l6.500 6.500"/>', 2.2),
	home: svg('<path d="M3.5 11L12 4l8.500 7"/><path d="M5.500 9.800V20h13V9.800"/><path d="M10 20v-5.500h4V20"/>'),
	info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11.200v5.300"/><circle cx="12" cy="7.900" r="1.250" fill="currentColor" stroke="none"/>'),
	up: svg('<path d="M6 14.500l6-6 6 6"/>', 2.2),
	pin: '<svg viewBox="0 0 11 13"><path fill="#fff" fill-rule="evenodd" d="M5.500 0A4.800 4.800 0 00.7 4.800C.7 8.200 5.500 13 5.500 13s4.800-4.800 4.800-8.200A4.800 4.800 0 005.500 0zm0 6.500a1.700 1.700 0 110-3.400 1.700 1.700 0 010 3.400z"/></svg>',
	play: svg('<circle cx="12" cy="12" r="9"/><path d="M10 8.500v7l5.500-3.500z" fill="currentColor"/>'),
	search: svg('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>'),
	chat: svg('<path d="M4 5h16v11H11l-4 3.500V16H4z"/>'),
	you: svg('<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.500"/><circle cx="8" cy="16" r="2.500"/>'),
};

const blockHtml = (p) => `<div class="blk">
	<div class="nm"><span class="kind">Community</span><b>${p.name}</b></div>
	<div class="wh">${p.where}</div>
	<div class="fg">${p.cells.map(([v, l]) => `<div><b>${v}</b>${l}</div>`).join("<i></i>")}</div>
</div>`;

const actsHtml = `<div class="acts">
	<div class="act"><i style="color:#181B18">${ICON.home}</i>Homes</div>
	<div class="act" data-act="open"><i style="color:#181B18">${ICON.info}</i>Explore</div>
</div>`;

const topHtml = (label, sound) => `<div class="top">
	<div class="disc back" data-act="close">${ICON.back}</div>
	<div class="lab"><div class="pill">${ICON.pin}<span>${label}</span></div></div>
	${sound ? `<div class="disc snd" data-act="sound">${ICON.mute}</div>` : ""}
	<div class="disc" data-act="like">${ICON.heart}</div>
	<div class="disc">${ICON.share}</div>
</div>`;

const galHtml = (p) => `<div class="gal"><div class="strip">${p.photos
	.map((_, i) => `<img src="${BASE}${p.id}-${i + 1}.jpg" alt="">`)
	.join("")}</div></div>`;

const switchHtml = (on) => `<div class="sw">
	<span data-act="photos" class="${on === "photos" ? "on" : ""}">Photos</span>
	<span data-act="video" class="${on === "video" ? "on" : ""}">Video</span>
</div>`;

/** The place's price against Metro Atlanta's: the one chart on the page. */
function spark(series) {
	const top = Math.max(...series.flat());
	const at = (k) =>
		series
			.map((r, i) => `${(i / (series.length - 1)) * 160},${26 - (r[k] / top) * 24}`)
			.join(" ");
	return `<svg viewBox="0 0 160 26" preserveAspectRatio="none" fill="none">
		<polyline points="${at(1)}" stroke="#BDBDBD" stroke-width="1.500" vector-effect="non-scaling-stroke"/>
		<polyline points="${at(0)}" stroke="#0E4534" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}

const TOOLS = {
	windward: [
		["Community", ["windwardhomesga.com", "Website"], ["nextdoor.com", "Nextdoor"], ["reddit.com", "Reddit"]],
		["Homes", ["zillow.com", "Homes on Zillow"], ["redfin.com", "Redfin"]],
		["Schools", ["greatschools.org", "GreatSchools"], ["niche.com", "Niche"]],
		["Safety", ["fema.gov", "FEMA flood map"]],
	],
};
const toolsOf = (p) => {
	const rows = TOOLS.windward.map((r) => [...r]);
	if (p.id === "seven-oaks") rows[0][1] = ["7-oaks.com", "Website"];
	if (p.id === "vickery") rows[0].splice(1, 1);
	return rows;
};

function bodyHtml(p, others, next) {
	return `<div class="body">
	<div class="band"><h2>${p.name}</h2><p>${p.where}<em>Homes for sale ›</em></p></div>
	<div class="pad">
		<div class="facts"><header>Facts<em>All ${p.nfacts} ›</em></header><div class="halves">
			<div><h4>GOOD TO KNOW</h4>${p.good.map((t) => `<p>${t}</p>`).join("")}</div>
			<div><h4>TRADE-OFF</h4>${p.watch.map((t) => `<p>${t}</p>`).join("")}</div>
		</div></div>
		<div class="grid">${p.tiles
			.map(
				([h, f, l]) =>
					`<div class="tile"><h3>${h}</h3><b>${f}</b><small>${l}</small>${h === "Potential" ? spark(p.series) : ""}</div>`,
			)
			.join("")}</div>
		<div class="also"><h3>You may also like</h3><div>${others
			.map(
				(o) =>
					`<a><img src="${BASE}${o.id}-cover.jpg" alt="">${o.name}<small>${o.where.split(",")[0]}</small></a>`,
			)
			.join("")}</div></div>
		<div class="tools"><h3>Tools</h3>${toolsOf(p)
			.map(
				([g, ...l]) =>
					`<p><u>${g}</u>${l.map(([h, w]) => `<span><img src="${BASE}i/${h}.png" alt="">${w}</span>`).join("")}</p>`,
			)
			.join("")}</div>
	</div>
	<div class="upnext">${ICON.up}<span>Next: ${next.name}</span></div>
</div>`;
}

class Demo {
	/**
	 * @param root  an element with a size of its own
	 * @param opts  way "a" | "b"; auto: plays by itself, no touch; onStep(name)
	 */
	constructor(root, opts) {
		this.opts = opts;
		this.way = opts.way;
		this.deck = [...PLACES, ...PLACES];
		this.at = 0;
		this.s = 0;
		this.hx = 0;
		this.sound = false;
		this.dead = false;
		root.innerHTML = "";
		this.app = el(`<div class="app ${this.way}"><div class="feed"></div><div class="dim"></div>
			<div class="tabs"><div class="on">${ICON.play}Feed</div><div>${ICON.search}Search</div><div>${ICON.heart}Saved</div><div>${ICON.chat}Messages</div><div>${ICON.you}You</div></div>
			<div class="finger"></div></div>`);
		root.append(this.app);
		this.root = root;
		const q = (c) => this.app.querySelector(c);
		this.feed = q(".feed");
		this.dim = q(".dim");
		this.tabs = q(".tabs");
		this.finger = q(".finger");
		this.block = el("<div></div>");
		this.feed.append(this.block);
		this.cards = this.deck.map((p) => this.makeCard(p));
		this.feed.append(...this.cards.map((c) => c.el));
		if (!opts.auto) this.listen();
		this.measure();
		this.settleDeck();
		this.ro = new ResizeObserver(() => {
			if (this.root.clientWidth !== this.W || this.root.clientHeight !== this.H) {
				this.measure();
				this.settleDeck();
			}
		});
		this.ro.observe(root);
		const tick = () => {
			if (this.dead) return;
			this.film();
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}

	destroy() {
		this.dead = true;
		this.stop();
		this.ro.disconnect();
		for (const v of this.app.querySelectorAll("video")) {
			v.pause();
			v.removeAttribute("src");
			v.load();
		}
		this.root.innerHTML = "";
	}

	makeCard(p) {
		const node = el(`<div class="card">
			<video playsinline webkit-playsinline muted loop preload="none" poster="${BASE}${p.id}-poster.jpg" src="${BASE}${p.id}.mp4"></video>
			${this.way === "a" ? galHtml(p) : ""}
			<div class="shade"></div>
			${topHtml(p.segs[0][0], true)}
			${actsHtml}
			<div class="sub"></div>
			${this.way === "a" ? switchHtml("video") : ""}
			<div class="line"><b></b></div></div>`);
		const q = (c) => node.querySelector(c);
		const card = {
			p, el: node, box: node, video: q("video"), gal: q(".gal"), back: q(".back"), acts: q(".acts"), sub: q(".sub"),
			sw: q(".sw"), line: q(".line b"), lineBox: q(".line"), name: q(".pill span"), photo: 0, mode: "video",
		};
		if (card.gal) card.gal.style.display = "none";
		return card;
	}

	measure() {
		const W = (this.W = this.root.clientWidth);
		const H = (this.H = this.root.clientHeight);
		this.tabH = H < 720 ? 50 : 72;
		this.tabs.style.height = `${this.tabH}px`;
		this.cardTop = 122;
		this.cardW = W - EDGE * 2;
		this.cardH = Math.min(this.cardW / ASPECT, H - this.tabH - 12 - this.cardTop);
		this.cardBottom = this.cardTop + this.cardH;
		this.pitch = this.cardW + 5;
		// The app's own rule for the page's top: 46% of the screen, 340 to 460.
		this.heroH = Math.min(clamp(H * 0.46, 340, 460), H * 0.52);
		this.R = this.way === "a" ? this.cardBottom + 12 - this.heroH : H;
		for (const c of this.cards)
			for (const i of c.el.querySelectorAll(".gal img")) i.style.width = `${W}px`;
	}

	get cur() {
		return this.cards[this.at];
	}

	/** After the deck has moved: the block's words, the page for this place, the films. */
	settleDeck() {
		const n = this.deck.length;
		const p = this.deck[this.at];
		const next = this.deck[(this.at + 1) % n];
		this.block.innerHTML = "";
		const block = el(blockHtml(p));
		this.block.replaceWith(block);
		this.block = block;
		this.sheet?.remove();
		const others = PLACES.filter((o) => o !== p);
		this.sheet = el('<div class="sheet"></div>');
		if (this.way === "b") {
			this.sheet.append(
				el(`<div class="hero" style="height:${this.heroH}px">${galHtml(p)}<div class="shade"></div>${topHtml(p.photos[0], false)}${switchHtml("photos")}<div class="line" style="left:12px;right:12px"><b></b></div></div>`),
			);
			for (const i of this.sheet.querySelectorAll(".gal img")) i.style.width = `${this.W}px`;
		}
		const body = el(bodyHtml(p, others, next));
		this.sheet.append(body);
		// The end of the page is the next screen's top: its block, its card.
		const clone = el(`<div class="clone" style="height:${this.H}px">${blockHtml(next)}
			<div class="card" style="left:${EDGE}px;top:${this.cardTop}px;width:${this.cardW}px;height:${this.cardH}px">
			<img class="post" src="${BASE}${next.id}-poster.jpg" alt=""><div class="shade"></div>${topHtml(next.segs[0][0], true)}${actsHtml}<div class="line"></div></div></div>`);
		clone.querySelector(".back").style.display = "none";
		this.sheet.append(clone);
		this.app.append(this.sheet);
		this.upnext = body.querySelector(".upnext");
		this.bodyH = body.offsetHeight;
		this.sheet.style.height = `${(this.way === "b" ? this.heroH : 0) + this.bodyH + this.H}px`;
		this.max = this.R + Math.max(0, this.heroH + this.bodyH + this.cardTop + 86 - this.H);
		this.end = this.R + this.heroH + this.bodyH; // where the next screen is in place
		this.heroVideo = null;
		this.heroGal = { photo: 0, box: this.sheet, page: true };
		this.cards.forEach((c, i) => {
			if (i !== this.at) {
				c.video.pause();
				if (c.video.currentTime > 0) c.video.currentTime = 0;
			}
			if (c.gal) this.setMode(c, "video");
		});
		this.cards[(this.at + 1) % n].video.preload = "metadata";
		this.s = 0;
		this.hx = 0;
		if (this.way === "b") this.photos(this.heroGal, 0);
		this.draw();
		this.play();
	}

	play() {
		if (this.opts.asleep?.()) return;
		const v = this.cur.video;
		v.muted = !this.sound;
		v.play().catch(() => {});
	}

	/** Which of the film and the photos is on the page's top (way "a"). */
	setMode(c, mode) {
		c.mode = mode;
		c.gal.style.display = mode === "photos" ? "" : "none";
		for (const w of c.sw.children) w.classList.toggle("on", w.dataset.act === mode);
	}

	// ── drawing ─────────────────────────────────────────────────────────

	draw() {
		const { W, H, R, way } = this;
		const p = clamp(this.s / R, 0, 1);
		const y = Math.max(0, this.s - R);
		const down = Math.min(0, this.s);
		const n = this.deck.length;
		// How far a pull past the end has gone towards the next screen.
		const out = this.s > this.max ? clamp((this.s - this.max) / (this.end - this.max), 0, 1) : 0;
		const a = way === "a";

		this.cards.forEach((c, i) => {
			let rel = (((i - this.at) % n) + n) % n;
			if (rel > n / 2) rel -= n;
			const near = Math.abs(rel) <= 2;
			c.el.style.visibility = near ? "" : "hidden";
			if (!near) return;
			const top = rel === 0 && a ? p : 0;
			const st = c.el.style;
			st.left = `${lerp(EDGE, 0, top)}px`;
			st.top = `${lerp(this.cardTop, 0, top)}px`;
			st.width = `${lerp(this.cardW, W, top)}px`;
			st.height = `${lerp(this.cardH, this.heroH, top)}px`;
			st.borderRadius = `${lerp(22, 0, top)}px`;
			st.zIndex = rel === 0 ? 3 : 2;
			const x = rel * this.pitch + this.hx + (a ? Math.sign(rel) * p * 26 : 0);
			st.transform = `translate3d(${x}px,${rel === 0 ? (a ? -y : 0) - down : 0}px,0)`;
			// What only the card has goes; what only the page has comes.
			c.acts.style.opacity = clamp(1 - top * 2.4, 0, 1);
			c.acts.style.pointerEvents = top > 0.4 ? "none" : "";
			c.back.style.width = `${36 * top}px`;
			c.back.style.marginRight = `${-8 * (1 - top)}px`;
			c.back.style.opacity = top;
			c.sub.style.left = `${lerp(24, 12, top)}px`;
			c.lineBox.style.left = c.lineBox.style.right = `${lerp(24, 12, top)}px`;
			if (c.sw) {
				c.sw.style.opacity = clamp(top * 2 - 1, 0, 1);
				c.sw.style.pointerEvents = top > 0.6 ? "" : "none";
			}
		});

		this.block.style.opacity = a ? clamp(1 - p * 2.2, 0, 1) : 1;
		this.block.style.transform = `translate3d(0,${a ? -p * 70 : 0}px,0)`;
		this.tabs.style.transform = `translate3d(0,${(p - out) * (this.tabH + 6)}px,0)`;
		if (a) {
			this.sheet.style.transform = `translate3d(0,${lerp(this.cardBottom + 12, this.heroH, p) - y}px,0)`;
		} else {
			this.sheet.style.transform = `translate3d(0,${lerp(H + 30, 0, p) - y}px,0)`;
			this.sheet.style.borderRadius = `${22 * (1 - p)}px ${22 * (1 - p)}px 0 0`;
			this.feed.style.transform = `scale(${1 - 0.06 * p})`;
			this.dim.style.opacity = 0.38 * p;
		}
		this.upnext.classList.toggle("go", this.s > this.max + 40);
	}

	/** The film's clock: the line, the words, the place's name; and who may play. */
	film() {
		const c = this.cur;
		const v = c.video;
		const p = clamp(this.s / this.R, 0, 1);
		const scrolled = Math.max(0, this.s - this.R);
		if (this.heroVideo && p < 0.5) this.heroMode("photos");
		const seen = this.way === "a" ? c.mode === "video" && scrolled < this.heroH * 0.8 : p < 0.5;
		if (!this.opts.asleep?.()) {
			if (seen && v.paused && v.readyState > 1) this.play();
			if (!seen && !v.paused) v.pause();
		} else if (!v.paused) v.pause();
		if (c.mode === "photos") {
			const k = c.p.photos.length;
			c.line.style.width = `${((c.photo + 1) / k) * 100}%`;
			c.name.textContent = c.p.photos[c.photo];
			c.sub.textContent = "";
			return;
		}
		const t = v.currentTime;
		c.line.style.width = `${(t / (v.duration || 26)) * 100}%`;
		const seg = c.p.segs.find((g) => t < g[1]) ?? c.p.segs[0];
		if (c.name.textContent !== seg[0]) c.name.textContent = seg[0];
		const sub = c.p.subs.find((w) => t >= w[0] && t < w[1])?.[2] ?? "";
		if (c.sub.textContent !== sub) c.sub.textContent = sub;
	}

	// ── moving ──────────────────────────────────────────────────────────

	stop() {
		cancelAnimationFrame(this.raf);
		this.moving = false;
	}

	/** A spring to `to`, taking the finger's speed (px/ms) with it. */
	spring(key, to, v = 0, done) {
		this.stop();
		this.moving = true;
		let last = performance.now();
		let vel = v * 1000;
		const from = Math.sign(to - this[key]) || 1;
		const step = (now) => {
			let dt = Math.min(0.032, (now - last) / 1000);
			last = now;
			for (; dt > 0; dt -= 0.004) {
				const h = Math.min(dt, 0.004);
				vel += (240 * (to - this[key]) - 29 * vel) * h;
				this[key] += vel * h;
			}
			const over = (this[key] - to) * from > 0;
			if (over || (Math.abs(to - this[key]) < 0.4 && Math.abs(vel) < 12)) {
				this[key] = to;
				this.draw();
				this.moving = false;
				done?.();
				return;
			}
			this.draw();
			this.raf = requestAnimationFrame(step);
		};
		this.raf = requestAnimationFrame(step);
	}

	/** The page runs on after the finger, as an iPhone's list does. */
	coast(v) {
		this.stop();
		this.moving = true;
		let last = performance.now();
		const step = (now) => {
			const dt = Math.min(32, now - last);
			last = now;
			this.s += v * dt;
			v *= 0.998 ** dt;
			if (this.s <= this.R || this.s >= this.max) {
				this.s = clamp(this.s, this.R, this.max);
				v = 0;
			}
			this.draw();
			if (Math.abs(v) < 0.02) {
				this.moving = false;
				return;
			}
			this.raf = requestAnimationFrame(step);
		};
		this.raf = requestAnimationFrame(step);
	}

	open(v = 0) {
		this.spring("s", this.R, v, () => this.opts.onStep?.("open"));
	}
	close(v = 0) {
		this.spring("s", 0, v, () => this.opts.onStep?.("close"));
	}
	/** On past the end of the page: the next place's card comes into its place. */
	next(v = 0) {
		this.busy = true;
		this.spring("s", this.end, v, () => {
			this.busy = false;
			this.at = (this.at + 1) % this.deck.length;
			this.settleDeck();
			this.opts.onStep?.("next");
		});
	}
	/** Sideways: another place, the film from its start. */
	turn(step, v = 0) {
		this.busy = true;
		this.spring("hx", -step * this.pitch, v, () => {
			this.busy = false;
			this.at = (this.at + step + this.deck.length) % this.deck.length;
			this.settleDeck();
			this.opts.onStep?.("turn");
		});
	}

	// ── the finger ──────────────────────────────────────────────────────

	listen() {
		const app = this.app;
		let g = null;
		const local = (e) => {
			const r = app.getBoundingClientRect();
			return { x: e.clientX - r.left, y: e.clientY - r.top };
		};
		app.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
		app.addEventListener("pointerdown", (e) => {
			if (this.busy || g) return;
			const at = local(e);
			this.wasMoving = this.moving;
			this.stop();
			app.setPointerCapture(e.pointerId);
			g = {
				id: e.pointerId, ...at, s: this.s, axis: null, target: e.target, t: e.timeStamp,
				trail: [{ t: e.timeStamp, ...at }],
				gallery: this.galleryAt(at),
			};
		});
		app.addEventListener("pointermove", (e) => {
			if (!g || e.pointerId !== g.id) return;
			const at = local(e);
			const dx = at.x - g.x;
			const dy = at.y - g.y;
			g.trail.push({ t: e.timeStamp, ...at });
			while (g.trail.length > 2 && e.timeStamp - g.trail[0].t > 90) g.trail.shift();
			if (!g.axis) {
				if (Math.hypot(dx, dy) < 8) return;
				g.axis = Math.abs(dy) > Math.abs(dx) ? "y" : "x";
				// The move that decided it is not travelled again.
				g.x = at.x;
				g.y = at.y;
				return;
			}
			if (g.axis === "y") this.dragY(g, -dy);
			else this.dragX(g, dx);
		});
		const lift = (e) => {
			if (!g || e.pointerId !== g.id) return;
			const from = g.trail[0];
			const to = g.trail[g.trail.length - 1];
			const dt = Math.max(1, to.t - from.t);
			// A finger that stopped before it lifted has no speed.
			const still = e.timeStamp - to.t > 60;
			const vx = still ? 0 : (to.x - from.x) / dt;
			const vy = still ? 0 : -(to.y - from.y) / dt;
			const done = g;
			g = null;
			if (!done.axis) {
				if (e.type === "pointerup" && !this.wasMoving) this.tap(done.target);
				else this.rest(done, 0);
			} else if (done.axis === "y") this.rest(done, vy);
			else this.restX(done, vx);
		};
		app.addEventListener("pointerup", lift);
		app.addEventListener("pointercancel", lift);

		// A mouse: the wheel is a swipe, the arrow keys too.
		let lastWheel = 0;
		let spent = false;
		app.addEventListener(
			"wheel",
			(e) => {
				e.preventDefault();
				const gap = e.timeStamp - lastWheel;
				lastWheel = e.timeStamp;
				if (gap > 160) spent = false;
				if (spent || this.busy) return;
				const flat = Math.abs(e.deltaX) > Math.abs(e.deltaY);
				if (this.s < 1) {
					if (flat ? Math.abs(e.deltaX) > 4 : e.deltaY > 0) {
						spent = true;
						if (flat) this.turn(Math.sign(e.deltaX));
						else this.open();
					}
				} else if (!flat && !(this.moving && this.s < this.R)) {
					if (this.s <= this.R + 1 && e.deltaY < 0 && gap > 160) {
						spent = true;
						this.close();
					} else if (this.s >= this.max - 1 && e.deltaY > 0 && gap > 160) {
						spent = true;
						this.next();
					} else {
						this.stop();
						this.s = clamp(this.s + e.deltaY, this.R, this.max);
						this.draw();
					}
				}
			},
			{ passive: false },
		);
		this.key = (e) => {
			if (this.dead || this.busy) return;
			if (e.key === "ArrowUp" || e.key === "ArrowDown") {
				e.preventDefault();
				const on = e.key === "ArrowDown";
				if (this.s < 1) on && this.open();
				else if (!on && this.s <= this.R + 1) this.close();
				else if (on && this.s >= this.max - 1) this.next();
				else this.spring("s", clamp(this.s + (on ? 1 : -1) * this.H * 0.6, this.R, this.max));
			} else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && this.s < 1) {
				this.turn(e.key === "ArrowRight" ? 1 : -1);
			}
		};
	}

	/** The photos under a touch, when the page's top is showing them. */
	galleryAt(at) {
		if (this.s < this.R - 1) return null;
		if (at.y > this.heroH - (this.s - this.R)) return null;
		if (this.way === "a") return this.cur.mode === "photos" ? this.cur : null;
		return this.heroVideo ? null : this.heroGal;
	}

	dragY(g, by) {
		const { R, max } = this;
		let s = g.s + by;
		if (g.s > R + 2 && s < R) s = R + (s - R) * 0.35;
		if (s < 0) s *= 0.22;
		if (s > max) s = max + (s - max) * 0.7;
		this.s = s;
		this.draw();
	}

	rest(g, v) {
		const { R, max, s } = this;
		if (s > max + 0.5) {
			// Only a swipe that began at the end: a fast scroll down stops there.
			if (g.s >= max - 24 && (s - max > 52 || v > 0.35)) this.next(v);
			else this.spring("s", max, v);
			return;
		}
		if (s >= R) {
			if (g.axis && s < max) this.coast(v);
			if (g.s < R) this.opts.onStep?.("open");
			return;
		}
		if (g.s > R + 2) this.spring("s", R, v);
		else if (g.s >= R - 2) v < -0.3 || R - s > R * 0.2 ? this.close(v) : this.open(v);
		else v > 0.3 || (s > R * 0.24 && v > -0.2) ? this.open(v) : this.close(v);
	}

	dragX(g, dx) {
		if (g.gallery) {
			this.photos(g.gallery, dx);
		} else if (g.s < 2) {
			this.hx = dx;
			this.draw();
		}
	}

	restX(g, v) {
		if (g.gallery) {
			const k = this.deck[this.at].photos.length;
			const go = Math.abs(v) > 0.3 ? -Math.sign(v) : Math.abs(this.gx) > this.W * 0.4 ? -Math.sign(this.gx) : 0;
			g.gallery.photo = clamp(g.gallery.photo + go, 0, k - 1);
			this.photos(g.gallery, 0, true);
			return;
		}
		if (g.s >= 2) {
			this.rest(g, 0);
			return;
		}
		const far = Math.abs(this.hx) > this.cardW * 0.28;
		const go = Math.abs(v) > 0.35 ? -Math.sign(v) : far ? -Math.sign(this.hx) : 0;
		if (go && Math.sign(-this.hx) === go) this.turn(go, v);
		else this.spring("hx", 0, v);
	}

	/** The strip of photos at the page's top, `dx` off the one in front. */
	photos(owner, dx, ease) {
		const { box, photo: i } = owner;
		const strip = box.querySelector(".strip");
		this.gx = dx;
		strip.style.transition = ease ? "transform .28s cubic-bezier(.2,.8,.2,1)" : "none";
		strip.style.transform = `translate3d(${-i * this.W + dx}px,0,0)`;
		// The card's own line and label are the film's clock's (`film`).
		if (!owner.page) return;
		const { photos } = this.deck[this.at];
		box.querySelector(".hero .line b").style.width = `${((i + 1) / photos.length) * 100}%`;
		box.querySelector(".hero .pill span").textContent = photos[i];
	}

	tap(target) {
		const act = target.closest?.("[data-act]")?.dataset.act;
		if (act === "open") this.open();
		else if (act === "close") this.close();
		else if (act === "like") target.closest(".disc").classList.toggle("on");
		else if (act === "sound") {
			this.sound = !this.sound;
			for (const d of this.app.querySelectorAll(".feed .snd")) d.innerHTML = this.sound ? ICON.sound : ICON.mute;
			this.cur.video.muted = !this.sound;
			this.play();
		} else if (act === "photos" || act === "video") {
			if (this.way === "a") {
				this.setMode(this.cur, act);
				if (act === "photos") this.photos(this.cur, 0);
			} else this.heroMode(act);
		} else if (this.s > 0 && this.s < this.R) this.rest({ s: 0 }, 0);
		else if (this.cur.video.paused) this.play();
	}

	/** Way "b": the page's own film, made when it is asked for. */
	heroMode(mode) {
		const hero = this.sheet.querySelector(".hero");
		for (const w of hero.querySelector(".sw").children) w.classList.toggle("on", w.dataset.act === mode);
		this.heroVideo?.remove();
		this.heroVideo = null;
		if (mode === "video") {
			const p = this.deck[this.at];
			this.heroVideo = el(`<video playsinline loop ${this.sound ? "" : "muted"} poster="${BASE}${p.id}-poster.jpg" src="${BASE}${p.id}.mp4"></video>`);
			this.heroVideo.muted = !this.sound;
			hero.querySelector(".gal").after(this.heroVideo);
			this.heroVideo.play().catch(() => {});
		}
	}

	// ── by itself ───────────────────────────────────────────────────────

	/** Plays the three moves over and over, with a dot where the finger is. */
	async loop() {
		const wait = (ms) => new Promise((r) => setTimeout(r, ms));
		const awake = async () => {
			while (!this.dead && this.opts.asleep?.()) await wait(300);
		};
		/** A finger that travels `by` px up (down when negative) and lifts. */
		const swipe = async (by, ms, then) => {
			await awake();
			if (this.dead) return;
			const s0 = this.s;
			const y0 = by > 0 ? this.H * 0.74 : this.H * 0.4;
			const f = this.finger.style;
			f.left = "50%";
			f.top = `${y0}px`;
			f.opacity = 1;
			await wait(260);
			const t0 = performance.now();
			await new Promise((r) => {
				const step = (now) => {
					if (this.dead) return r();
					const k = clamp((now - t0) / ms, 0, 1);
					const e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
					f.top = `${y0 - by * e}px`;
					this.dragY({ s: s0 }, by * e);
					k < 1 ? requestAnimationFrame(step) : r();
				};
				requestAnimationFrame(step);
			});
			f.opacity = 0;
			then();
		};
		while (!this.dead) {
			this.opts.onStep?.("say:往上滑：Explore 页跟着手指上来");
			await wait(1300);
			await swipe(this.H * 0.34, 620, () => this.open(0.6));
			await wait(1900);
			this.opts.onStep?.("say:在页面顶上往下拉：回到片子");
			await swipe(-this.H * 0.26, 560, () => this.close(-0.6));
			await wait(1500);
			this.opts.onStep?.("say:一直往上翻");
			await swipe(this.H * 0.34, 480, () => this.open(0.8));
			await wait(1100);
			while (!this.dead && this.s < this.max - 1) {
				await swipe(Math.min(this.H * 0.42, this.max - this.s), 420, () => {
					if (this.s < this.max - 1) this.coast(0.7);
				});
				await wait(900);
			}
			this.opts.onStep?.("say:到底了再往上滑：接着是下一个地方");
			await wait(700);
			await swipe(150, 520, () => this.next(0.5));
			await wait(2200);
		}
	}
}
