/*
 * v1's phone (`/demos/last-page-v1/app.js`) with its place card made again.
 * Nothing Google has is copied; what is Google's is one line that goes there.
 *   1  the communities near the place, and what each costs
 *   2  the place among its kind near this community
 *   3  the line to Google and nothing else
 */
const NEW = "/demos/last-page-v2/";
const PIN_ALL = 6;
const OUT = svg('<path d="M9 6h9v9"/><path d="M18 6L6.500 17.500"/>', 2.1);

/** What Percho already says of a place in Windward's profile: an event on now, a school's standing. */
const OWN = {
	avalon: "Avalon on Ice, until Jan 18",
	"webb-bridge-middle-school": "#7 of 472 middle schools in Georgia",
	"alpharetta-high-school": "#31 of 443 high schools in Georgia",
	"lake-windward-elementary-school": "Two elementary schools serve Windward; the address decides",
};
const money = (t) => Number.parseFloat(t.slice(1)) * (t.endsWith("M") ? 1000 : 1);
const near = (p) => NEAR[p.id].map(([slug, mi]) => ({ slug, mi, ...COMM[slug] }));
const range = (l) => {
	const s = l.map((c) => c.price).sort((a, b) => money(a) - money(b));
	return `${s[0]} – ${s.at(-1)}`;
};
const sameKind = (p) => PLACE.kinds.find((k) => k.label === p.kind).places.map((x) => ({ ...x, mi: Number.parseFloat(x.distance) })).sort((a, b) => a.mi - b.mi);
const KIND = { errands: "grocery & errand stops", shop: "places to shop", eat: "places to eat", do: "things to do", outdoors: "parks & trails", schools: "schools" };
const kindWord = (p) => KIND[PLACE.kinds.find((k) => k.label === p.kind).key];
const googleUrl = (p) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}&query_place_id=${p.gid}`;
const google = (p) => `<a class="ft" target="_blank" rel="noopener" href="${googleUrl(p)}"><span>${p.rating ? `★ ${p.rating.toFixed(1)} · ` : ""}Reviews and hours on <b>Google Maps</b></span>${OUT}</a>`;
const brief = (p) => `<div class="row"><div class="ph"><img src="${BASE}p/${p.id}-1.webp" alt=""></div><div class="tx"><b>${p.name}</b><small>${p.type ?? p.kind} · ${p.distance} from ${NAME}</small><p>${p.summary}</p></div></div>`;

const drawn = MapView.prototype.draw;
/** The communities' prices stand on the map too, once the card is open. */
MapView.prototype.draw = function draw() {
	drawn.call(this);
	for (const { c, e } of this.tags ?? []) {
		const [x, y] = at(c);
		e.style.transform = `translate(${(x - this.c[0]) * this.k + this.w / 2}px,${(y - this.c[1]) * this.k + this.h / 2}px)`;
	}
};
MapView.prototype.tag = function tag(list) {
	for (const { e } of this.tags ?? []) e.remove();
	this.tags = list.map((c) => {
		const e = el(`<div class="tag" data-act="comm" data-id="${c.slug}"><span>${c.price}</span></div>`);
		this.el.append(e);
		return { c, e };
	});
};
MapView.prototype.only = function only(ids) {
	this.el.classList.toggle("only", !!ids);
	for (const { p, e } of this.pins) e.classList.toggle("keep", !!ids?.includes(p.id));
};

class PlacePhone extends Phone {
	fill(p) {
		const { place } = this.o;
		this.isOpen = false;
		this.pc.classList.remove("open");
		this.pc.style.display = p ? "" : "none";
		this.m.pick(p?.id);
		this.m.tag([]);
		this.m.only(null);
		if (!p) return this.m.fit([PLACE, ...ALL], [80, H - 40], 26);
		const foot =
			place === "1"
				? `<div class="ft" data-act="card"><span>Communities near it, ${range(near(p))}</span>${ICON.next}</div>`
				: place === "2"
					? `<div class="ft" data-act="card"><span>Compare ${sameKind(p).length} ${kindWord(p)} near ${NAME}</span>${ICON.next}</div>`
					: `<a class="ft" target="_blank" rel="noopener" href="${googleUrl(p)}"><span>Photos, reviews and hours on Google Maps</span>${OUT}</a>`;
		this.pc.innerHTML = rowHtml(p) + foot;
		this.pc.style.height = "";
		this.shut = this.pc.offsetHeight;
		this.pc.style.height = `${this.shut}px`;
		this.m.fit([PLACE, p], [76, H - this.shut - 16]);
	}

	open() {
		const p = byId(this.id);
		const { place } = this.o;
		if (place === "3") {
			window.open(googleUrl(p), "_blank", "noopener");
			return;
		}
		this.isOpen = true;
		let body = "";
		let show = [];
		if (place === "1") {
			const l = near(p).slice(0, PIN_ALL);
			body = `${OWN[p.id] ? `<div class="own">${OWN[p.id]}</div>` : ""}
				<div class="nr"><h5>Communities near it</h5><small>Median price · miles from ${p.name}</small></div>
				<div class="rail">${l.map((c) => `<div data-act="comm" data-id="${c.slug}"><img src="${NEW}c/${c.slug}.webp" alt=""><b>${c.name}</b><small><i>${c.price}</i> · ${c.mi < 0.1 ? "0.1" : c.mi.toFixed(1)} mi</small></div>`).join("")}</div>`;
			show = [p, ...l.slice(0, 4)];
			this.m.tag(l);
			this.m.only([p.id]);
			this.say("点一个小区，就去看它；往下拉收回去");
		} else {
			const l = sameKind(p);
			const top = Math.max(...l.map((x) => x.mi));
			body = `${OWN[p.id] ? `<div class="own">${OWN[p.id]}</div>` : ""}
				<div class="nr"><h5>${p.kind} near ${NAME}</h5><small>Nearest first</small></div>
				<div class="cmp">${l.map((x) => `<div class="${x.id === p.id ? "on" : ""}" data-act="same" data-id="${x.id}"><b>${x.name}</b><i style="width:${Math.max(8, (x.mi / top) * 100)}%"></i><em>${x.distance}</em></div>`).join("")}</div>`;
			show = [PLACE, ...l];
			this.m.only(l.map((x) => x.id));
			this.say("点别的一行，换一个看；往下拉收回去");
		}
		this.pc.innerHTML = `<div class="in" style="width:${W}px"><div class="grab" data-act="fold"></div>${brief(p)}${body}${google(p)}</div>`;
		this.pc.classList.add("open");
		const full = this.pc.querySelector(".in").offsetHeight;
		this.pc.style.height = `${full}px`;
		this.m.pick(p.id);
		this.m.fit(show, [66, H - full], 40);
	}

	tap(what, id) {
		if (this.pulled) return;
		if (what === "comm") this.say(`这里会打开 ${COMM[id].name} 的 Explore 页（demo 里没接）`);
		else if (what === "same") {
			this.id = id;
			this.open();
		} else super.tap(what, id);
	}

	opens() {
		return this.o.place !== "3";
	}
}
