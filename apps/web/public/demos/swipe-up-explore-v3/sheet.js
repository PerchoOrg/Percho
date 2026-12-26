/*
 * v3: a swipe up brings the Explore page's words up as a sheet under the card.
 * The card stays a card: shorter, its film playing, its neighbours at its
 * sides, and a swipe left or right turns to another place with the sheet open.
 *
 * On v1's engine (`/demos/swipe-up-explore-v1/app.js`). `s` here:
 *   0         the card alone
 *   R         the sheet open
 *   R + TOP   the name and figures have gone up off the screen, for room
 *   max       the end of the sheet
 */
const TOP = 112; // the name and figures over the card
const SIDE = 20; // the shorter card's gutter: more of its neighbours shows
const PHOTO_COUNT = { windward: 41, "seven-oaks": 32, vickery: 31 };

class SheetDemo extends Demo {
	makeCard(p) {
		const c = super.makeCard(p);
		c.gal.remove();
		c.gal = null;
		c.sw.remove();
		c.back.style.display = "none";
		c.homes = c.acts.children[0];
		c.explore = c.acts.children[1];
		return c;
	}

	measure() {
		super.measure();
		this.app.classList.add("pop");
		this.low = clamp(this.H * 0.3, 170, 250); // the card's height over the sheet
		this.openTop = this.cardTop + this.low + 12;
		this.R = this.cardH - this.low;
		this.heroH = 1e9; // v1's film stops when the page's top is out of sight; here it never is
	}

	pane(p) {
		const pane = el(bodyHtml(p, PLACES.filter((o) => o !== p), p));
		pane.className = "pane";
		pane.querySelector(".band").remove();
		pane.querySelector(".upnext").replaceWith(el('<div class="foot"></div>'));
		pane.prepend(
			el(`<div class="pics"><div>${p.photos.map((_, i) => `<img src="${BASE}${p.id}-${i + 1}.jpg" alt="">`).join("")}<span>All ${PHOTO_COUNT[p.id]} ›</span></div></div>`),
		);
		return pane;
	}

	settleDeck() {
		const n = this.deck.length;
		const open = !!this.sheet && this.s > this.R / 2;
		const at = (k) => this.deck[(this.at + k + n) % n];
		const block = el(blockHtml(at(0)));
		this.block.replaceWith(block);
		this.block = block;
		this.said = 0;
		this.sheet?.remove();
		this.sheet = el(`<div class="sheet" style="height:${this.H + 40}px"><div class="shead"><b></b></div></div>`);
		this.head = this.sheet.querySelector(".shead");
		this.headName = this.head.querySelector("b");
		this.headName.textContent = at(0).name;
		this.panes = [-1, 0, 1].map((k) => this.pane(at(k)));
		this.sheet.append(...this.panes);
		this.app.append(this.sheet);
		this.picX = 0;
		this.max = this.R + TOP + Math.max(0, this.panes[1].offsetHeight + 24 - (this.H - this.openTop + TOP));
		this.cards.forEach((c, i) => {
			if (i === this.at) return;
			c.video.pause();
			if (c.video.currentTime > 0) c.video.currentTime = 0;
		});
		for (const k of [1, n - 1]) this.cards[(this.at + k) % n].video.preload = "metadata";
		this.s = open ? this.R : 0;
		this.hx = 0;
		this.ended = 0;
		this.lean = 0;
		this.draw();
		this.play();
	}

	draw() {
		const { W, H, R } = this;
		const n = this.deck.length;
		const p = clamp(this.s / R, 0, 1);
		const y = Math.max(0, this.s - R);
		const down = Math.min(0, this.s);
		const width = lerp(this.cardW, W - SIDE * 2, p);
		this.pitch = width + 5;
		const q = clamp(this.hx / this.pitch, -1, 1);
		// Another place opens at its own top, so the name comes back on the way.
		const up = Math.min(y, TOP) * (1 - Math.abs(q));
		const c = up / TOP;
		const lean = p === 1 ? Math.max(0, this.s - this.max) * 1.2 + this.lean : 0;

		this.cards.forEach((card, i) => {
			let rel = (((i - this.at) % n) + n) % n;
			if (rel > n / 2) rel -= n;
			const near = Math.abs(rel) <= 2;
			const st = card.el.style;
			st.visibility = near ? "" : "hidden";
			if (!near) return;
			st.left = `${lerp(EDGE, SIDE, p)}px`;
			st.top = `${this.cardTop}px`;
			st.width = `${width}px`;
			st.height = `${lerp(this.cardH, this.low, p)}px`;
			st.borderRadius = `${lerp(22, 18, p)}px`;
			st.zIndex = rel === 0 ? 3 : 2;
			st.transform = `translate3d(${rel * this.pitch + this.hx - lean}px,${-up - (rel === 0 ? down : 0)}px,0)`;
			card.explore.style.opacity = clamp(1 - p * 2.4, 0, 1);
			card.explore.style.pointerEvents = p > 0.4 ? "none" : "";
			// Homes comes down into Explore's place.
			card.homes.style.transform = `translateY(${79 * p}px)`;
		});

		// The name and figures: the other place's from half way across.
		const over = Math.abs(q) > 0.5 ? -Math.sign(q) : 0;
		if (over !== this.said) {
			this.said = over;
			const place = this.deck[(this.at + over + n) % n];
			this.block.innerHTML = el(blockHtml(place)).innerHTML;
			this.headName.textContent = place.name;
		}
		const cross = Math.abs(1 - 2 * Math.abs(q));
		this.block.style.opacity = cross * clamp(1 - c * 1.3, 0, 1);
		this.block.style.transform = `translate3d(0,${-up}px,0)`;
		this.tabs.style.transform = `translate3d(0,${p * (this.tabH + 6)}px,0)`;

		this.sheet.style.transform = `translate3d(0,${lerp(this.cardBottom + 12, this.openTop, p) - up}px,0)`;
		this.head.style.height = `${lerp(22, 48, c)}px`;
		this.headName.style.opacity = clamp(c * 2 - 1, 0, 1);
		this.panes.forEach((pane, i) => {
			const k = i - 1;
			const own = k === 0 ? 24 * c - Math.max(0, y - TOP) : 0;
			pane.style.transform = `translate3d(${(k + q) * W}px,${own}px,0)`;
			pane.style.visibility = k === 0 || q !== 0 ? "" : "hidden";
		});
	}

	film() {
		super.film();
		// At the sheet's end the row of cards leans over twice, then stands still.
		const there = this.s >= this.max - 2 && this.hx === 0;
		if (!there) {
			this.ended = 0;
			this.lean = 0;
			return;
		}
		const now = performance.now();
		if (!this.ended) this.ended = now;
		const t = (now - this.ended - 450) / 900;
		const lean = t > 0 && t < 2 ? 26 * Math.sin((t % 1) * Math.PI) ** 2 : 0;
		if (lean !== this.lean) {
			this.lean = lean;
			if (!this.moving) this.draw();
		}
	}

	turn(step, v = 0) {
		if (this.s > this.R / 2) this.opts.onStep?.("side");
		super.turn(step, v);
	}

	/** The end is the end. */
	next() {
		this.spring("s", this.max, 0);
	}

	/** The row of photos under a touch: it keeps its own sideways drag. */
	galleryAt(at) {
		if (this.s < this.R - 1) return null;
		const row = this.panes[1].querySelector(".pics");
		const a = this.app.getBoundingClientRect();
		const r = row.getBoundingClientRect();
		const top = this.sheet.getBoundingClientRect().top + 20;
		return at.y + a.top > Math.max(r.top, top) && at.y + a.top < r.bottom ? { x: this.picX } : null;
	}

	dragY(g, by) {
		if (g.s + by > this.max) {
			this.s = this.max + Math.min(70, (g.s + by - this.max) * 0.32);
			this.draw();
			return;
		}
		super.dragY(g, by);
	}

	rest(g, v) {
		if (this.s > this.max + 0.5) this.spring("s", this.max, 0);
		else super.rest(g, v);
	}

	movePics(x, ease) {
		const strip = this.panes[1].querySelector(".pics div");
		const least = Math.min(0, this.W - strip.offsetWidth - 18);
		this.picX = ease ? clamp(x, least, 0) : x > 0 ? x * 0.35 : x < least ? least + (x - least) * 0.35 : x;
		strip.style.transition = ease ? "transform .45s cubic-bezier(.15,.8,.25,1)" : "none";
		strip.style.transform = `translate3d(${this.picX}px,0,0)`;
	}

	dragX(g, dx) {
		if (g.gallery) this.movePics(g.gallery.x + dx);
		else if (g.s < 2 || g.s >= this.R - 1) {
			this.hx = dx;
			this.draw();
		}
	}

	restX(g, v) {
		if (g.gallery) this.movePics(this.picX + v * 260, true);
		else super.restX({ ...g, s: g.s >= this.R - 1 ? 0 : g.s }, v);
	}

	tap(target) {
		const act = target.closest?.("[data-act]")?.dataset.act;
		// The shorter card is a way back to the whole one.
		if (!act && this.s >= this.R - 1 && target.closest?.(".feed .card")) this.close();
		else super.tap(target);
	}

	listen() {
		super.listen();
		const key = this.key;
		this.key = (e) => {
			if (!this.dead && !this.busy && this.s >= this.R - 1) {
				if (e.key === "ArrowRight") return this.turn(1);
				if (e.key === "ArrowLeft") return this.turn(-1);
			}
			key(e);
		};
		let last = 0;
		this.app.addEventListener(
			"wheel",
			(e) => {
				if (this.s < this.R - 1 || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
				e.preventDefault();
				e.stopImmediatePropagation();
				const gap = e.timeStamp - last;
				last = e.timeStamp;
				if (!this.busy && gap > 160 && Math.abs(e.deltaX) > 4) this.turn(Math.sign(e.deltaX));
			},
			{ passive: false, capture: true },
		);
	}

	async loop() {
		const wait = (ms) => new Promise((r) => setTimeout(r, ms));
		const say = (t) => this.opts.onStep?.(`say:${t}`);
		const swipe = async (dx, dy, ms, then) => {
			while (!this.dead && this.opts.asleep?.()) await wait(300);
			if (this.dead) return;
			const s0 = this.s;
			const x0 = dx < 0 ? this.W * 0.74 : this.W * 0.5;
			const y0 = dx ? this.H * 0.68 : dy > 0 ? this.H * 0.76 : this.H * 0.5;
			const f = this.finger.style;
			f.left = `${x0}px`;
			f.top = `${y0}px`;
			f.opacity = 1;
			await wait(260);
			const t0 = performance.now();
			await new Promise((r) => {
				const step = (now) => {
					if (this.dead) return r();
					const k = clamp((now - t0) / ms, 0, 1);
					const e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
					f.left = `${x0 + dx * e}px`;
					f.top = `${y0 - dy * e}px`;
					if (dx) this.dragX({ s: s0 }, dx * e);
					else this.dragY({ s: s0 }, dy * e);
					k < 1 ? requestAnimationFrame(step) : r();
				};
				requestAnimationFrame(step);
			});
			f.opacity = 0;
			then();
		};
		while (!this.dead) {
			say("往上滑：卡片变矮，资料从底下上来");
			await wait(1300);
			await swipe(0, this.H * 0.3, 620, () => this.open(0.6));
			await wait(2200);
			say("弹框开着往左划：片子和资料一起换");
			await swipe(-this.W * 0.5, 0, 600, () => this.turn(1, -0.6));
			await wait(2400);
			say("往上翻：资料多占一点，片子还在");
			await swipe(0, this.H * 0.34, 520, () => this.coast(0.5));
			await wait(2600);
			say("往下拉：收回去，还是那张卡片");
			await swipe(0, -Math.min(this.H * 0.4, this.s - this.R + 1), 420, () => this.spring("s", this.R, 0));
			await wait(500);
			await swipe(0, -this.H * 0.26, 520, () => this.close(-0.6));
			await wait(2000);
		}
	}
}
