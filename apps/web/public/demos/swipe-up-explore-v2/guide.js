/*
 * v2: the page ends at its end, and says that another place is sideways.
 *
 * On v1's engine (`/demos/swipe-up-explore-v1/app.js`), way A only. What is new:
 *   - a swipe up at the page's end goes nowhere: it gives, and the next card
 *     moves in a little from the right;
 *   - the page itself can be swiped: left brings the next place's card, right
 *     goes back to this place's card.
 * Guide 1: the next card stands at the page's end. Guide 2: its edge shows at
 * the side of the screen, with one line of words.
 */
const ARROW = svg('<path d="M19 12H5.500M11 6l-6 6 6 6"/>', 2.2);
const PEEK = 46; // how much of the next card guide 2 shows
const MINI = 0.6; // guide 1's card beside the feed's

class GuideDemo extends Demo {
	settleDeck() {
		this.next1?.remove();
		this.nblock?.remove();
		this.next1 = null;
		super.settleDeck();
		const next = this.deck[(this.at + 1) % this.deck.length];
		const one = this.opts.guide === 1;
		this.sheet.querySelector(".clone").remove();
		const city = next.where;
		this.foot = one
			? el(`<div class="nx1" style="height:${this.cardH * MINI + 54}px"><div style="width:${this.W - 196}px">
				<small>Next place</small><b>${next.name}</b><small>${city}</small>
				<div class="how"><i>${ARROW}</i>Swipe left</div></div></div>`)
			: el(`<div class="nx2"><i>${ARROW}</i><span>Swipe left for the next place<small>${next.name} · ${city}</small></span></div>`);
		this.upnext.replaceWith(this.foot);
		const body = this.sheet.querySelector(".body");
		this.bodyH = body.offsetHeight;
		this.footTop = this.foot.offsetTop + 26;
		this.max = this.R + Math.max(0, this.heroH + this.bodyH - this.H);
		this.sheet.style.height = `${Math.max(this.bodyH, this.H)}px`;

		// The next place's card and its block, which come in from the right.
		this.nblock = el(`<div class="nblk">${blockHtml(next)}</div>`);
		this.next1 = el(`<div class="card ncard" data-act="next"><img class="post" src="${BASE}${next.id}-poster.jpg" alt=""><div class="shade"></div>
			<div class="chrome">${topHtml(next.segs[0][0], true)}${actsHtml}<div class="line"></div></div>
			${one ? "" : `<div class="go">${ARROW}</div>`}</div>`);
		this.app.append(this.nblock, this.next1);
		this.chrome = this.next1.querySelector(".chrome");
		this.go = this.next1.querySelector(".go");
		this.ended = 0;
		this.nudge = 0;
		this.draw();
	}

	draw() {
		if (!this.next1) {
			this.upnext ??= el("<i></i>");
			this.end = this.max + 1e6;
			super.draw();
			return;
		}
		const { W, R, s, max } = this;
		const onPage = s > R * 0.5;
		const hx = this.hx;
		// The deck's own neighbours stay where they are while the page is swiped.
		this.hx = onPage ? 0 : hx;
		super.draw();
		this.hx = hx;
		const q = onPage ? clamp(-hx / W, 0, 1) : 0;
		const y = Math.max(0, s - R);
		const cardTop = this.cur.el;
		if (onPage) {
			for (const c of this.cards) if (c !== this.cur) c.el.style.visibility = "hidden";
			cardTop.style.transform = `translate3d(${hx}px,${-y}px,0)`;
			this.sheet.style.transform = `translate3d(${hx}px,${lerp(this.cardBottom + 12, this.heroH, clamp(s / R, 0, 1)) - y}px,0)`;
		}
		this.sheet.classList.toggle("off", onPage && hx < 0);
		if (q > 0) this.tabs.style.transform = `translate3d(0,${(1 - q) * (this.tabH + 6)}px,0)`;
		// Its block comes in at the page's own edge, so the two never overlap.
		this.nblock.style.opacity = q > 0 ? 1 : 0;
		this.nblock.style.transform = `translate3d(${(1 - q) * W}px,0,0)`;

		// Where the next card is when nobody is swiping, and on its way in.
		const over = Math.max(0, s - max) * 1.1 + this.nudge;
		let from;
		if (this.opts.guide === 1) {
			const top = this.heroH - y + this.footTop;
			const atEnd = this.fromSide ? false : top < this.H;
			from = atEnd
				? { x: W - 158 - over, y: top, w: this.cardW * MINI, h: this.cardH * MINI, r: 16 }
				: { x: W + EDGE, y: this.cardTop, w: this.cardW, h: this.cardH, r: 22 };
		} else {
			const k = clamp((s - (max - 150)) / 150, 0, 1);
			from = { x: W + 30 - (PEEK + 30) * k - over, y: this.cardTop, w: this.cardW, h: this.cardH, r: 22 };
			this.go.style.opacity = 1 - q * 3;
		}
		const st = this.next1.style;
		st.visibility = onPage ? "" : "hidden";
		st.left = `${lerp(from.x, EDGE, q)}px`;
		st.top = `${lerp(from.y, this.cardTop, q)}px`;
		st.width = `${lerp(from.w, this.cardW, q)}px`;
		st.height = `${lerp(from.h, this.cardH, q)}px`;
		st.borderRadius = `${lerp(from.r, 22, q)}px`;
		this.chrome.style.opacity = clamp(q * 2 - 1, 0, 1);
	}

	/** At the page's end the next card leans in twice, then stands still. */
	film() {
		super.film();
		if (!this.next1) return;
		const there = this.s >= this.max - 2 && this.s > this.R && this.hx === 0;
		if (!there) {
			this.ended = 0;
			if (this.nudge) this.nudge = 0;
			return;
		}
		const now = performance.now();
		if (!this.ended) {
			this.ended = now;
			this.opts.onStep?.("end");
		}
		const t = (now - this.ended - 450) / 900;
		const lean = t > 0 && t < 2 ? 20 * Math.sin((t % 1) * Math.PI) ** 2 : 0;
		if (lean !== this.nudge) {
			this.nudge = lean;
			if (!this.moving) this.draw();
		}
	}

	/** The end is the end: up goes no further. */
	next() {
		this.turnPage();
	}

	/** From the page to the next place's card. */
	turnPage(v = 0) {
		this.busy = true;
		this.spring("hx", -this.W, v, () => {
			this.busy = false;
			this.at = (this.at + 1) % this.deck.length;
			this.fromSide = false;
			this.settleDeck();
			this.opts.onStep?.("left");
		});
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
		if (this.s > this.max + 0.5) {
			if (this.s > this.max + 12) this.opts.onStep?.("over");
			this.spring("s", this.max, 0);
			return;
		}
		super.rest(g, v);
	}

	dragX(g, dx) {
		if (g.gallery || g.s < 2) {
			super.dragX(g, dx);
			return;
		}
		if (g.s < this.R - 1) return;
		if (dx < 0 && this.hx >= 0) this.fromSide = this.heroH - (this.s - this.R) + this.footTop > this.H - 40;
		this.hx = dx < 0 ? dx : dx * 0.3;
		this.draw();
	}

	restX(g, v) {
		if (g.gallery || g.s < 2) {
			super.restX(g, v);
			return;
		}
		if (g.s < this.R - 1) {
			this.rest(g, 0);
			return;
		}
		if (this.hx < 0 && (v < -0.35 || -this.hx > this.W * 0.27) && v < 0.2) this.turnPage(v);
		else if (this.hx > 0 && (v > 0.35 || this.hx > 26)) {
			this.hx = 0;
			this.close(-1);
		} else this.spring("hx", 0, v);
	}

	tap(target) {
		if (target.closest?.('[data-act="next"]')) {
			this.fromSide = false;
			this.turnPage();
		} else super.tap(target);
	}

	listen() {
		super.listen();
		const key = this.key;
		this.key = (e) => {
			if (!this.dead && !this.busy && this.s >= this.R - 1) {
				if (e.key === "ArrowRight") return this.turnPage();
				if (e.key === "ArrowLeft") return this.close();
				if (e.key === "ArrowDown" && this.s >= this.max - 1) return;
			}
			key(e);
		};
		// A trackpad: sideways on the page, and nothing past its end.
		this.app.addEventListener(
			"wheel",
			(e) => {
				if (this.s < this.R - 1) return;
				const flat = Math.abs(e.deltaX) > Math.abs(e.deltaY);
				if (!flat && !(e.deltaY > 0 && this.s >= this.max - 1)) return;
				e.preventDefault();
				e.stopImmediatePropagation();
				if (!flat || this.busy || Math.abs(e.deltaX) < 12) return;
				if (e.deltaX > 0) this.turnPage();
				else if (!this.moving) this.close();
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
			const x0 = dx < 0 ? this.W * 0.72 : this.W * 0.5;
			const y0 = dx ? this.H * 0.62 : this.H * 0.74;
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
			say("往上滑进页面，一直翻");
			await wait(1100);
			await swipe(0, this.H * 0.34, 520, () => this.open(0.8));
			await wait(900);
			while (!this.dead && this.s < this.max - 1) {
				await swipe(0, Math.min(this.H * 0.45, this.max - this.s), 380, () => {
					if (this.s < this.max - 1) this.coast(0.9);
				});
				await wait(650);
			}
			say("到底了：下一张在右边露出来");
			await wait(2600);
			say("还往上滑：不翻页，下一张往里探");
			await swipe(0, 170, 560, () => this.rest({ s: this.max }, 0));
			await wait(1500);
			say("往左划：换到下一个地方");
			await swipe(-this.W * 0.5, 0, 620, () => this.turnPage(-0.6));
			await wait(2400);
		}
	}
}
