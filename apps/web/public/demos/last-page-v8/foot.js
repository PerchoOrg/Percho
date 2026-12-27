/*
 * The foot of the shut card on the map, five ways. The map is the app's own
 * capture without its card; the card is drawn over it at the app's sizes, with
 * the live places (v6's `data.js`). Opened, it is v7's capture.
 */
const V6 = DATA["seven-oaks"];
const PLACES = V6.kinds.flatMap((k) => k.p);
const SHOWN = {
	"life-time": { i: 19, map: "life-time" },
	"h-mart": { i: 1, map: "h-mart" },
};
const el = (html) => {
	const t = document.createElement("template");
	t.innerHTML = html.trim();
	return t.content.firstElementChild;
};
const nearOf = (p) => p.c.map(([slug, d]) => ({ slug, d, ...V6.comm[slug] }));
const dollars = (t) => Number.parseFloat(t.slice(1)) * (t.endsWith("M") ? 1000 : 1);
const span = (l) => {
	const s = l.map((c) => c.p).filter(Boolean).sort((a, b) => dollars(a) - dollars(b));
	return `${s[0]} – ${s.at(-1)}`;
};
const UP = '<svg class="up" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>';
const googleOf = (p) => `https://www.google.com/search?q=${encodeURIComponent([p.n, p.a].filter(Boolean).join(", "))}`;

const FOOT = {
	now: (l) => `<div class="ft line"><span>Communities near it, ${span(l)}</span><em>›</em></div>`,
	a: (l) => `<div class="ft faces"><i>${l.slice(0, 3).map((c) => `<img src="${c.i}" alt="">`).join("")}</i><span>${l.length} communities near it</span>${UP}</div>`,
	b: (l, p) => `<div class="ft two"><span class="b1">Communities near it</span><a class="b2" target="_blank" rel="noopener" href="${googleOf(p)}">Google ↗</a></div>`,
	c: () => "",
	d: (l) => `<div class="ft chips">${l.map((c) => `<span data-c="${c.n}">${c.n}<b>${c.p ?? ""}</b></span>`).join("")}</div>`,
	e: (l) => `<div class="ft peek">${l.map((c) => `<span data-c="${c.n}"><img src="${c.i}" alt=""><b>${c.p ?? c.n}</b></span>`).join("")}</div>`,
};

/** One screen, 390 x 844, with the card's foot drawn `way`. */
function screen(which, way) {
	const { i, map } = SHOWN[which];
	const p = PLACES[i];
	const near = nearOf(p);
	return el(`<div class="scr2 w-${way}"><img class="bg" src="/demos/last-page-v8/${map}.webp" alt="">
		<div class="cd" data-do="more">${way === "c" ? '<i class="grab2"></i>' : ""}<div class="rw"><img src="${p.i}" alt=""><div><b>${p.n}</b><small>${p.t} · ${p.d} from Seven Oaks</small><small>★ ${p.r.toFixed(1)} on Google reviews</small><p>${p.s}</p></div>${way === "c" ? `<u>${UP}</u>` : ""}</div>${FOOT[way](near, p)}</div>
		<img class="opn" data-do="fold" src="/demos/last-page-v7/p/o${String(i).padStart(2, "0")}.webp" alt=""></div>`);
}
