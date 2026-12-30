/*
 * v8: a swipe up brings ONE screen of answers, not the Explore page.
 *
 * The sheet is as tall as what it says and does not scroll: the facts, in a
 * line each; two rows the card's four figures do not answer (which schools,
 * how far to work); three ways on. The whole page is behind "More".
 *
 *   short: false  three facts a side, the two rows
 *   short: true   two facts a side, no rows
 *
 * On v7's `FullDemo` for the sheet's coming and going; the film under it
 * stops and goes on, as there.
 */
function glanceHtml(p, short) {
	const g = GLANCE[p.id];
	const n = short ? 2 : 3;
	const line = (f, w) =>
		`<div class="f ${w}" data-act="fact"><span>${f[0]}<small>${f[1]} <i>${f[2]}</i></small></span></div>`;
	return `<div class="gbody">
		<h5>GOOD TO KNOW</h5>${g.good.slice(0, n).map((f) => line(f, "")).join("")}
		<h5 class="w">TRADE-OFF</h5>${g.watch.slice(0, n).map((f) => line(f, "w")).join("")}
		<span class="all" data-act="page">All ${g.all} ›</span>
		${
			short
				? ""
				: `<div class="rows">
			<div class="row" data-act="none"><u>Schools</u><span>${g.schools.map((s) => `<i>${s}</i>`).join(" · ")}</span></div>
			<div class="row" data-act="none"><u>Drive</u><span>${g.drive.map(([to, min], i) => `${to} <b>${min}${i === 0 ? " min" : ""}</b>`).join(" · ")}</span></div>
		</div>`
		}
		<div class="go"><div data-act="none">Homes for sale</div><div data-act="none">Map</div><div data-act="none">Photos</div></div>
		<span class="more" data-act="page">More about ${p.name} ›</span>
	</div>`;
}

class GlanceDemo extends FullDemo {
	makeCard(p) {
		const c = super.makeCard(p);
		// The round Explore button, kept: it opens the same sheet.
		if (this.opts.button) {
			c.acts.append(
				el(`<div class="act" data-act="open"><i style="color:#181B18">${ICON.info}</i>Explore</div>`),
			);
		}
		return c;
	}

	settleDeck() {
		this.s = 0;
		HandleDemo.prototype.settleDeck.call(this);
		this.shade ??= el('<div class="shadeall"></div>');
		if (!this.shade.isConnected) this.app.append(this.shade);
		this.full?.remove();
		const p = this.deck[this.at];
		this.full = el(`<div class="fullsheet gl"><div class="top0"></div><div class="grab"></div>
			<div class="shut" data-act="shut">✕</div><div class="slide">${glanceHtml(p, this.opts.short)}</div></div>`);
		this.slide = this.full.querySelector(".slide");
		this.top0 = this.full.querySelector(".top0");
		this.nameAt = 1e9;
		this.app.append(this.full);
		this.full.style.left = "0";
		this.full.style.width = `${this.W}px`;
		this.panes = [null, this.slide.firstElementChild, null];
		this.fit();
		this.draw();
	}

	/** The sheet is as tall as what it says, to nine tenths of the screen. */
	fit() {
		const says = this.slide.firstElementChild.offsetHeight + (this.H < 720 ? 6 : 22);
		const tall = Math.min(says, this.H * 0.9);
		this.full.style.height = `${tall + 80}px`;
		this.openAt = this.H - tall;
		this.restAt = this.cardBottom - this.lip;
		this.R = this.restAt - this.openAt;
		this.max = this.R + Math.max(0, says - tall);
	}

	/** It opens as it was first drawn: no line unfolded. */
	open(v) {
		if (this.s < 1) {
			for (const f of this.full.querySelectorAll(".f.on")) f.classList.remove("on");
			this.fit();
		}
		super.open(v);
	}

	galleryAt() {
		return null;
	}

	tap(target) {
		const act = target.closest?.("[data-act]")?.dataset.act;
		const open = this.s >= this.R - 1;
		if (open && act === "fact") {
			// One line open at a time, in place: no second sheet.
			const line = target.closest(".f");
			const was = line.classList.contains("on");
			for (const f of this.full.querySelectorAll(".f.on")) f.classList.remove("on");
			if (!was) line.classList.add("on");
			this.fit();
			this.s = this.R;
			this.draw();
			this.opts.onStep?.("fact");
		} else if (open && act === "page") this.opts.onStep?.("page");
		else if (open && act === "none") return;
		else super.tap(target);
	}

	async loop() {
		const wait = (ms) => new Promise((r) => setTimeout(r, ms));
		const say = (t) => this.opts.onStep?.(`say:${t}`);
		const swipe = async (by, ms, then) => {
			while (!this.dead && this.opts.asleep?.()) await wait(300);
			if (this.dead) return;
			const s0 = this.s;
			const y0 = by > 0 ? this.H * 0.78 : this.H - this.openAt > 0 ? this.openAt + 30 : this.H * 0.4;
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
			say("往上滑：一屏要点，片子停住");
			await wait(2000);
			await swipe(this.H * 0.3, 560, () => this.open(0.8));
			await wait(4200);
			say("往下拉：回到片子，接着放");
			await swipe(-this.H * 0.3, 520, () => this.close(-0.8));
			await wait(1400);
			say("往左划：下一个地方");
			this.turn(1, -0.6);
			await wait(1600);
		}
	}
}
