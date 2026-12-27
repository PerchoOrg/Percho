/*
 * The page after a tour, to touch: the app's own captures for what does not
 * move, the live places (`data.js`) for what does. 390 x 844 as the phone has it.
 */
const B = "/demos/last-page-v6/";
const el = (html) => {
	const t = document.createElement("template");
	t.innerHTML = html.trim();
	return t.content.firstElementChild;
};
const WHICH = {
	"seven-oaks": { base: "seven-oaks", from: " from Seven Oaks", homes: "这里会打开 Seven Oaks 在售的 3 套房子", say: "这里会打开 Alpharetta 的 Explore 页" },
	alpharetta: { base: "alpharetta", from: "", homes: "这里会打开 Alpharetta 里面的小区", say: "这里会打开 Alpharetta 的 Explore 页" },
};
const google = (p) => `https://www.google.com/search?q=${encodeURIComponent([p.n, p.a].filter(Boolean).join(", "))}`;
const pic = (p) => p.i;

class Phone {
	/** `say(text)`: a line for what is not in the demo. */
	constructor(root, which, say) {
		this.say = say;
		this.w = WHICH[which];
		this.d = DATA[which];
		this.places = this.d.kinds.flatMap((k) => k.p);
		let i = 0;
		this.app = el(`<div class="ph"><img class="base" src="${B}${this.w.base}.jpg" alt="">
			<div class="white"></div><div class="list">${this.d.kinds
				.map((k) => `<h5>${k.l}</h5><div class="g3">${k.p.map((p) => `<div data-p="${i++}"><img src="${pic(p)}" alt="" loading="lazy"><b>${p.n}</b>${this.w.from ? `<small>${p.d}</small>` : ""}${p.h?.length ? `<small class="also">${p.h.join(", ")}</small>` : ""}</div>`).join("")}</div>`)
				.join("")}</div>
			<div class="hit" data-do="photos" style="left:31px;top:289px;width:164px;height:38px"></div>
			<div class="hit" data-do="map" style="left:195px;top:289px;width:164px;height:38px"></div>
			<div class="hit whole" data-do="whole" style="left:31px;top:338px;width:328px;height:300px"></div>
			<div class="hit" data-do="explore" style="left:27px;top:656px;width:163px;height:58px"></div>
			<div class="hit" data-do="homes" style="left:200px;top:656px;width:163px;height:58px"></div>
			<div class="full2"><img alt=""><div class="hit" data-do="back" style="left:6px;top:46px;width:64px;height:60px"></div></div>
			<div class="dim" data-do="away"></div><div class="sheet"></div></div>`);
		root.append(this.app);
		this.q = (s) => this.app.querySelector(s);
		this.app.addEventListener("click", (e) => this.tap(e));
		this.drag();
	}
	destroy() {
		this.app.remove();
	}
	tap(e) {
		const to = e.target.closest("[data-do],[data-p],[data-c]");
		if (this.pulled) return e.preventDefault();
		if (!to) return this.app.classList.contains("onmap") && this.pin(e);
		if (to.dataset.p) return this.open(this.places[to.dataset.p]);
		if (to.dataset.c) return this.say(`这里会打开 ${this.d.comm[to.dataset.c].n} 的页面`);
		this[to.dataset.do]?.();
	}
	photos() {
		this.app.classList.remove("tabmap");
		this.q(".base").src = `${B}${this.w.base}.jpg`;
	}
	map() {
		if (!this.w.from) return this.say("城市的地图和小区的一样用，去 Seven Oaks 那个试");
		this.app.classList.add("tabmap");
		this.q(".base").src = `${B}maptab.jpg`;
	}
	whole() {
		this.show("map");
		this.app.classList.add("onmap");
		this.say("点地图上的一张小照片");
	}
	show(img) {
		this.q(".full2 img").src = `${B}${img}.jpg`;
		this.q(".full2").classList.add("on");
	}
	back() {
		this.q(".full2").classList.remove("on");
		this.app.classList.remove("onmap");
	}
	explore() {
		if (!this.w.from) return this.say(this.w.say);
		this.show("explore");
	}
	homes() {
		this.say(this.w.homes);
	}
	/** The place whose photo on the whole map is nearest the tap; the capture's own frame. */
	pin(e) {
		const r = this.app.getBoundingClientRect();
		const k = 390 / r.width;
		const x = (e.clientX - r.left) * k;
		const y = (e.clientY - r.top) * k;
		const near = this.places.map((p) => ({ p, d: Math.hypot(...mapAt(p.at).map((v, n) => v - [x, y][n])) })).sort((a, b) => a.d - b.d)[0];
		if (near && near.d < 26) this.open(near.p);
	}
	open(p) {
		const near = p.c.filter(([s]) => this.d.comm[s]);
		this.q(".sheet").innerHTML = `<i class="grab"></i><div class="pl"><img src="${pic(p)}" alt=""><div><b>${p.n}</b><small>${[p.t, this.w.from ? `${p.d}${this.w.from}` : ""].filter(Boolean).join(" · ")}</small>${p.r ? `<small><svg viewBox="0 0 24 24" width="14" height="14"><path fill="#4F5B55" d="M12 2.500l2.900 6.300 6.900.800-5.100 4.700 1.400 6.800L12 17.700l-6.100 3.400 1.400-6.800L2.200 9.600l6.900-.8z"/></svg> ${p.r.toFixed(1)} on Google reviews</small>` : ""}${p.s ? `<p>${p.s}</p>` : ""}</div></div>
			${near.length ? `<h4>Communities near it</h4><small class="u">Median price · miles from ${p.n}</small><div class="rail">${near.map(([s, d]) => `<div data-c="${s}"><img src="${this.d.comm[s].i}" alt=""><b>${this.d.comm[s].n}</b><small>${this.d.comm[s].p ? `<i>${this.d.comm[s].p}</i> · ` : ""}${d}</small></div>`).join("")}</div>` : ""}
			<a class="go" target="_blank" rel="noopener" href="${google(p)}">Directions &amp; reviews on Google ↗</a>`;
		this.app.classList.add("up");
		this.say("往下拉，或者点上面暗的地方，就收回去");
	}
	away() {
		this.app.classList.remove("up");
	}
	drag() {
		const sh = this.q(".sheet");
		let at = null;
		sh.addEventListener("pointerdown", (e) => {
			at = { x: e.clientX, y: e.clientY, k: 390 / this.app.getBoundingClientRect().width };
		});
		const move = (e) => {
			if (!at) return;
			const dy = (e.clientY - at.y) * at.k;
			if (dy > 6 && dy > Math.abs(e.clientX - at.x)) sh.style.cssText = `transition:none;transform:translateY(${dy}px)`;
		};
		const end = (e) => {
			if (!at) return;
			const dy = (e.clientY - at.y) * at.k;
			const dx = Math.abs(e.clientX - at.x);
			at = null;
			sh.style.cssText = "";
			if (e.type === "pointerup" && dy > 60 && dy > dx) {
				this.pulled = true;
				setTimeout(() => (this.pulled = false), 80);
				this.away();
			}
		};
		addEventListener("pointermove", move);
		addEventListener("pointerup", end);
		addEventListener("pointercancel", end);
	}
}
// The whole map's capture: Seven Oaks' heart at (212, 400), the golf club's photo at (159, 379).
const merc = ([lat, lng]) => [lng, (-Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI];
const HOME = merc([34.078216, -84.191658]);
const PX = (() => {
	const g = DATA["seven-oaks"].kinds.flatMap((k) => k.p).find((p) => p.n === "The Golf Club of Georgia");
	return (159 - 212) / (merc(g.at)[0] - HOME[0]);
})();
const mapAt = (at) => {
	const m = merc(at);
	return [212 + (m[0] - HOME[0]) * PX, 400 + (m[1] - HOME[1]) * PX];
};
