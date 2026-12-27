/*
 * v6's phone with the way he asked for: a photo goes to the map, the place
 * beside the community with one sentence at the foot; its card opens on the
 * communities near it and Google. Each place's two screens are the app's own
 * captures (`p/m` the map, `p/o` opened); the list is the live places (v6's `data.js`).
 */
const B6 = "/demos/last-page-v6/";
const B7 = "/demos/last-page-v7/";
const el = (html) => {
	const t = document.createElement("template");
	t.innerHTML = html.trim();
	return t.content.firstElementChild;
};
const google = (p) => `https://www.google.com/search?q=${encodeURIComponent([p.n, p.a].filter(Boolean).join(", "))}`;
const at = (l, t, w, h) => `style="left:${l}px;top:${t}px;width:${w}px;height:${h}px"`;
const nn = (i) => String(i).padStart(2, "0");

class Phone {
	/** `say(text)`: the line over the phone. */
	constructor(root, say) {
		this.say = say;
		this.d = DATA["seven-oaks"];
		this.places = this.d.kinds.flatMap((k) => k.p);
		let i = 0;
		this.app = el(`<div class="ph"><img class="base" src="${B6}seven-oaks.jpg" alt="">
			<div class="white"></div><div class="list">${this.d.kinds
				.map((k) => `<h5>${k.l}</h5><div class="g3">${k.p.map((p) => `<div data-p="${i++}"><img src="${p.i}" alt="" loading="lazy"><b>${p.n}</b><small>${p.d}</small>${p.h?.length ? `<small class="also">${p.h.join(", ")}</small>` : ""}</div>`).join("")}</div>`)
				.join("")}</div>
			<div class="hit" data-do="photos" ${at(31, 289, 164, 38)}></div>
			<div class="hit" data-do="map" ${at(195, 289, 164, 38)}></div>
			<div class="hit whole" data-do="whole" ${at(31, 338, 328, 300)}></div>
			<div class="hit" data-do="explore" ${at(27, 656, 163, 58)}></div>
			<div class="hit" data-do="homes" ${at(200, 656, 163, 58)}></div>
			<div class="full2"><img class="sh" alt=""><img class="op" alt="">
				<div class="hit card1" data-do="more" ${at(16, 606, 358, 190)}></div>
				<div class="hit fold1" data-do="fold" ${at(0, 143, 390, 400)}></div>
				<div class="rl"></div><a class="hit goo" target="_blank" rel="noopener" ${at(16, 746, 358, 54)}></a>
				<div class="hit" data-do="back" ${at(6, 46, 64, 60)}></div></div></div>`);
		root.append(this.app);
		this.q = (s) => this.app.querySelector(s);
		this.full = this.q(".full2");
		this.app.addEventListener("click", (e) => {
			const to = e.target.closest("[data-do],[data-p],[data-c],a");
			if (this.pulled) return e.preventDefault();
			if (!to || to.matches("a")) return;
			if (to.dataset.p) return this.open(Number(to.dataset.p));
			if (to.dataset.c) return this.say(`这里会打开 ${this.d.comm[to.dataset.c].n} 的页面`);
			this[to.dataset.do]();
		});
		this.pull();
	}
	destroy() {
		this.app.remove();
	}
	/** One of the app's screens slid in over the page. */
	show(src) {
		this.q(".sh").src = src;
		this.full.classList.remove("opened", "place");
		this.full.classList.add("on");
	}
	open(i) {
		const p = this.places[i];
		this.show(`${B7}p/m${nn(i)}.webp`);
		this.q(".op").src = `${B7}p/o${nn(i)}.webp`;
		this.full.classList.add("place");
		this.q(".goo").href = google(p);
		this.q(".rl").innerHTML = p.c.slice(0, 3).map(([s], n) => `<div class="hit" data-c="${s}" ${at(16 + n * 136, 596, 128, 140)}></div>`).join("");
		this.say("红心是小区，圆照片是这个地点。点底下那张卡");
	}
	more() {
		this.full.classList.add("opened");
		this.say("附近的小区、Google 都在这。往下拉收回去，左上角返回");
	}
	fold() {
		if (!this.full.classList.contains("opened")) return;
		this.full.classList.remove("opened");
		this.say("点底下那张卡，再打开");
	}
	back() {
		this.full.classList.remove("on");
		this.say("上下滑照片，点一张");
	}
	photos() {
		this.app.classList.remove("tabmap");
		this.q(".base").src = `${B6}seven-oaks.jpg`;
	}
	map() {
		this.app.classList.add("tabmap");
		this.q(".base").src = `${B6}maptab.jpg`;
	}
	whole() {
		this.show(`${B6}map.jpg`);
		this.say("大地图上点一个地点，底下出来的是同一张卡（demo 里没接，走照片那条路）");
	}
	explore() {
		this.show(`${B6}explore.jpg`);
		this.say("Explore 页，左上角返回");
	}
	homes() {
		this.say("这里会打开 Seven Oaks 在售的 3 套房子");
	}
	/** Up opens the card, down folds it. */
	pull() {
		let from = null;
		this.full.addEventListener("pointerdown", (e) => {
			from = { x: e.clientX, y: e.clientY };
		});
		const end = (e) => {
			if (!from) return;
			const dy = e.clientY - from.y;
			const dx = Math.abs(e.clientX - from.x);
			from = null;
			if (!this.full.classList.contains("place") || Math.abs(dy) < 34 || Math.abs(dy) < dx) return;
			this.pulled = true;
			setTimeout(() => (this.pulled = false), 80);
			dy < 0 ? this.more() : this.fold();
		};
		addEventListener("pointerup", end);
	}
}
