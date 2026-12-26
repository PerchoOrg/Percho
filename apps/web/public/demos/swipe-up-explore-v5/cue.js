/*
 * v5: v4's unfolding card with nothing written on the film. Three ways of
 * saying "there is more below" without a word, and the walk-through's last step.
 *
 *   cue "under"  a second card's edge under the card, as its neighbours' edges
 *                stand at its sides
 *   cue "bend"   the film's own progress line, bent up in its middle
 *   cue "move"   nothing to see; the page looks out until the buyer has once
 *                swiped it up
 */
const UNDER = 7; // how much of the lower card shows
const UNDER_IN = 16; // and how far in it stands from the card's sides

class CueDemo extends CardDemo {
	makeCard(p) {
		const c = super.makeCard(p);
		if (this.opts.cue === "bend") {
			c.lineBox.classList.add("bent");
			c.lineBox.innerHTML =
				'<svg fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path stroke="rgba(255,255,255,.5)"/><path stroke="#fff" pathLength="100"/></svg>';
			c.tracks = [...c.lineBox.querySelectorAll("path")];
		}
		if (this.opts.cue === "under") c.under = el('<div class="under"></div>');
		return c;
	}

	settleDeck() {
		for (const c of this.cards) if (c.under && !c.under.isConnected) this.feed.append(c.under);
		if (this.opts.teach && !this.lesson && !this.taught) {
			this.lesson = el(`<div class="teach"><div class="say"><i>↑</i><b>Swipe up for more</b>
				<p>Schools, the commute and what’s nearby.</p>
				<div><span><u></u><u></u><u></u></span><em data-act="skip">Skip</em></div></div><div class="dot"></div></div>`);
			this.app.append(this.lesson);
		}
		super.settleDeck();
	}

	draw() {
		super.draw();
		if (!this.panes) return;
		const p = clamp(this.s / this.R, 0, 1);
		for (const c of this.cards) {
			if (c.under) {
				const st = c.under.style;
				st.visibility = c.el.style.visibility;
				st.left = `${EDGE + UNDER_IN}px`;
				st.width = `${this.cardW - UNDER_IN * 2}px`;
				st.top = `${this.cardBottom - 34}px`;
				st.height = `${34 + UNDER * (1 - p)}px`;
				st.transform = c.el.style.transform;
				st.opacity = clamp(1 - p * 1.6, 0, 1);
			}
			if (c.tracks) {
				const w = this.cardW - 48;
				const m = w / 2;
				const h = 7.5 * (1 - p);
				const d = `M1.5 10H${m - 15}L${m} ${10 - h}L${m + 15} 10H${w - 1.5}`;
				for (const t of c.tracks) t.setAttribute("d", d);
			}
		}
		if (this.lesson) this.lesson.style.opacity = clamp(1 - p * 1.7, 0, 1);
	}

	film() {
		SheetDemo.prototype.film.call(this);
		const c = this.cur;
		if (c.tracks) c.tracks[1].setAttribute("stroke-dasharray", `${Number.parseFloat(c.line.style.width) || 0} 200`);
		if (this.opts.cue === "move") this.lookOut();
	}

	/** The page looks out, stays a moment and goes back; every few seconds until it has been opened once. */
	lookOut() {
		if (this.learned || this.held || this.moving || this.hx !== 0 || this.opts.asleep?.()) return;
		const now = performance.now();
		this.born ??= now;
		const t = ((now - this.born) % 6500) - 1600;
		if (t < 0 || t > 1500) {
			if (this.out) {
				this.out = false;
				this.s = 0;
				this.draw();
			}
			return;
		}
		if (!this.out && this.s !== 0) return;
		this.out = true;
		const k = t / 1500;
		const e = k < 0.3 ? k / 0.3 : k > 0.62 ? (1 - k) / 0.38 : 1;
		this.s = 54 * (e * e * (3 - 2 * e));
		this.draw();
	}

	open(v) {
		this.learned = true;
		super.open(v);
	}

	tap(target) {
		if (target.closest?.('[data-act="skip"]')) this.endLesson();
		else super.tap(target);
	}

	endLesson() {
		this.taught = true;
		this.lesson?.remove();
		this.lesson = null;
	}

	rest(g, v) {
		super.rest(g, v);
		if (this.learned && this.lesson) {
			setTimeout(() => this.endLesson(), 500);
			this.opts.onStep?.("taught");
		}
	}

	listen() {
		super.listen();
		const hold = (on) => () => {
			this.held = on;
			this.out = false;
			// The next look out is a while after the finger has gone.
			this.born = performance.now() + 2500;
		};
		this.app.addEventListener("pointerdown", hold(true));
		for (const end of ["pointerup", "pointercancel"]) this.app.addEventListener(end, hold(false));
	}
}
