/*
 * v4: the card unfolds. Its frame keeps its width and its place; a swipe up
 * brings the Explore page up INSIDE it, the film giving up its lower part.
 * Film and words are one card, so the two are one width and swipe as one.
 *
 * On v3's `SheetDemo` (and v1's engine under it). `s`:
 *   0         the film, and at its foot the page's own top edge (`edge: true`)
 *   R         unfolded, in the same frame
 *   R + TOP   the frame has grown over the name and the tab bar, for room
 *   max       the end of the page
 */
const LIP = 36; // the page's top edge at the foot of the film

class CardDemo extends SheetDemo {
	makeCard(p) {
		const c = super.makeCard(p);
		c.explore.remove();
		// The film and all that is drawn on it, in a box of its own.
		c.pic = el('<div class="pic"></div>');
		c.pic.append(...c.el.childNodes);
		c.panel = el('<div class="panel"><div class="shead" data-act="fold"><div class="word">Explore</div><b></b></div></div>');
		c.head = c.panel.querySelector(".shead");
		c.word = c.panel.querySelector(".word");
		c.name2 = c.panel.querySelector("b");
		c.name2.textContent = p.name;
		c.el.append(c.pic, c.panel);
		return c;
	}

	measure() {
		super.measure();
		this.app.classList.add("one");
		this.app.classList.remove("pop");
		this.lip = this.opts.edge ? LIP : 0;
		this.low = clamp(this.cardH * 0.4, 160, 230);
		this.R = this.cardH - this.lip - this.low;
		// Before a page is measured: its height is its height at this width.
		for (const c of this.cards) c.el.style.width = `${this.cardW}px`;
	}

	settleDeck() {
		const n = this.deck.length;
		const open = this.panes ? this.s > this.R / 2 : !!this.opts.open;
		const block = el(blockHtml(this.deck[this.at]));
		this.block.replaceWith(block);
		this.block = block;
		this.said = 0;
		this.dressBlock();
		this.cards.forEach((c, i) => {
			const rel = (i - this.at + n) % n;
			const near = rel <= 1 || rel === n - 1;
			c.pane?.remove();
			c.pane = null;
			if (near) {
				c.pane = this.pane(c.p);
				c.panel.prepend(c.pane);
			}
			if (i !== this.at) {
				c.video.pause();
				if (c.video.currentTime > 0) c.video.currentTime = 0;
			}
			if (rel === 1 || rel === n - 1) c.video.preload = "metadata";
		});
		const of = (k) => this.cards[(this.at + k + n) % n];
		this.panes = [of(-1).pane, of(0).pane, of(1).pane];
		this.sheet = of(0).panel;
		this.picX = 0;
		// The page's room once the frame has grown: to 12 over the screen's foot.
		const room = this.H - 12 - (this.cardTop - TOP) - this.low;
		this.max = this.R + TOP + Math.max(0, this.cur.pane.offsetHeight + 26 - room);
		this.s = open ? this.R : 0;
		this.hx = 0;
		this.ended = 0;
		this.lean = 0;
		this.draw();
		this.play();
	}

	/** Reached from a list: the way back stands before the kind. */
	dressBlock() {
		if (this.opts.back) this.block.querySelector(".nm").prepend(el(`<div class="bk" data-act="back">${ICON.back}</div>`));
	}

	draw() {
		if (!this.panes) return;
		const { H, R } = this;
		const n = this.deck.length;
		const p = clamp(this.s / R, 0, 1);
		const y = Math.max(0, this.s - R);
		const down = Math.min(0, this.s);
		this.pitch = this.cardW + 5;
		const q = clamp(this.hx / this.pitch, -1, 1);
		const up = Math.min(y, TOP) * (1 - Math.abs(q));
		const c = up / TOP;
		const lean = p === 1 ? Math.max(0, this.s - this.max) * 1.2 + this.lean : 0;
		const top = lerp(this.cardH - this.lip, this.low, p); // where the page begins on the card
		const foot = c * (H - 12 - this.cardBottom);

		this.cards.forEach((card, i) => {
			let rel = (((i - this.at) % n) + n) % n;
			if (rel > n / 2) rel -= n;
			const near = Math.abs(rel) <= 1 || (Math.abs(rel) === 2 && this.hx !== 0);
			const st = card.el.style;
			st.visibility = near ? "" : "hidden";
			if (!near) return;
			const height = this.cardH + up + foot;
			st.left = `${EDGE}px`;
			st.top = `${this.cardTop}px`;
			st.width = `${this.cardW}px`;
			st.height = `${height}px`;
			st.zIndex = rel === 0 ? 3 : 2;
			st.transform = `translate3d(${rel * this.pitch + this.hx - lean}px,${-up - (rel === 0 ? down : 0)}px,0)`;
			card.pic.style.height = `${Math.min(height, top + (this.lip || p > 0 ? 18 : 0))}px`;
			// What is drawn on the film stands clear of the page's edge.
			const lift = this.lip || p > 0 ? 18 : 0;
			card.lineBox.style.bottom = `${lift + 11}px`;
			card.sub.style.bottom = `${lift + lerp(28, 22, p)}px`;
			card.acts.style.bottom = `${lift + lerp(30, 20, p)}px`;
			card.panel.style.height = `${height - top}px`;
			card.panel.style.visibility = height - top > 0.5 ? "" : "hidden";
			card.head.style.height = `${this.lip ? lerp(lerp(this.lip, 22, p), 46, c) : lerp(22, 46, c)}px`;
			card.word.style.opacity = this.lip ? clamp(1 - p * 3, 0, 1) : 0;
			card.name2.style.opacity = rel === 0 ? clamp(c * 2 - 1, 0, 1) : 0;
			if (card.pane) {
				const own = rel === 0 ? 24 * c - Math.max(0, y - TOP) : 0;
				const drop = this.lip ? (1 - p) * (this.lip - 22) : 0;
				card.pane.style.transform = `translate3d(0,${own + drop}px,0)`;
			}
		});

		const over = Math.abs(q) > 0.5 ? -Math.sign(q) : 0;
		if (over !== this.said) {
			this.said = over;
			this.block.innerHTML = el(blockHtml(this.deck[(this.at + over + n) % n])).innerHTML;
			this.dressBlock();
		}
		this.block.style.opacity = Math.abs(1 - 2 * Math.abs(q)) * clamp(1 - c * 1.3, 0, 1);
		this.block.style.transform = `translate3d(0,${-up}px,0)`;
		this.tabs.style.transform = `translate3d(0,${c * (this.tabH + 8)}px,0)`;
	}

	film() {
		super.film();
		// With no edge to see, the page looks out once, on the first card.
		if (this.opts.edge || this.opts.open || this.peeked || this.opts.asleep?.()) return;
		const now = performance.now();
		this.born ??= now;
		if (this.touched || this.s !== (this.peekAt ?? 0)) {
			this.peeked = true;
			return;
		}
		const t = (now - this.born - 1500) / 1300;
		if (t < 0 || this.moving) return;
		this.s = this.peekAt = t < 1 ? 62 * Math.sin(t * Math.PI) ** 2 : 0;
		this.draw();
		if (t >= 1) this.peeked = true;
	}

	movePics(x, ease) {
		const pane = this.panes[1];
		const strip = pane.querySelector(".pics div");
		const least = Math.min(0, pane.offsetWidth - strip.offsetWidth - 14);
		this.picX = ease ? clamp(x, least, 0) : x > 0 ? x * 0.35 : x < least ? least + (x - least) * 0.35 : x;
		strip.style.transition = ease ? "transform .45s cubic-bezier(.15,.8,.25,1)" : "none";
		strip.style.transform = `translate3d(${this.picX}px,0,0)`;
	}

	tap(target) {
		const act = target.closest?.("[data-act]")?.dataset.act;
		const open = this.s >= this.R - 1;
		if (act === "back") this.opts.onStep?.("back");
		else if (act === "fold") open ? this.close() : this.open();
		else if (!act && open && target.closest?.(".pic")) this.close();
		else if (!act && target.closest?.(".panel")) return;
		else Demo.prototype.tap.call(this, target);
	}

	listen() {
		super.listen();
		this.app.addEventListener("pointerdown", () => {
			this.touched = true;
		});
	}

	async loop() {
		const wait = (ms) => new Promise((r) => setTimeout(r, ms));
		const say = (t) => this.opts.onStep?.(`say:${t}`);
		const swipe = async (dx, dy, ms, then) => {
			while (!this.dead && this.opts.asleep?.()) await wait(300);
			if (this.dead) return;
			this.touched = true;
			const s0 = this.s;
			const x0 = dx < 0 ? this.W * 0.74 : this.W * 0.5;
			const y0 = dx ? this.H * 0.62 : dy > 0 ? this.H * 0.74 : this.H * 0.46;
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
		const left = () => swipe(-this.W * 0.5, 0, 600, () => this.turn(1, -0.6));
		if (this.opts.open) {
			say("从搜索点进来：同一张卡片，已经展开");
			while (!this.dead) {
				await wait(2600);
				say("往左划：搜索结果里的下一个");
				await left();
			}
			return;
		}
		if (!this.opts.edge) {
			say("平时什么都不露，第一张自己探一下头");
			await wait(3400);
		}
		while (!this.dead) {
			say("往上滑：资料从卡片里升上来");
			await wait(1500);
			await swipe(0, this.H * 0.28, 620, () => this.open(0.6));
			await wait(2200);
			say("往左划：整张卡片一起换");
			await left();
			await wait(2400);
			say("往上翻：卡片长高，资料多占一点");
			await swipe(0, this.H * 0.34, 520, () => this.coast(0.5));
			await wait(2600);
			say("往下拉：收回去");
			await swipe(0, -Math.min(this.H * 0.4, this.s - this.R + 1), 420, () => this.spring("s", this.R, 0));
			await wait(500);
			await swipe(0, -this.H * 0.24, 520, () => this.close(-0.6));
			await wait(1800);
		}
	}
}
