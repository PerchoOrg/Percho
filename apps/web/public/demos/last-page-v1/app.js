/*
 * A working mock of two things on the feed card:
 *   page   where Explore and Homes are on the page after the film: now | a | b | c
 *   place  what a tap on a place's card does on the map:           now | 1 | 2 | 3
 * One `Phone` draws both, so a tap on a photo goes on to the map as it does in the app.
 */
const BASE = "/demos/last-page-v1/";
const el = (html) => {
	const t = document.createElement("template");
	t.innerHTML = html.trim();
	return t.content.firstElementChild;
};
const svg = (d, w = 1.9) =>
	`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
	mute: svg('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>'),
	heart: svg('<path d="M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0112 7.200a4.300 4.300 0 017.500 2.600C19.500 15.400 12 20 12 20z"/>'),
	share: svg('<path d="M20.500 3.500L10 14M20.500 3.500L14 20.500l-4-6.500-6.500-4z"/>'),
	back: svg('<path d="M14.500 5.500L8 12l6.500 6.500"/>', 2.2),
	next: svg('<path d="M9.500 5.500L16 12l-6.500 6.500"/>', 2.2),
	home: svg('<path d="M3.500 11L12 4l8.500 7"/><path d="M5.500 9.800V20h13V9.800"/><path d="M10 20v-5.500h4V20"/>'),
	info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11.200v5.300"/><circle cx="12" cy="7.900" r="1.250" fill="currentColor" stroke="none"/>'),
	play: svg('<circle cx="12" cy="12" r="9"/><path d="M10 8.500v7l5.500-3.500z" fill="currentColor"/>'),
	search: svg('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>'),
	chat: svg('<path d="M4 5h16v11H11l-4 3.500V16H4z"/>'),
	you: svg('<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.500"/><circle cx="8" cy="16" r="2.500"/>'),
	pin: svg('<path d="M12 21s7-6.300 7-11.500A7 7 0 005 9.500C5 14.700 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.300"/>'),
	go: svg('<path d="M20.500 3.500L3.500 10.500l7 3 3 7z"/>'),
	star: svg('<path d="M12 4l2.500 5.200 5.700.8-4.100 4 1 5.600L12 16.900 6.900 19.600l1-5.600-4.100-4 5.700-.8z"/>'),
};
const HEART =
	'<svg class="hrt" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.500" fill="#fff" stroke="#E5484D" stroke-width="1.200"/><path fill="#E5484D" d="M12 17.800C11.300 17.200 6 14 6 10.200 6 8.200 7.500 6.800 9.300 6.800c1.100 0 2.100.6 2.700 1.500.6-.9 1.600-1.500 2.700-1.500 1.800 0 3.300 1.400 3.300 3.400 0 3.800-5.300 7-6 7.600z"/></svg>';
const NAME = PLACE.name;
const ALL = PLACE.kinds.flatMap((k) => k.places.map((p) => ({ ...p, kind: k.label })));
const byId = (id) => ALL.find((p) => p.id === id);

// ── the card ────────────────────────────────────────────────────────────

const act = (cls) => `<div class="acts ${cls}">
	<div class="act" data-act="homes"><i>${ICON.home}</i>Homes</div>
	<div class="act" data-act="explore"><i>${ICON.info}</i>Explore</div></div>`;
const ways = (first) => `<div class="ways">
	<div class="way p" data-act="explore">${ICON.info}<span>${first}<br>${NAME}</span></div>
	<div class="way" data-act="homes">${ICON.home}<span>Homes for sale<br>in ${NAME}</span></div></div>`;
const seg = (m) => `<div class="seg"><span data-act="photos" class="${m === "photos" ? "on" : ""}">Highlights</span><span data-act="mapside" class="${m === "map" ? "on" : ""}">Map</span></div>`;
const tile = (p) => `<div data-act="place" data-id="${p.id}"><img src="${BASE}t/${p.id}.webp" alt=""><b>${p.name}</b><small>${p.distance}</small></div>`;
const kindHtml = (k) => `<div class="kd"><h5>${k.label}</h5><div class="g3">${k.places.map(tile).join("")}</div></div>`;
const mapSide = `<div class="mini" data-act="map"></div>${ALL.map(
	(p) => `<div class="lr" data-act="place" data-id="${p.id}"><img src="${BASE}t/${p.id}.webp" alt=""><div><b>${p.name}</b><small>${p.kind} · ${p.distance}</small></div></div>`,
).join("")}`;
const list = (m) => (m === "map" ? mapSide : PLACE.kinds.map(kindHtml).join(""));
const pageTop = `<img class="pic" src="${BASE}cover.jpg" alt=""><div class="fadep"></div><div class="again" data-act="again">↺ Watch again</div>`;

function pageHtml(way, mode, kind) {
	if (way === "now")
		return `<div class="pg">${pageTop}<div class="head">${ways("More about")}${seg(mode)}</div><div class="body">${list(mode)}</div></div>`;
	if (way === "a")
		return `<div class="pg a">${pageTop}<div class="head">${seg(mode)}</div><div class="body">${list(mode)}</div><div class="foot">${ways("Explore")}</div></div>`;
	if (way === "b")
		return `<div class="pg b">${pageTop}<div class="head">${seg(mode)}</div><div class="body">${list(mode)}</div>${act("green")}</div>`;
	const k = PLACE.kinds.find((x) => x.key === kind);
	if (k)
		return `<div class="pg c">${pageTop.replace(/<div class="again.*$/, "")}<div class="again up" data-act="overview">${ICON.back}${k.label}</div><div class="body in">${`<div class="g3">${k.places.map(tile).join("")}</div>`}</div><div class="foot">${ways("Explore")}</div></div>`;
	return `<div class="pg c">${pageTop}<div class="head">
		<div class="big p" data-act="explore">${ICON.info}<div><b>Explore ${NAME}</b><small>Schools, safety, costs, what to know</small></div></div>
		<div class="big" data-act="homes">${ICON.home}<div><b>Homes for sale</b><small>What is on the market in ${NAME}</small></div></div></div>
		<div class="over"><h5>Highlights<em data-act="map">Map ›</em></h5><div class="g3">${PLACE.kinds
			.map((x) => `<div data-act="kind" data-id="${x.key}"><img src="${BASE}t/${x.places[0].id}.webp" alt=""><b>${x.label}</b><small>${x.places.length} places</small></div>`)
			.join("")}</div></div></div>`;
}

// ── a place ─────────────────────────────────────────────────────────────

const meta = (p) => `<small>${p.type ?? p.kind} · ${p.distance} from ${NAME}</small>${p.rating ? `<small>★ ${p.rating.toFixed(1)} on Google reviews</small>` : ""}`;
const also = (p) => (p.alsoHere?.length ? `<small>Also here: ${p.alsoHere.join(", ")}</small>` : "");
const shot = (p, s) => `<div><img src="${BASE}p/${p.id}-${s.n}.webp" alt=""><i class="crd">Google Photo: ${s.by}</i></div>`;
const buttons = (p) => `<div class="bts">
	<a class="p" target="_blank" rel="noopener" href="https://maps.apple.com/?daddr=${p.lat},${p.lng}&q=${encodeURIComponent(p.name)}">${ICON.go}Directions</a>
	<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}&query_place_id=${p.gid}">${ICON.star}Reviews &amp; hours</a></div>`;
const rowHtml = (p, tail = "", badge = "") => `<div class="row" data-act="card"><div class="ph"><img src="${BASE}p/${p.id}-1.webp" alt="">${badge}</div>
	<div class="tx"><b>${p.name}</b>${meta(p)}<p>${p.summary}</p>${also(p)}</div>${tail}</div>`;
const detail = (p) => `<h4>${p.name}</h4>${meta(p)}<p>${p.summary}</p>${also(p)}
	<div class="adr">${ICON.pin}${p.address}</div>${buttons(p)}`;
const chev = `<div class="chev">${ICON.next}</div>`;

// ── the map ─────────────────────────────────────────────────────────────

const N = 256 * 2 ** MAP.z;
const at = ({ lat, lng }) => [
	((lng + 180) / 360) * N - MAP.x0,
	((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * N - MAP.y0,
];

class MapView {
	/** `room`: what of the picture is not under a title or a card, [top, bottom]. */
	constructor(root, w, h, places, still) {
		Object.assign(this, { w, h });
		this.el = el(`<div class="map"><img class="im" width="${MAP.w}" height="${MAP.h}" src="${BASE}map.webp" alt=""><svg class="dash"><line stroke="#0E4534" stroke-width="2" stroke-dasharray="6 5"/></svg>${HEART}<div class="osm">© OpenStreetMap</div></div>`);
		this.pins = places.map((p) => {
			const e = el(`<div class="pin" data-act="pick" data-id="${p.id}" style="background-image:url(${BASE}t/${p.id}.webp)"></div>`);
			this.el.append(e);
			return { p, e };
		});
		root.append(this.el);
		this.c = [0, 0];
		this.k = 1;
		if (!still) this.listen();
	}
	fit(points, [top, bottom], pad = 46) {
		// Below this the picture is under the card, and may end there.
		this.foot = bottom < this.h - 60 ? bottom : this.h;
		const xy = points.map(at);
		const xs = xy.map((v) => v[0]);
		const ys = xy.map((v) => v[1]);
		const x = [Math.min(...xs), Math.max(...xs)];
		const y = [Math.min(...ys), Math.max(...ys)];
		const room = bottom - top;
		this.k = Math.min(1.15, (this.w - pad * 2) / Math.max(1, x[1] - x[0]), (room - pad * 2) / Math.max(1, y[1] - y[0]));
		this.k = Math.max(this.h > 400 ? this.h / MAP.h : 0.2, this.k);
		this.c = [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2 + (this.h / 2 - (top + bottom) / 2) / this.k];
		this.draw();
	}
	pick(id) {
		this.on = id;
		for (const { p, e } of this.pins) e.classList.toggle("on", p.id === id);
	}
	draw() {
		const { w, h, k } = this;
		// The picture's own edges stop a pan, where it is large enough to.
		const keep = (v, lo, hi) => (lo > hi ? v : Math.min(Math.max(v, lo), hi));
		const c = (this.c = [
			keep(this.c[0], w / 2 / k, MAP.w - w / 2 / k),
			keep(this.c[1], h / 2 / k, MAP.h - (this.foot - h / 2) / k),
		]);
		const to = ([x, y]) => [(x - c[0]) * k + w / 2, (y - c[1]) * k + h / 2];
		const [ix, iy] = to([0, 0]);
		this.el.querySelector(".im").style.transform = `translate(${ix}px,${iy}px) scale(${k})`;
		const home = to(at(PLACE));
		this.el.querySelector(".hrt").style.transform = `translate(${home[0]}px,${home[1]}px)`;
		for (const { p, e } of this.pins) {
			const [x, y] = to(at(p));
			e.style.transform = `translate(${x}px,${y}px)`;
		}
		const l = this.el.querySelector("line");
		const on = this.pins.find(({ p }) => p.id === this.on);
		const end = on ? to(at(on.p)) : home;
		for (const [a, v] of [["x1", home[0]], ["y1", home[1]], ["x2", end[0]], ["y2", end[1]]]) l.setAttribute(a, v);
	}
	listen() {
		let from = null;
		this.el.addEventListener("pointerdown", (e) => {
			from = { x: e.clientX, y: e.clientY, c: [...this.c], s: this.el.getBoundingClientRect().width / this.w };
		});
		addEventListener("pointermove", (e) => {
			if (!from) return;
			const dx = (e.clientX - from.x) / from.s;
			const dy = (e.clientY - from.y) / from.s;
			if (Math.hypot(dx, dy) < 6) return;
			this.el.classList.add("drag");
			this.c = [from.c[0] - dx / this.k, from.c[1] - dy / this.k];
			this.draw();
		});
		for (const n of ["pointerup", "pointercancel"])
			addEventListener(n, () => {
				from = null;
				setTimeout(() => this.el.classList.remove("drag"), 0);
			});
	}
}

// ── the phone ───────────────────────────────────────────────────────────

const W = 390;
const H = 752;

class Phone {
	/**
	 * @param root  an element; the phone is 390 x 752 inside it
	 * @param o     page, place; start "film" | "page" | "map" | "open"; id: the place;
	 *              still: a picture, no touch; onScreen(name); say(text)
	 */
	constructor(root, o) {
		this.o = { id: "webb-bridge-park", ...o };
		this.mode = "photos";
		this.kind = null;
		this.app = el(`<div class="app ${o.still ? "still" : ""}">
			<div class="blk"><div class="nm"><span class="kind">Community</span><b>${NAME}</b></div><div class="wh">Alpharetta, GA</div>
				<div class="fg"><div><b>$900K</b>median price</div><i></i><div><b>1996</b>year built</div><i></i><div><b>$80/mo</b>HOA fee</div><i></i><div><b>Top-rated</b>schools</div></div></div>
			<div class="card"><video playsinline webkit-playsinline muted preload="${o.still ? "none" : "auto"}" poster="${BASE}end.jpg" ${o.still ? "" : `src="${BASE}end.mp4"`}></video>
				<div class="shade"></div><div class="pill">${NAME} Lake</div>
				<div class="discs"><div class="disc snd">${ICON.mute}</div><div class="disc">${ICON.heart}</div><div class="disc">${ICON.share}</div></div>
				${act("film")}<div class="sub">down to the water’s edge</div><div class="line"><b></b></div></div>
			<div class="tabs"><div class="on">${ICON.play}Feed</div><div>${ICON.search}Search</div><div>${ICON.heart}Saved</div><div>${ICON.chat}Messages</div><div>${ICON.you}You</div></div>
			<div class="scr"></div><div class="fp"></div><div class="vw"></div></div>`);
		root.append(this.app);
		const q = (c) => this.app.querySelector(c);
		this.card = q(".card");
		this.video = q("video");
		this.scr = q(".scr");
		this.fp = q(".fp");
		this.vw = q(".vw");
		if (!o.still) {
			this.app.addEventListener("click", (e) => {
				const t = e.target.closest("[data-act]");
				if (t) this.tap(t.dataset.act, t.dataset.id);
			});
			this.pulls();
		}
		if (o.start === "film") this.film();
		else this.page();
		if (o.start === "map" || o.start === "open") this.map(this.o.id);
		if (o.start === "open") this.open();
	}

	destroy() {
		clearTimeout(this.timer);
		this.video.pause();
		this.app.remove();
	}
	say(t) {
		this.o.say?.(t);
	}
	/** Another drawing of the same screen, where the buyer is. */
	set(page, place) {
		Object.assign(this.o, { page, place });
		this.app.classList.add("quick");
		this.kind = null;
		const onMap = this.scr.classList.contains("on");
		if (this.card.querySelector(".pg")) this.page();
		if (onMap) this.map(this.id);
		setTimeout(() => this.app.classList.remove("quick"), 50);
	}

	film() {
		this.o.onScreen?.("film");
		this.card.querySelector(".pg")?.remove();
		this.card.classList.remove("ended");
		const line = this.card.querySelector(".line b");
		line.style.cssText = "width:88%;transition:none";
		requestAnimationFrame(() => requestAnimationFrame(() => (line.style.cssText = "width:100%;transition:width 3.2s linear")));
		this.video.currentTime = 0;
		this.video.play().catch(() => {});
		clearTimeout(this.timer);
		this.timer = setTimeout(() => this.page(), 3300);
	}

	page() {
		clearTimeout(this.timer);
		this.video.pause();
		this.card.querySelector(".pg")?.remove();
		this.card.classList.add("ended");
		const pg = el(pageHtml(this.o.page, this.mode, this.kind));
		this.card.insertBefore(pg, this.card.querySelector(".discs"));
		const mini = pg.querySelector(".mini");
		if (mini) {
			const m = new MapView(mini, mini.clientWidth, 300, ALL, true);
			m.fit([PLACE, ...ALL], [0, 300], 24);
			mini.append(el('<div class="hintp">Tap to open the map</div>'));
		}
		this.o.onScreen?.("page");
	}

	map(id) {
		this.id = id;
		const p = id ? byId(id) : null;
		this.isOpen = false;
		this.fp.classList.remove("on");
		this.vw.classList.remove("on");
		this.scr.innerHTML = `<div class="bk" data-act="close">${ICON.back}</div><div class="ttl">Around ${NAME}</div>`;
		this.m = new MapView(this.scr, W, H, ALL, this.o.still);
		this.scr.append(el('<div class="pc"></div>'));
		this.pc = this.scr.querySelector(".pc");
		this.fill(p);
		this.scr.classList.add("on");
		this.o.onScreen?.("map", !!p);
	}
	/** The card at the map's foot, for a place or for none. */
	fill(p) {
		this.isOpen = false;
		this.pc.classList.remove("open");
		this.pc.style.display = p ? "" : "none";
		this.m.pick(p?.id);
		if (!p) return this.m.fit([PLACE, ...ALL], [80, H - 40], 26);
		const { place } = this.o;
		const more = p.shots.length > 1 ? `<em>${p.shots.length} photos</em>` : "";
		this.pc.innerHTML = place === "3" ? rowHtml(p, "", more) + buttons(p) : rowHtml(p, place === "now" ? "" : chev);
		this.pc.style.height = "";
		this.shut = this.pc.offsetHeight;
		this.pc.style.height = `${this.shut}px`;
		this.m.fit([PLACE, p], [76, H - this.shut - 16]);
	}

	shutCard() {
		this.fill(byId(this.id));
		this.o.onScreen?.("map");
	}

	/** What a tap on the card does: the question the second half of the page asks. */
	open() {
		const p = byId(this.id);
		const { place } = this.o;
		if (place === "now") return this.say("现在就是这样：点这张卡没有反应");
		if (place === "1") {
			this.isOpen = true;
			this.pc.innerHTML = `<div class="in"><div class="grab" data-act="fold"></div><div class="strip">${p.shots.map((s) => shot(p, s)).join("")}</div><div class="det">${detail(p)}</div></div>`;
			this.pc.classList.add("open");
			const h = this.pc.querySelector(".in").offsetHeight;
			// The words are laid out at the card's full width, before it has grown to it.
			this.pc.querySelector(".in").style.width = `${W}px`;
			const full = this.pc.querySelector(".in").offsetHeight || h;
			this.pc.style.height = `${full}px`;
			this.m.fit([PLACE, p], [62, H - full], 34);
			this.say("往下拉，或者点一下地图，就收回去");
		}
		if (place === "2") {
			const near = PLACE.kinds.find((k) => k.label === p.kind).places.filter((x) => x.id !== p.id).slice(0, 3);
			this.fp.innerHTML = `<div class="bk" data-act="unpage">${ICON.back}</div><div class="hero">${p.shots.map((s) => shot(p, s)).join("")}</div>
				${p.shots.length > 1 ? `<div class="cnt">${p.shots.length} photos</div>` : ""}
				<div class="det">${detail(p)}<div class="mini"></div><h5>${p.kind} · more near ${NAME}</h5><div class="g3">${near.map(tile).join("").replaceAll('data-act="place"', 'data-act="other"')}</div></div>`;
			this.fp.scrollTop = 0;
			const mini = this.fp.querySelector(".mini");
			const m = new MapView(mini, 358, 190, [p], true);
			m.pick(p.id);
			m.fit([PLACE, p], [0, 190], 28);
			this.fp.classList.add("on");
			this.say("左上角返回，回到地图");
		}
		if (place === "3") {
			this.vw.innerHTML = `<div class="x" data-act="unview">×</div><div class="hero">${p.shots.map((s) => shot(p, s)).join("")}</div><p>${p.name}</p>`;
			this.vw.classList.add("on");
			this.say(p.shots.length > 1 ? "左右滑看照片，右上角关掉" : "这个地点只有一张照片，右上角关掉");
		}
	}

	tap(what, id) {
		if (this.pulled) return;
		if (what === "again") this.film();
		if (what === "photos" || what === "mapside") {
			this.mode = what === "photos" ? "photos" : "map";
			this.page();
		}
		if (what === "kind") {
			this.kind = id;
			this.page();
		}
		if (what === "overview") {
			this.kind = null;
			this.page();
		}
		if (what === "explore") this.say(`这里会打开 ${NAME} 的 Explore 页（demo 里没接）`);
		if (what === "homes") this.say(`这里会打开 ${NAME} 在售的房子（demo 里没接）`);
		if (what === "place") this.map(id);
		if (what === "map") this.map(null);
		if (what === "close") {
			this.scr.classList.remove("on");
			this.o.onScreen?.("page");
		}
		if (what === "card") this.open();
		if (what === "fold") this.shutCard();
		if (what === "pick" && !this.m.el.classList.contains("drag")) {
			this.id = id;
			this.fill(byId(id));
			this.o.onScreen?.("map");
		}
		if (what === "unpage") {
			this.fp.classList.remove("on");
			this.o.onScreen?.("map");
		}
		if (what === "other") {
			this.id = id;
			this.fill(byId(id));
			this.open();
		}
		if (what === "unview") {
			this.vw.classList.remove("on");
			this.o.onScreen?.("map");
		}
	}

	/** Whether the card opens where it stands. */
	opens() {
		return this.o.place === "1";
	}

	/** Way 1's card follows a pull: up opens it, down folds it; the map folds it too. */
	pulls() {
		let y0 = null;
		this.scr.addEventListener("pointerdown", (e) => {
			this.pulled = false;
			if (!this.opens()) return;
			y0 = e.target.closest(".pc") ? e.clientY : null;
		});
		const end = (e) => {
			if (y0 === null) return;
			const d = e.clientY - y0;
			y0 = null;
			if (Math.abs(d) < 28) return;
			if (d < 0 !== this.isOpen) {
				this.pulled = true;
				setTimeout(() => (this.pulled = false), 60);
				if (d < 0) this.open();
				else this.shutCard();
			}
		};
		addEventListener("pointerup", end);
		addEventListener("pointercancel", () => (y0 = null));
		this.scr.addEventListener("click", (e) => {
			if (this.isOpen && e.target.closest(".map") && !e.target.closest(".pin") && !this.m.el.classList.contains("drag")) this.shutCard();
		});
	}
}
