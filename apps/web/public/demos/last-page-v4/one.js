/*
 * v3's phone with the place in ONE step: a tap on a photo shows what it is, the
 * communities near it and the two ways to Google, together.
 *   A  on the map, the card already open
 *   B  over the last page, a small map in the card; nothing to go back from
 * No rating anywhere, and no sentence that is only a rating.
 */
const RATED = /★|reviews\b/;
const said = (p) => (p.summary && !RATED.test(p.summary) ? `<p>${p.summary}</p>` : "");
const GO = "https://maps.apple.com/?daddr=";
const whole = (p, map = "") => `<div class="in" style="width:${W}px"><div class="grab" data-act="fold"></div>
	<div class="pl"><img src="${BASE}p/${p.id}-1.webp" alt=""><div><b>${p.name}</b><small>${p.type ?? p.kind} · ${p.distance} from ${NAME}</small>${said(p)}</div></div>
	<div class="nr"><h5>Communities near it</h5><small>Median price · miles from ${p.name}</small></div>
	<div class="rail">${near(p).map((c) => `<div data-act="comm" data-id="${c.slug}"><img src="${NEW}c/${c.slug}.webp" alt=""><b>${c.name}</b><small><i>${c.price}</i> · ${Math.max(0.1, c.mi).toFixed(1)} mi</small></div>`).join("")}</div>
	${map}<div class="two2"><a target="_blank" rel="noopener" href="${GO}${p.lat},${p.lng}&q=${encodeURIComponent(p.name)}">${ICON.go}Directions</a><a target="_blank" rel="noopener" href="${searchUrl(p)}">See on Google</a></div></div>`;

/** The place and the communities round it, prices and all, on a map. */
function markNear(m, p, room, pad) {
	const l = near(p).slice(0, PIN_ALL);
	m.tag(l);
	m.only([p.id]);
	m.pick(p.id);
	m.fit([p, ...l.slice(0, 4)], room, pad);
}

/** The map screen: its card holds everything too, and no rating. */
class OneTap extends FinalPhone {
	/** Folded: the place alone, so the map can be looked at; up again brings it back. */
	fill(p) {
		super.fill(p);
		if (!p) return;
		const row = this.pc.querySelector(".tx");
		row.querySelectorAll("small")[1]?.remove();
		if (!said(p)) row.querySelector("p")?.remove();
		this.pc.style.height = "";
		this.shut = this.pc.offsetHeight;
		this.pc.style.height = `${this.shut}px`;
	}
	open() {
		const p = byId(this.id);
		this.isOpen = true;
		this.pc.innerHTML = whole(p);
		this.pc.classList.add("open");
		const full = this.pc.querySelector(".in").offsetHeight;
		this.pc.style.height = `${full}px`;
		markNear(this.m, p, [66, H - full], 40);
		this.say("都在这一屏。往下拉看地图，左上角回去");
	}
	tap(what, id) {
		if (what === "pick" && !this.pulled && !this.m.el.classList.contains("drag")) {
			this.id = id;
			this.open();
		} else super.tap(what, id);
	}
}

class OnMap extends OneTap {
	map(id) {
		super.map(id);
		if (id) this.open();
	}
}

class OverPage extends OneTap {
	map(id) {
		if (!id) return super.map(id);
		this.id = id;
		const p = byId(id);
		if (!this.ov) {
			this.ov = el('<div class="ov"><div class="dk" data-act="away"></div><div class="sh"></div></div>');
			this.app.append(this.ov);
			this.drag();
		}
		this.ov.querySelector(".sh").innerHTML = whole(p, '<div class="mm" data-act="big"><em>Open map</em></div>');
		const box = this.ov.querySelector(".mm");
		const m = new MapView(box, 358, 158, ALL, true);
		markNear(m, p, [0, 158], 26);
		requestAnimationFrame(() => this.ov.classList.add("on"));
		if (this.o.still) this.ov.classList.add("on");
		this.o.onScreen?.("sheet");
	}
	open() {
		if (this.scr.classList.contains("on")) super.open();
	}
	away() {
		this.ov.classList.remove("on");
		this.o.onScreen?.("page");
	}
	tap(what, id) {
		if (this.pulled) return;
		if (what === "away" || (what === "fold" && this.ov?.classList.contains("on"))) return this.away();
		if (what === "big") {
			this.ov.classList.remove("on");
			super.map(this.id);
			return;
		}
		super.tap(what, id);
	}
	drag() {
		const sh = this.ov.querySelector(".sh");
		let y = null;
		sh.addEventListener("pointerdown", (e) => { y = e.clientY; });
		addEventListener("pointermove", (e) => {
			if (y === null) return;
			const d = Math.max(0, e.clientY - y);
			if (d > 4) Object.assign(sh.style, { transition: "none", transform: `translateY(${d}px)` });
		});
		const end = (e) => {
			if (y === null) return;
			const d = e.clientY - y;
			y = null;
			Object.assign(sh.style, { transition: "", transform: "" });
			if (e.type === "pointerup" && d > 60) {
				this.pulled = true;
				setTimeout(() => (this.pulled = false), 60);
				this.away();
			}
		};
		addEventListener("pointerup", end);
		addEventListener("pointercancel", end);
	}
}
