/*
 * v9: the swipe up brings the Explore page itself (v7's sheet), with the
 * owner's notes of 2026-12-29 drawn: Facts two columns and "All"; the middle
 * redrawn; You may also like, Tools, Reviews kept; Sources and "Something
 * wrong" on one line.
 *
 *   mid "rows"   five named blocks, open: what each holds is on the page
 *   mid "tiles"  the grid kept, six tiles, named and worded the same way
 */
const GREEN = "#0E4534";
const PARTS = ["#0E4534", "#6E9C8A", "#C9A227"];

function factsHtml(g, all) {
	const n = all ? 99 : 2;
	return `<div class="facts ${all ? "all" : ""}"><header>Facts<em data-act="all">${all ? "Less" : `All ${g.good.length + g.watch.length} ›`}</em></header>
		<div class="halves"><div><h4>GOOD TO KNOW</h4>${g.good.slice(0, n).map((t) => `<p>${t}</p>`).join("")}</div>
		<div><h4>TRADE-OFF</h4>${g.watch.slice(0, n).map((t) => `<p>${t}</p>`).join("")}</div></div></div>`;
}

function rowsHtml(g) {
	const longest = Math.max(...g.drive.map((d) => d[2] ?? d[1]));
	return `
	<div class="blk2"><h3>What it costs</h3>
		<div class="amt">${g.price.mid}<small>median sale · ${g.price.n} sales in two years</small></div>
		<div class="span"><i style="left:${g.price.at * 100}%"></i></div>
		<div class="ends"><span>${g.price.lo}</span><span>${g.price.hi}</span></div>
		<div class="amt" style="margin-top:12px">≈ $${g.month.total.toLocaleString("en-US")}<small>a month, before the mortgage</small></div>
		<div class="parts">${g.month.parts.map(([, v], i) => `<i style="flex:${v};background:${PARTS[i]}"></i>`).join("")}</div>
		<div class="key">${g.month.parts.map(([k, v], i) => `<span><i style="background:${PARTS[i]}"></i>${k} <b>$${v}</b></span>`).join("")}</div>
		${g.hoa ? `<p class="note">${g.hoa}</p>` : ""}
	</div>
	<div class="blk2"><h3>The homes</h3>
		<div class="chips">${[g.homes.kind, `Built ${g.homes.built}`, g.homes.sqft, g.homes.beds, g.homes.lot].map((t) => `<span>${t}</span>`).join("")}</div>
		<div class="chips has" style="margin-top:7px">${g.homes.has.map((t) => `<span>${t}</span>`).join("")}</div>
	</div>
	<div class="blk2"><h3>Schools</h3>
		${g.schools.map(([name, level, top, miles]) => `<div class="r"><span class="ring">Top ${top}%</span><span class="nm">${name}<small>${level}${miles ? ` · ${miles}` : ""}</small></span></div>`).join("")}
		<p class="note">Georgia public schools, by state tests. The district decides by address.</p>
	</div>
	<div class="blk2"><h3>Getting around <small>drive, usual · rush hour</small></h3>
		${g.drive.map(([to, usual, rush]) => `<div class="r" style="min-height:30px"><span class="nm">${to}</span><span class="bar"><i style="width:${((rush ?? usual) / longest) * 100}%"></i><i style="width:${(usual / longest) * 100}%"></i></span><span class="fg" style="width:92px;text-align:right">${usual} min${rush ? `<small>· ${rush}</small>` : ""}</span></div>`).join("")}
		<p class="note">${g.near.map(([n, mi]) => `${n} ${mi} mi`).join(" · ")}</p>
	</div>
	<div class="blk2"><h3>Flood &amp; emergency</h3>
		<div class="r"><span class="ok">✓</span><span class="nm">Flood risk<small>FEMA ${g.flood[1].replace("Zone", "zone")}</small></span><span class="fg lvl">Minimal</span></div>
		<div class="r"><span class="nm">Hospital<small>${g.hospital[0]}</small></span><span class="fg">${g.hospital[1]}</span></div>
		<p class="note" style="margin-top:2px">Fire station ${g.fire}</p>
	</div>`;
}

function tilesHtml(g) {
	const best = g.schools.reduce((a, s) => (s[2] < a[2] ? s : a));
	const drive = g.drive[1];
	const tiles = [
		["Sold for", g.price.mid, `${g.price.lo} – ${g.price.hi} · ${g.price.n} sales`],
		["Monthly cost", `≈ $${g.month.total.toLocaleString("en-US")}`, "tax, utilities and HOA, before the mortgage"],
		["Schools", `Top ${best[2]}%`, `${best[0].split(" or ")[0]} · best of three nearby`],
		["Getting around", `${drive[1]} min`, `to ${drive[0]} · ${drive[2]} at rush hour`],
		["Flood risk", "Minimal", `FEMA ${g.flood[1].replace("Zone", "zone")} · hospital ${g.hospital[1]}`],
		["The homes", g.homes.built, `built · ${g.homes.kind.toLowerCase()}, ${g.homes.beds}`],
	];
	return `<div class="grid">${tiles
		.map(([h, f, l]) => `<div class="tile"><h3>${h}</h3><b${h === "Flood risk" ? ' class="lvl"' : ""}>${f}</b><small>${l}</small></div>`)
		.join("")}</div>`;
}

class PageDemo extends GlanceDemo {
	body(p) {
		const g = PAGE[p.id];
		const others = PLACES.filter((o) => o !== p);
		const kept = el(bodyHtml(p, others, p));
		const also = kept.querySelector(".also");
		const tools = kept.querySelector(".tools");
		also.querySelector("h3").innerHTML = 'You may also like<span style="float:right;font-size:14px;color:#0E4534">Show others</span>';
		return el(`<div class="pbody">
			<div class="name"><b>${p.name}</b><p>${p.where}<em>Homes for sale ›</em></p></div>
			<div class="pics"><div>${p.photos.map((_, i) => `<img src="${BASE}${p.id}-${i + 1}.jpg" alt="">`).join("")}<span>All ${g.photos} ›</span></div></div>
			<div class="fx">${factsHtml(g, false)}</div>
			${this.opts.mid === "tiles" ? tilesHtml(g) : rowsHtml(g)}
			${also.outerHTML}${tools.outerHTML}
			<div class="rev"><h3>Reviews</h3><div class="field">Live here? Tell buyers what it's like…</div><div class="up">Upload photos or videos</div></div>
			<div class="foot2"><span>Sources ›</span><span>Something wrong on this page? ›</span></div>
		</div>`);
	}

	settleDeck() {
		this.s = 0;
		HandleDemo.prototype.settleDeck.call(this);
		this.shade ??= el('<div class="shadeall"></div>');
		if (!this.shade.isConnected) this.app.append(this.shade);
		this.full?.remove();
		const p = this.deck[this.at];
		this.full = el(`<div class="fullsheet pg"><div class="top0"><b>${p.name}</b></div><div class="grab"></div>
			<div class="shut" data-act="shut">✕</div><div class="slide"></div></div>`);
		this.slide = this.full.querySelector(".slide");
		this.top0 = this.full.querySelector(".top0");
		this.nameAt = 34;
		this.slide.append(this.body(p));
		this.app.append(this.full);
		this.full.style.left = "0";
		this.full.style.width = `${this.W}px`;
		this.panes = [null, this.slide.firstElementChild, null];
		this.picX = 0;
		this.fit();
		this.draw();
	}

	/** Nine tenths of the screen, and the page scrolls in it (v7). */
	fit() {
		const tall = this.H * 0.9;
		this.full.style.height = `${tall + 80}px`;
		this.openAt = this.H - tall;
		this.restAt = this.cardBottom - this.lip;
		this.R = this.restAt - this.openAt;
		this.max = this.R + Math.max(0, this.slide.firstElementChild.offsetHeight + 24 - tall);
	}

	open(v) {
		FullDemo.prototype.open.call(this, v);
	}

	galleryAt(at) {
		return FullDemo.prototype.galleryAt.call(this, at);
	}

	tap(target) {
		const act = target.closest?.("[data-act]")?.dataset.act;
		if (this.s >= this.R - 1 && act === "all") {
			// "All": every fact, as the app's sheet lists them; here in place.
			const box = this.full.querySelector(".fx");
			const all = !box.firstElementChild.classList.contains("all");
			box.innerHTML = factsHtml(PAGE[this.deck[this.at].id], all);
			this.fit();
			this.s = Math.min(this.s, this.max);
			this.draw();
			this.opts.onStep?.("fact");
		} else FullDemo.prototype.tap.call(this, target);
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
			say("往上滑：Explore 页盖上来");
			await wait(1600);
			await swipe(this.H * 0.3, 560, () => this.open(0.8));
			await wait(2400);
			say("往上翻：中间这几块");
			for (let i = 0; i < 3 && !this.dead; i++) {
				await swipe(Math.min(this.H * 0.4, this.max - this.s), 520, () => this.rest({ s: this.s, axis: "y" }, 0));
				await wait(2400);
			}
			say("往下拉：回到片子");
			await swipe(-(this.s - this.R + 1), 420, () => this.spring("s", this.R, 0));
			await wait(400);
			await swipe(-this.H * 0.3, 520, () => this.close(-0.8));
			await wait(1500);
		}
	}
}
