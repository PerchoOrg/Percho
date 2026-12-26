/*
 * v6: a drawer. The film lies on top of the page and stops short of its foot,
 * so what shows under the film is the page's own top and the bar in its middle.
 * A swipe up, or a tap on it, draws the film's lower edge up and the page is
 * there. No words.
 *
 *   handle "wide"    the page's top, as wide as the film
 *   handle "tongue"  only the middle of it; it widens as it is drawn up
 *
 * On v4's `CardDemo`.
 */
const STRIP = 18; // what shows of the page
const DROP = 5; // how much lower the card's foot stands than today's
const TONGUE_W = 104;

class HandleDemo extends CardDemo {
	makeCard(p) {
		const c = super.makeCard(p);
		c.word.remove();
		if (this.opts.handle === "tongue") c.tongue = el('<div class="tongue" data-act="fold"></div>');
		return c;
	}

	measure() {
		super.measure();
		this.app.classList.add("drawer");
		this.cardH += DROP;
		this.cardBottom += DROP;
		this.lip = STRIP;
		this.R = this.cardH - this.lip - this.low;
	}

	settleDeck() {
		for (const c of this.cards) if (c.tongue && !c.tongue.isConnected) this.feed.append(c.tongue);
		super.settleDeck();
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
		const film = lerp(this.cardH - this.lip, this.low, p); // the film's lower edge
		const height = this.cardH + up + c * (H - 12 - this.cardBottom);
		const wide = this.opts.handle === "tongue" ? clamp(p / 0.2, 0, 1) : 1;

		this.cards.forEach((card, i) => {
			let rel = (((i - this.at) % n) + n) % n;
			if (rel > n / 2) rel -= n;
			const near = Math.abs(rel) <= 1 || (Math.abs(rel) === 2 && this.hx !== 0);
			const st = card.el.style;
			st.visibility = near ? "" : "hidden";
			if (card.tongue) card.tongue.style.visibility = near && wide < 1 ? "" : "hidden";
			if (!near) return;
			st.left = `${EDGE}px`;
			st.top = `${this.cardTop}px`;
			st.width = `${this.cardW}px`;
			st.height = `${height}px`;
			st.zIndex = rel === 0 ? 3 : 2;
			st.transform = `translate3d(${rel * this.pitch + this.hx - lean}px,${-up - (rel === 0 ? down : 0)}px,0)`;
			card.el.classList.toggle("bare", wide < 1);
			card.pic.style.height = `${film}px`;
			card.lineBox.style.bottom = "12px";
			card.sub.style.bottom = `${lerp(29, 23, p)}px`;
			card.acts.style.bottom = `${lerp(31, 21, p)}px`;
			card.panel.style.height = `${height - film}px`;
			// Only its middle, while the handle is a tongue: the page is there
			// behind it, and widens with it.
			const w = lerp(TONGUE_W, this.cardW, wide);
			const r = lerp(14, 22, wide);
			card.panel.style.clipPath = wide < 1 ? `inset(0 ${(this.cardW - w) / 2}px 0 ${(this.cardW - w) / 2}px round 0 0 ${r}px ${r}px)` : "";
			card.head.style.height = `${lerp(lerp(this.lip, 22, p), 46, c)}px`;
			card.head.classList.toggle("grown", c > 0.02);
			card.name2.style.opacity = rel === 0 ? clamp(c * 2 - 1, 0, 1) : 0;
			if (card.pane) {
				const own = rel === 0 ? 24 * c - Math.max(0, y - TOP) : 0;
				card.pane.style.transform = `translate3d(0,${own}px,0)`;
			}
			if (card.tongue) {
				const t = card.tongue.style;
				t.left = `${EDGE + (this.cardW - w) / 2}px`;
				t.width = `${w}px`;
				t.top = `${this.cardTop + film - 24}px`;
				t.height = `${this.cardH - film + 24}px`;
				t.borderRadius = `0 0 ${r}px ${r}px`;
				t.transform = st.transform;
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

	/** v4's own "look out" is not wanted here: the handle is there to see. */
	film() {
		SheetDemo.prototype.film.call(this);
	}

	tap(target) {
		// The handle is 18 high and a finger is not: it answers from a little
		// over the film's edge down to the tab bar, the card's whole width.
		const act = target.closest?.("[data-act]")?.dataset.act;
		const edge = this.cardBottom - this.lip;
		if (!act && this.s < 1 && this.tapY > edge - 4 && this.tapY < this.H - this.tabH) {
			this.opts.onStep?.("tapped");
			this.open();
			return;
		}
		if (act === "fold" && this.s < 1) this.opts.onStep?.("tapped");
		super.tap(target);
	}

	listen() {
		super.listen();
		this.app.addEventListener(
			"pointerdown",
			(e) => {
				this.tapY = e.clientY - this.app.getBoundingClientRect().top;
			},
			{ capture: true },
		);
	}
}
