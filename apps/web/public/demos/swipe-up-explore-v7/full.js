/*
 * v7: a swipe up brings the page over the whole card, as the Facts sheet
 * comes. The film is never cut: it stands whole under the sheet, paused, and
 * goes on from there when the sheet is put away. One place, one thing at a
 * time — a sideways swipe turns cards only while the film is showing.
 *
 *   first "facts"   the name, a row of small photos, the facts
 *   first "photos"  a large photo to page through, then the name
 *
 * On v6's `HandleDemo`: at rest the card is v6's, its bar under the film.
 */
const SHEET_SHARE = 0.9; // the app's own large sheet

class FullDemo extends HandleDemo {
	measure() {
		super.measure();
		this.openAt = this.H * (1 - SHEET_SHARE);
		this.restAt = this.cardBottom - this.lip;
		this.R = this.restAt - this.openAt;
	}

	settleDeck() {
		this.s = 0;
		super.settleDeck();
		this.shade ??= el('<div class="shadeall"></div>');
		if (!this.shade.isConnected) this.app.append(this.shade);
		this.full?.remove();
		const p = this.deck[this.at];
		const photos = this.opts.first === "photos";
		const body = this.pane(p);
		const name = el(`<div class="name"><b>${p.name}</b><p>${p.where}<em>Homes for sale ›</em></p></div>`);
		if (photos) {
			body.querySelector(".pics").replaceWith(name);
			body.prepend(
				el(`<div class="big"><div>${p.photos.map((_, i) => `<img src="${BASE}${p.id}-${i + 1}.jpg" alt="" style="width:${this.W}px">`).join("")}</div><span>1 / ${PHOTO_COUNT[p.id]}</span></div>`),
			);
		} else body.prepend(name);
		this.full = el(`<div class="fullsheet ${photos ? "ph" : ""}" style="height:${this.H - this.openAt + 80}px">
			<div class="top0"><b>${p.name}</b></div><div class="grab"></div><div class="shut" data-act="shut">✕</div><div class="slide"></div></div>`);
		this.slide = this.full.querySelector(".slide");
		this.top0 = this.full.querySelector(".top0");
		/** Scrolled this far, the name has gone under the head, and stands in it. */
		this.nameAt = photos ? 290 : 34;
		this.slide.append(body);
		this.app.append(this.full);
		this.bigAt = 0;
		this.panes = [null, body, null];
		this.full.style.left = "0";
		this.full.style.width = `${this.W}px`;
		this.max = this.R + Math.max(0, body.offsetHeight + 24 - (this.H - this.openAt));
		this.draw();
	}

	draw() {
		if (!this.full) return;
		// The deck under the sheet is the shut card, and does not move with it.
		const s = this.s;
		this.s = Math.min(0, s);
		super.draw();
		this.s = s;
		const p = clamp(s / this.R, 0, 1);
		const wide = clamp(p / 0.16, 0, 1);
		const st = this.full.style;
		// It grows out of the strip under the film: the card's width, then the screen's.
		const side = lerp(EDGE, 0, wide);
		const foot = lerp(this.H - this.cardBottom, 0, wide);
		const top = lerp(this.restAt, this.openAt, p);
		st.transform = `translate3d(0,${top}px,0)`;
		const round = lerp(0, 22, wide);
		const under = lerp(22, 0, wide);
		st.clipPath = `inset(0 ${side}px ${parseFloat(st.height) - (this.H - top) + foot}px ${side}px round ${round}px ${round}px ${under}px ${under}px)`;
		st.visibility = p > 0 ? "" : "hidden";
		this.slide.style.transform = `translate3d(0,${-Math.max(0, s - this.R)}px,0)`;
		this.shade.style.opacity = 0.42 * p;
		const past = clamp((s - this.R - this.nameAt) / 16, 0, 1);
		this.top0.style.opacity = past;
		this.full.classList.toggle("past", past > 0.5);
	}

	film() {
		if (this.s > this.R * 0.5) {
			const v = this.cur.video;
			if (!v.paused) v.pause();
			return;
		}
		super.film();
	}

	/** Which row of photos a touch is on, if any. */
	galleryAt(at) {
		if (this.s < this.R - 1) return null;
		const row = this.panes[1].querySelector(".pics, .big");
		const a = this.app.getBoundingClientRect();
		const r = row.getBoundingClientRect();
		const y = at.y + a.top;
		if (y < Math.max(r.top, a.top + this.openAt) || y > r.bottom) return null;
		return row.classList.contains("big") ? { big: row } : { x: this.picX };
	}

	dragX(g, dx) {
		if (g.gallery?.big) {
			this.bigDx = dx;
			this.moveBig(g.gallery.big, dx);
		} else if (g.gallery) this.movePics(g.gallery.x + dx);
		else if (g.s < 2) {
			this.hx = dx;
			this.draw();
		}
	}

	restX(g, v) {
		if (g.gallery?.big) {
			const last = this.deck[this.at].photos.length - 1;
			const go = Math.abs(v) > 0.3 ? -Math.sign(v) : Math.abs(this.bigDx) > this.W * 0.4 ? -Math.sign(this.bigDx) : 0;
			this.bigAt = clamp(this.bigAt + go, 0, last);
			this.moveBig(g.gallery.big, 0, true);
		} else if (g.gallery || g.s < 2) super.restX(g, v);
		else this.rest(g, 0);
	}

	moveBig(row, dx, ease) {
		const strip = row.querySelector("div");
		strip.style.transition = ease ? "transform .28s cubic-bezier(.2,.8,.2,1)" : "none";
		strip.style.transform = `translate3d(${-this.bigAt * this.W + dx}px,0,0)`;
		row.querySelector("span").textContent = `${this.bigAt + 1} / ${PHOTO_COUNT[this.deck[this.at].id]}`;
	}

	/** The way up is most of the screen: a short pull is enough to mean it. */
	rest(g, v) {
		const { R, s } = this;
		if (s >= R || g.s > R + 2) super.rest(g, v);
		else if (g.s >= R - 2) v < -0.3 || R - s > 90 ? this.close(v) : this.open(v);
		else v > 0.3 || (s > 60 && v > -0.2) ? this.open(v) : this.close(v);
	}

	turn(step, v) {
		if (this.s < 2) super.turn(step, v);
	}

	tap(target) {
		const open = this.s >= this.R - 1;
		const act = target.closest?.("[data-act]")?.dataset.act;
		if (act === "shut" || (open && !target.closest?.(".fullsheet"))) this.close();
		else if (!open) super.tap(target);
	}

	async loop() {
		const wait = (ms) => new Promise((r) => setTimeout(r, ms));
		const say = (t) => this.opts.onStep?.(`say:${t}`);
		const swipe = async (by, ms, then) => {
			while (!this.dead && this.opts.asleep?.()) await wait(300);
			if (this.dead) return;
			const s0 = this.s;
			const y0 = by > 0 ? this.H * 0.78 : this.H * 0.42;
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
			say("往上滑：资料整个盖上来，片子停住");
			await wait(1700);
			await swipe(this.H * 0.4, 620, () => this.open(0.8));
			await wait(2200);
			say("往上翻");
			await swipe(this.H * 0.36, 480, () => this.coast(0.6));
			await wait(2200);
			say("往下拉：回到片子，从停住的地方接着放");
			await swipe(-Math.min(this.H * 0.4, this.s - this.R + 1), 420, () => this.spring("s", this.R, 0));
			await wait(500);
			await swipe(-this.H * 0.3, 520, () => this.close(-0.8));
			await wait(2200);
		}
	}
}
