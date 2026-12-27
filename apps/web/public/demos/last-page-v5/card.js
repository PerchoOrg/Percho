/*
 * v4's way B, slimmer: no second map, one way to Google, and a sentence that
 * says what the buyer can do there (`say.js`). A school has its state rank.
 */
const cardHtml = (p) => {
	const line = DO[p.id] || OWN[p.id] || "";
	return `<div class="in" style="width:${W}px"><div class="grab" data-act="fold"></div>
	<div class="pl"><img src="${BASE}p/${p.id}-1.webp" alt=""><div><b>${p.name}</b><small>${p.type ?? p.kind} · ${p.distance} from ${NAME}</small>${line ? `<p>${line}</p>` : ""}</div></div>
	<div class="nr"><h5>Communities near it</h5><small>Median price · miles from ${p.name}</small></div>
	<div class="rail">${near(p).map((c) => `<div data-act="comm" data-id="${c.slug}"><img src="${NEW}c/${c.slug}.webp" alt=""><b>${c.name}</b><small><i>${c.price}</i> · ${Math.max(0.1, c.mi).toFixed(1)} mi</small></div>`).join("")}</div>
	<div class="two2"><a target="_blank" rel="noopener" href="${searchUrl(p)}">Directions &amp; reviews on Google${OUT}</a></div></div>`;
};

class OneCard extends OverPage {
	map(id) {
		// The whole map is the Map tab's; there is none in the card.
		if (!id) return Phone.prototype.map.call(this, null);
		this.id = id;
		if (!this.ov) {
			this.ov = el('<div class="ov"><div class="dk" data-act="away"></div><div class="sh"></div></div>');
			this.app.append(this.ov);
			this.drag();
		}
		this.ov.querySelector(".sh").innerHTML = cardHtml(byId(id));
		requestAnimationFrame(() => this.ov.classList.add("on"));
		if (this.o.still) this.ov.classList.add("on");
		this.o.onScreen?.("sheet");
	}
	/** On the whole map a photo brings up the same card. */
	fill(p) {
		this.pc.style.display = "none";
		this.m.fit([PLACE, ...ALL], [80, H - 40], 26);
		if (p) this.map(p.id);
	}
	tap(what, id) {
		if (what === "pick" && !this.pulled && !this.m.el.classList.contains("drag")) return this.map(id);
		super.tap(what, id);
	}
}
