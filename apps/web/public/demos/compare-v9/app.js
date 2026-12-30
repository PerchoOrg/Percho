(function () {
var D = window.D, BY = {};
["community", "city", "area"].forEach(function (l) { D[l].forEach(function (p) { BY[p.slug] = p; }); });

// ── what can be opened ───────────────────────────────────────────────────
var LEVEL = {
  community: { say: "小区", tabs: [["facts", "Trade-off"], ["tradeoff", "Numbers"], ["community", "Community"], ["homes", "Homes"]], set: "3",
    sets: { 2: ["windward", "three-bridges"], 3: ["windward", "three-bridges", "hillbrooke"], 5: ["windward", "three-bridges", "hillbrooke", "avensong", "harlow-east"] }, setSay: { 2: "2 个", 3: "3 个", 5: "5 个" } },
  city: { say: "城市", tabs: [["facts", "Trade-off"], ["tradeoff", "Numbers"], ["life", "Life"], ["cost", "Cost"]], set: "3",
    sets: { 2: ["alpharetta-ga", "suwanee-ga"], 3: ["alpharetta-ga", "suwanee-ga", "atlanta-ga"], 5: ["alpharetta-ga", "suwanee-ga", "atlanta-ga", "duluth-ga", "senoia-ga"], x: ["alpharetta-ga", "bothell-wa"] }, setSay: { 2: "2 个", 3: "3 个", 5: "5 个", x: "跨州" } },
  area: { say: "都会区", tabs: [["facts", "Trade-off"], ["tradeoff", "Numbers"], ["counties", "Counties"], ["weather", "Weather"]], set: "2", sets: { 2: ["greater-atlanta-ga", "greater-seattle-wa"] }, setSay: { 2: "2 个" } }
};
var FACE = 3;
var S = { level: "community", tab: "facts", set: "3", old: false, pics: true, work: null, topic: "homes", sheet: null, down: 20, rate: D.rate };

// ── words and figures ────────────────────────────────────────────────────
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function usd(n) { return n >= 1e6 ? "$" + (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : "$" + Math.round(n / 1000) + "K"; }
function num(n) { return Math.round(n).toLocaleString("en-US"); }
function tens(n) { return "$" + num(Math.round(n / 10) * 10); }
function kilo(n) { return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1e4 ? Math.round(n / 1000) + "K" : num(n); }
function allWord(n) { return n === 2 ? "Both" : "All " + n; }
function shop(s) { return s.split(/ at | - |, | \(/)[0].replace(/ Super Market.*$/, "").replace(/ Hospital$/, ""); }
function known(v) { return v !== undefined && v !== null; }
/** The one end worth having, only when it is clear of the next by `gap`. */
function lead(values, gap, end) {
  var k = values.map(function (v, i) { return { v: v, i: i }; }).filter(function (x) { return known(x.v); }).sort(function (a, b) { return a.v - b.v; });
  if (k.length < 2 || !end) return -1;
  var a = end === "lo" ? k[0] : k[k.length - 1], b = end === "lo" ? k[1] : k[k.length - 2];
  return Math.abs(a.v - b.v) >= gap(Math.max(a.v, b.v)) ? a.i : -1;
}
function pct(p) { return function (v) { return v * p; }; }
function flat(n) { return function () { return n; }; }

// ── the grid: what is measured at the left, a lane a place ───────────────
function grid(first, cells, cls) { return '<div class="grid ' + (cls || "") + '">' + first + cells + "</div>"; }
function group(title, aside) { return '<div class="gp"><span>' + esc(title) + "</span>" + (aside ? "<em>" + esc(aside) + "</em>" : "") + "</div>"; }
function label(text, small) { return '<div class="lb">' + esc(text) + (small ? "<small>" + esc(small) + "</small>" : "") + "</div>"; }
/** A measure: the figure and a bar in each lane. `end` null: neither end is better, nothing is green. */
function row(o) {
  var top = Math.max.apply(null, o.values.filter(known)), n = o.values.filter(known).length;
  if (!n || (o.need && n < o.need)) return "";
  var show = o.values.map(function (v) { return known(v) ? o.show(v) : null; });
  if (n > 1 && show.every(function (s) { return s === show[0]; }) && !o.note) return '<div class="r">' + grid(label(o.text, o.unit), '<div class="all">' + allWord(n) + " · " + esc(show[0]) + "</div>") + "</div>";
  var best = lead(o.values, o.gap || flat(0), o.end);
  return '<div class="r">' + grid(label(o.text, o.unit), o.values.map(function (v, i) {
    if (!known(v)) return '<div class="c"><div class="dash">—</div></div>';
    var share = o.share ? o.share(v, i) : v / top, note = o.note ? o.note(i) : null;
    return '<div class="c' + (best === i ? " best" : "") + '"><div class="v">' + esc(show[i]) + '</div><div class="b"><i style="width:' + Math.max(o.zero && !v ? 0 : 4, Math.min(100, share * 100)) + '%"></i></div>' +
      (note ? '<div class="nt">' + [].concat(note).map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("") + "</div>" : "") + "</div>";
  }).join("")) + "</div>";
}
/** Words, or yes and no; `{club: true}` is "there, and paid for apart". */
function words(text, unit, cells) {
  var same = cells.length > 1 && cells.every(function (c) { return typeof c === "string" && c === cells[0]; });
  if (same) return '<div class="r">' + grid(label(text, unit), '<div class="all">' + allWord(cells.length) + " · " + esc(cells[0]) + "</div>") + "</div>";
  return '<div class="r">' + grid(label(text, unit), cells.map(function (c) {
    return '<div class="c">' + (c === true ? '<div class="ok">✓</div>' : c === false ? '<div class="no">–</div>' : !c ? '<div class="dash">—</div>' : c.club ? '<span class="club">Extra fee</span>' : c.name ? '<div class="w big">' + esc(c.name).replace("Southeastern", "South&shy;eastern") + "<small>" + esc(c.sub) + "</small></div>" : '<div class="w">' + esc(c) + "</div>") + "</div>";
  }).join("")) + "</div>";
}
/** One kind of place, a photograph a lane. */
function pics(text, cells) {
  return '<div class="pr">' + grid(label(text), cells.map(function (c) {
    if (!c) return '<div class="c"><div class="sq no">–</div></div>';
    if (c.there) return '<div class="c"><div class="sq no yes">' + (c.club ? '<span class="club">Extra fee</span>' : "✓") + "</div></div>";
    return '<div class="c"><div class="sq" style="background-image:url(\'' + c.url + '\')">' + (c.club ? '<span class="club">Extra fee</span>' : "") + "</div>" + (c.name ? '<div class="cap">' + esc(c.name) + "</div>" : "") + "</div>";
  }).join("")) + "</div>";
}
function chips(list, on, attr, cls) { return '<div class="chips ' + (cls || "") + '">' + list.map(function (k) { return "<button " + attr + '="' + k[0] + '"' + (k[0] === on ? ' class="on"' : "") + ">" + esc(k[1]) + "</button>"; }).join("") + "</div>"; }
function foot(t) { return '<div class="foot">' + esc(t) + "</div>"; }

// ── Facts ────────────────────────────────────────────────────────────────
var TOPICS = [["homes", "Homes"], ["getting-about", "Getting around"], ["work", "Work"], ["schools", "Schools"], ["costs", "Costs"], ["weather", "Weather"], ["life", "Life"], ["sides", "Where to live"]];
/** An area's insurance is a bar on the next tab, from one report for every area; the fact's figure is another study's. */
var TOLD = /^Georgia home insurance averaged/;
function factsOf(p) {
  if (!p.topics) return p.facts;
  var t = function (k) { return p.topics.reduce(function (a, g) { return a.concat(g[k]); }, []); };
  return { good: t("good"), watch: t("watch") };
}
function li(x, k) { return '<div class="li"><span class="mk ' + k + '">' + (k === "p" ? "+" : "−") + "</span><span>" + esc(x.line) + "</span></div>"; }
function factsTab(P) {
  var h = S.level === "area" ? chips(TOPICS, S.topic, "data-topic", "tchips") : "";
  P.forEach(function (p, i) {
    var all = factsOf(p), f = p.topics ? p.topics.filter(function (g) { return g.topic === S.topic; })[0] || { good: [], watch: [] } : all, n = S.old ? 99 : p.topics ? 99 : FACE;
    var side = function (k, m) { return f[k].filter(function (x) { return !p.topics || !TOLD.test(x.line); }).slice(0, n).map(function (x) { return li(x, m); }).join(""); };
    h += '<div class="pc"><div class="hd"><div class="th" style="background-image:url(\'' + p.hero + '\')"></div><b>' + esc(p.name) + '</b><button class="facts" data-f="' + i + '">' + (S.old ? "" : "All ") + (all.good.length + all.watch.length) + (S.old ? " facts" : "") + " ›</button></div>" +
      '<div class="two"><div class="g"><h4>Good to know</h4>' + (side("good", "p") || '<div class="none">Nothing found yet.</div>') + '</div><div class="t"><h4>Trade-off</h4>' + (side("watch", "m") || '<div class="none">None that we found.</div>') + "</div></div></div>";
  });
  return h + foot(S.old ? "About the place itself, from each association's own pages and our research." : "Tap All for every fact, the reason and where it comes from.");
}
function sheetOf(p) {
  var f = factsOf(p), src = function (s) { return /^https?:/.test(s) ? s.replace(/^https?:\/\/(www\.)?/, "").split("/")[0] : "Percho research"; };
  var list = function (xs, k) { return xs.map(function (x) { return '<div class="fact"><span class="mk ' + k + '">' + (k === "p" ? "+" : "−") + "</span><div><b>" + esc(x.line) + "</b><p>" + esc(x.why) + "</p><small>" + esc(src(x.source)) + "</small></div></div>"; }).join(""); };
  return '<div class="shade" data-close="1"><div class="sheet"><button class="x" data-close="1">✕</button><div class="grab"></div><h3>' + esc(p.name) + '</h3><div class="sub">' + (f.good.length + f.watch.length) + " facts about the place itself, each with where it comes from.</div>" +
    (f.good.length ? '<h4 class="g">Good to know</h4>' + list(f.good, "p") : "") + (f.watch.length ? '<h4 class="t">Trade-off</h4>' + list(f.watch, "m") : "") + "</div></div>";
}

// ── a month of owning: the page's calculator, a lane a place ─────────────
function payOf(price, tax, hoa) {
  var loan = price * (1 - S.down / 100), m = S.rate / 1200, pi = m ? (loan * m) / (1 - Math.pow(1 + m, -360)) : loan / 360;
  var ti = (price * (tax + 0.0035)) / 12;
  return { m: pi, t: ti, h: hoa || 0, all: pi + ti + (hoa || 0), cash: price * S.down / 100 };
}
function payLanes(P, basis) {
  var X = P.map(function (p) { return payOf(basis(p).price, p.tax, basis(p).hoa); }), top = Math.max.apply(null, X.map(function (x) { return x.all; }));
  var best = lead(X.map(function (x) { return x.all; }), flat(100), "lo"), hoa = X.some(function (x) { return x.h > 0; });
  var line = function (text, unit, get, cls, green) { return '<div class="r ' + cls + '">' + grid(label(text, unit), X.map(function (x, i) { return '<div class="c' + (green && best === i ? " best" : "") + '"><div class="v">' + (get(x) ? tens(get(x)) : "–") + "</div></div>"; }).join("")) + "</div>"; };
  return grid("<div></div>", X.map(function (x, i) {
    return '<div class="lane' + (best === i ? " best" : "") + '"><div class="col" style="height:' + Math.round((x.all / top) * 112) + 'px"><div class="m" style="flex:' + x.m + '"></div><div class="t" style="flex:' + x.t + '"></div>' + (x.h ? '<div class="h" style="flex:' + x.h + '"></div>' : "") + "</div></div>";
  }).join(""), "cols") +
    line("A month", "", function (x) { return x.all; }, "", true) + line("Mortgage", "", function (x) { return x.m; }, "sm") + line("Tax, insurance", "", function (x) { return x.t; }, "sm") + (hoa ? line("HOA", "", function (x) { return x.h; }, "sm") : "") +
    '<div class="r sm" style="border-top:1px solid #efefeb;margin-top:6px;padding-top:9px">' + grid(label("Down payment", "in cash"), X.map(function (x) { return '<div class="c"><div class="v">' + usd(x.cash) + "</div></div>"; }).join("")) + "</div>";
}
function payCard(title, aside) {
  return '<div class="card">' + group(title, aside) +
    '<div class="ins"><label><span>Down<em><input data-n="down" inputmode="decimal" value="' + S.down + '">%</em></span><input type="range" data-i="down" min="5" max="50" step="1" value="' + S.down + '"></label>' +
    '<label><span>Rate<em><input data-n="rate" inputmode="decimal" value="' + S.rate + '">%</em></span><input type="range" data-i="rate" min="4" max="10" step="0.01" value="' + S.rate + '"></label></div><div id="pay"></div></div>';
}

// ── a community ──────────────────────────────────────────────────────────
var WORK = [["downtown", "Downtown"], ["buckhead", "Buckhead"], ["perimeter", "Perimeter"], ["airport", "Airport"]];
var AMEN = { pool: "Pool", clubhouse: "Clubhouse", tennis: "Tennis", playground: "Playground", pickleball: "Pickleball", gated: "Gate", golf: "Golf", lake: "Lake", fitness: "Fitness", trails: "Trails", dogpark: "Dog park" };
var FEAT = { mainBedroom: "Main-level bedroom", basement: "Basement", garage3: "Three-car garage" };
/** The place of work the lanes differ on most, among those the most lanes have. */
function workOf(list, get, P) {
  if (S.work && list.some(function (w) { return w[0] === S.work; })) return S.work;
  var best = null, key = -1;
  list.forEach(function (w) {
    var v = P.map(function (p) { return get(p, w[0]); }).filter(known);
    if (v.length < 2) return;
    var k = v.length * 1000 + Math.max.apply(null, v) - Math.min.apply(null, v);
    if (k > key) { key = k; best = w[0]; }
  });
  return best;
}
function workSay(k) { return k === "airport" ? "the airport" : WORK.filter(function (w) { return w[0] === k; })[0][1]; }
function communityTradeoff(P) {
  var H = P.map(function (p) { return p.homes; }), old = S.old, w = workOf(WORK, function (p, k) { return p.commute[k] && p.commute[k].rush; }, P);
  var near = function (text, get, gap) {
    var c = P.map(get);
    return row({ text: text, unit: "miles", values: c.map(function (x) { return x ? x.miles : null; }), show: String, gap: flat(gap), end: "lo", note: function (i) { return shop(c[i].name); } });
  };
  var h = '<div class="card">' + group("Homes") +
    row({ text: "Price", unit: "median sold", values: P.map(function (p) { return p.price.mid; }), show: usd, gap: pct(0.05), end: "lo", note: old ? null : function (i) { return usd(P[i].price.lo) + "–" + usd(P[i].price.hi).replace("$", ""); } }) +
    row({ text: "Home size", unit: "sq ft", values: H.map(function (x) { return x.sqft.mid; }), show: function (v) { return num(old ? v : Math.round(v / 100) * 100); }, gap: pct(0.1), end: "hi" }) +
    row({ text: "Lot", unit: "acres", values: H.map(function (x) { return x.lotAcres.mid; }), show: function (v) { return old ? String(v) : v < 0.1 ? v.toFixed(2) : v.toFixed(1); }, gap: function (v) { return Math.max(0.05, v * 0.25); }, end: "hi" }) +
    row({ text: "Built", unit: "typical year", values: H.map(function (x) { return x.built.mid; }), show: String, gap: flat(5), end: "hi", share: function (v) { return Math.max(0.05, (v - 1970) / 56); } }) +
    row({ text: "HOA fee", unit: "a month", values: H.map(function (x) { return x.duesMonthly; }), show: function (v) { return "$" + Math.round(v / 5) * 5; }, gap: flat(50), end: "lo" }) +
    group(old ? "Convenience" : "Getting around") + chips(WORK, w, "data-w") +
    row({ text: "Rush drive", unit: "min to " + workSay(w), values: P.map(function (p) { return p.commute[w].rush; }), show: String, gap: flat(8), end: "lo", note: old ? null : function (i) { return P[i].commute[w].offPeak + " off-peak"; } }) +
    (old ? "" : group("Convenience")) +
    near("Groceries", function (p) { return p.near.groceries; }, 0.5) + near("A park", function (p) { return p.near.park; }, 0.5) + near("Hospital", function (p) { return p.hospital; }, 1) +
    group("Schools", old ? "" : "in Georgia") +
    ["Elementary", "Middle", "High"].map(function (l) {
      var c = P.map(function (p) { return p.schools.filter(function (x) { return x.level === l; })[0]; });
      return row({ text: l, unit: old ? "in Georgia" : "", values: c.map(function (x) { return x ? x.share : null; }), show: function (v) { return "Top " + v + "%"; }, gap: flat(5), end: "lo", share: function (v) { return (100 - v) / 100; }, note: function (i) { return old ? c[i].name : [c[i].name, c[i].rank.replace(/ of .*/, "")]; } });
    }).join("") + words("District", "", P.map(function (p) { return p.district; }));
  if (!old) {
    var k = P.filter(function (p) { return p.crime; })[0];
    if (k) h += group("Crime", "Georgia " + k.crime.st + " · U.S. " + k.crime.us) + row({ text: "Violent crime", unit: "per 100,000 people, " + k.crime.year, values: P.map(function (p) { return p.crime ? p.crime.v : null; }), show: String, end: null, note: function (i) { return "all of " + P[i].city; } });
  }
  return h + "</div>" + foot(old ? "A longer bar is a larger figure; green is the one worth having. Schools are the ones nearby, not an assignment. Drives are for a Tuesday at 8:00." : "A longer bar is a larger figure; green is the one worth having. Schools are the ones nearby, not an assignment. Crime is the whole city's, reported to the FBI, never one community's.");
}
function communityTab(P) {
  var listed = function (p, a) { return p.homes.amenities.indexOf(a) >= 0; };
  /** Research says it is a club's, not the association's. */
  var club = function (p, a) { return !S.old && !!p.extra && new RegExp({ pool: "pool", tennis: "tennis", pickleball: "pickleball", golf: "golf", clubhouse: "club" }[a] || "^$").test(p.extra); };
  var has = function (p, a) { return listed(p, a) || (!S.old && (!!p.own[a] || club(p, a))); };
  var any = Object.keys(AMEN).filter(function (a) { return P.some(function (p) { return has(p, a); }); });
  var shown = S.old || !S.pics ? [] : any.filter(function (a) { return P.filter(function (p) { return p.own[a]; }).length >= 2; });
  var rest = any.filter(function (a) { return shown.indexOf(a) < 0; });
  var all = rest.filter(function (a) { return P.every(function (p) { return has(p, a) && !club(p, a); }); });
  var h = '<div class="card">' + group("Shared by the association");
  shown.forEach(function (a) { h += pics(AMEN[a], P.map(function (p) { return p.own[a] ? { url: p.own[a], club: club(p, a) } : has(p, a) ? { there: true, club: club(p, a) } : null; })); });
  if (all.length) h += '<div class="r">' + grid(label(allWord(P.length) + " have"), '<div class="all">' + esc(all.map(function (a) { return AMEN[a]; }).join(" · ")) + "</div>") + "</div>";
  rest.forEach(function (a) { if (all.indexOf(a) < 0) h += words(AMEN[a], "", P.map(function (p) { return club(p, a) ? { club: true } : has(p, a); })); });
  return h + "</div>" + foot(S.old ? "Named on half or more of the homes sold here." : "From the homes sold here, the photographs and each association's own pages. Extra fee: a club's, not in the HOA fee.");
}
function homesTab(P) {
  var KIND = { house: "Houses", townhome: "Townhomes", condo: "Condos" };
  var h = '<div class="card">' + group("The homes") + words("Type", "", P.map(function (p) { return p.homes.kinds.map(function (k) { return KIND[k]; }).join(S.old ? ", " : "\n"); })) +
    words("Bedrooms", "", P.map(function (p) { var b = p.homes.beds; return b.lo === b.hi ? String(b.lo) : b.lo + " – " + b.hi; }));
  Object.keys(FEAT).forEach(function (k) {
    if (P.some(function (p) { return (p.homes.features || []).indexOf(k) >= 0; })) h += words(FEAT[k], "most homes", P.map(function (p) { return (p.homes.features || []).indexOf(k) >= 0; }));
  });
  h += "</div>";
  if (!S.old) return h + payCard("Monthly payment", "on the median price") + foot("30-year loan. Tax, insurance and HOA are filled in for each community.");
  var M = P.map(function (p) { var t = (p.oldRate / 100) * p.price.mid / 12, o = p.homes.duesMonthly || 0; return { t: t, h: o, u: p.util, all: t + o + p.util }; }), top = Math.max.apply(null, M.map(function (m) { return m.all; })), best = lead(M.map(function (m) { return m.all; }), flat(50), "lo");
  return h + '<div class="card">' + group("A month to hold", "before the mortgage") + grid('<div class="key"><span><i style="background:#dfe8e3"></i>utilities</span><span><i style="background:#c3d5cc"></i>HOA fee</span><span><i style="background:#8fb1a2"></i>property tax</span></div>', M.map(function (m, i) {
    return '<div class="lane' + (best === i ? " best" : "") + '"><div class="col" style="height:' + Math.round((m.all / top) * 112) + 'px"><div class="d" style="flex:' + m.t + '"></div><div style="flex:' + m.h + '"></div><div class="u" style="flex:' + m.u + '"></div></div></div>';
  }).join(""), "cols") + '<div class="r" style="padding-bottom:0">' + grid(label("Total", "a month"), M.map(function (m, i) { return '<div class="c' + (best === i ? " best" : "") + '"><div class="v">$' + num(Math.round(m.all / 5) * 5) + "</div></div>"; }).join("")) + "</div></div>" + foot("From the homes sold here. The tax is worked on the typical home sold.");
}

// ── a city ───────────────────────────────────────────────────────────────
/** One basis for every lane: what the cards print where every city has it, else what every city has. */
function cityPrice(P) {
  var sold = P.every(function (p) { return known(p.sold); });
  return { unit: sold ? "median sold" : "median value, Census", of: function (p) { return sold ? p.sold : p.value; } };
}
function cityTradeoff(P) {
  var B = cityPrice(P), zip = P.every(function (p) { return p.zip; }), one = P.every(function (p) { return p.state === P[0].state; });
  var W = WORK.filter(function (w) { return P.filter(function (p) { return p.go[w[0]]; }).length >= 2; });
  var mid = function (p, k) { return p.go[k] ? Math.round((p.go[k][0] + p.go[k][1]) / 2) : null; }, w = workOf(W, mid, P);
  var sch = ["Elementary", "Middle", "High"].map(function (l) {
    var c = P.map(function (p) { return p.schools.filter(function (x) { return x.level === l; })[0]; });
    return row({ text: l, unit: "", need: 2, zero: true, values: c.map(function (x) { return x ? x.top / x.n : null; }), show: function (v) { return Math.round(v * 100) + "%"; }, gap: flat(0.1), end: "hi", share: function (v) { return v; }, note: function (i) { return c[i].top + " of " + c[i].n; } });
  }).join("");
  return '<div class="card">' + group("Homes") +
    row({ text: "Price", unit: B.unit, values: P.map(B.of), show: usd, gap: pct(0.05), end: "lo" }) +
    row({ text: "Rent", unit: "median, a month", values: P.map(function (p) { return p.rent; }), show: function (v) { return "$" + num(v); }, gap: pct(0.05), end: "lo" }) +
    (sch ? group("Schools", "in the state's top 10%") + sch : "") +
    group("Getting around") + (W.length > 1 ? chips(W, w, "data-w") : "") +
    row({ text: "Drive", unit: "min to " + (w === "downtown" && !one ? "its downtown" : workSay(w)), values: P.map(function (p) { return mid(p, w); }), show: String, gap: flat(8), end: "lo", note: function (i) { var g = P[i].go[w]; return g[0] === g[1] ? "all day" : g[0] + "–" + g[1]; } }) +
    row({ text: "Trip to work", unit: "min, average", values: P.map(function (p) { return p.trip; }), show: function (v) { return String(Math.round(v)); }, gap: flat(3), end: "lo" }) +
    group("Work") +
    words("Largest employer", "", P.map(function (p) { return p.employer ? { name: p.employer[0], sub: num(p.employer[1]) + " jobs" } : null; })) +
    row({ text: "Works from home", unit: "of residents", values: P.map(function (p) { return p.wfh; }), show: function (v) { return v + "%"; }, end: null }) +
    group("People") +
    row({ text: "People", unit: zip ? "in its ZIP codes" : "in the city limits", values: P.map(function (p) { return zip ? p.zip : p.limits; }), show: kilo, end: null }) +
    row({ text: "Growth", unit: "2010 to 2020", values: P.map(function (p) { return Math.round((p.p20 / p.p10 - 1) * 100); }), show: function (v) { return "+" + v + "%"; }, end: null }) +
    "</div>" + foot("A longer bar is a larger figure; green is the one worth having, and a row with no green has no better end. Drives are the middle of a weekday, quiet to rush under it.");
}
function lifeTab(P) {
  var h = '<div class="card">' + group("Around town");
  ["Eat & shop", "Park", "Trail", "Arts & music", "Market"].forEach(function (k) {
    if (P.filter(function (p) { return p.life[k]; }).length >= 2) h += pics(k, P.map(function (p) { return p.life[k]; }));
  });
  var by = [];
  P.forEach(function (p) { Object.keys(p.life).forEach(function (k) { var c = p.life[k].credit; if (c && by.indexOf(c) < 0) by.push(c); }); });
  return h + "</div>" + foot("Places each city's film shows." + (by.length ? " Photographs: " + by.join(", ") + "." : ""));
}
function costTab(P) { return payCard("Monthly payment", "on the " + (cityPrice(P).unit === "median sold" ? "median price" : "median value")) + foot("30-year loan. Tax and insurance are filled in for each city. A community's HOA is on its own page."); }

// ── a metro area ─────────────────────────────────────────────────────────
function areaTradeoff(P) {
  var v = function (k) { return P.map(function (p) { return p[k]; }); };
  return '<div class="card">' + group("Homes") +
    row({ text: "Price", unit: "median asking", values: v("price"), show: usd, gap: pct(0.05), end: "lo" }) +
    group("Taxes and insurance") +
    row({ text: "Income tax", unit: "state", values: v("inc"), zero: true, show: function (x) { return x ? x + "%" : "None"; }, gap: flat(0.5), end: "lo" }) +
    row({ text: "Property tax", unit: "of the home's value, a year", values: v("prop"), show: function (x) { return x.toFixed(2) + "%"; }, gap: flat(0.15), end: "lo" }) +
    row({ text: "Home insurance", unit: "a year, average", values: v("ins"), show: function (x) { return "$" + num(x); }, gap: pct(0.1), end: "lo" }) +
    group("Work") +
    row({ text: "Jobs", unit: "on payrolls", values: v("jobs"), show: kilo, end: null }) +
    row({ text: "Job growth", unit: "in a year", values: v("change"), show: function (x) { return "+" + x + "%"; }, gap: flat(0.5), end: "hi" }) +
    row({ text: "Unemployed", unit: "of the workforce", values: v("unemp"), show: function (x) { return x + "%"; }, gap: flat(0.5), end: "lo" }) +
    row({ text: "Trip to work", unit: "min, average", values: v("commute"), show: String, gap: flat(3), end: "lo" }) +
    group("Weather") +
    row({ text: "Days at 90°F", unit: "a year", values: v("hot"), show: String, end: null }) +
    row({ text: "Wet days", unit: "a year", values: v("wet"), show: String, end: null }) +
    "</div>" + foot("A longer bar is a larger figure; green is the one worth having, and a row with no green has no better end. Insurance is for the same home everywhere, in 2024.");
}
/** Every county of an area on one scale, a line a county, the ends named. */
function strip(P, key, me, ticks, show, h) {
  var all = P.reduce(function (a, p) { return a.concat(p[key].map(function (r) { return r[1]; })); }, []), lo = Math.min.apply(null, all.concat(ticks)), hi = Math.max.apply(null, all.concat(ticks)), y = function (v) { return 12 + (1 - (v - lo) / (hi - lo)) * (h - 24); };
  return '<div class="strip" style="height:' + h + 'px">' + ticks.map(function (t) { return '<div class="ln" style="top:' + y(t) + 'px"></div><div class="ax" style="top:' + y(t) + 'px">' + show(t) + "</div>"; }).join("") +
    grid("<div></div>", P.map(function (p) {
      var r = p[key].slice().sort(function (a, b) { return a[1] - b[1]; }), a = r[0], b = r[r.length - 1];
      return '<div class="st">' + r.map(function (c) { return '<i style="top:' + y(c[1]) + 'px"></i>'; }).join("") + '<i class="me" style="top:' + y(p[me]) + 'px"></i>' +
        '<span style="top:' + (y(b[1]) - 12) + 'px"><b>' + show(b[1]) + "</b>" + esc(b[0]) + '</span><span style="top:' + (y(a[1]) - 18) + 'px"><b>' + show(a[1]) + "</b>" + esc(a[0]) + "</span></div>";
    }).join("")) + "</div>";
}
function countiesTab(P) {
  var lg = '<div class="lg"><span><i></i>a county</span><span><i class="me"></i>the whole area</span></div>';
  return '<div class="card">' + group("Price, county by county", "median asking") + strip(P, "prices", "price", [200000, 400000, 600000, 800000], usd, 260) + lg + "</div>" +
    '<div class="card">' + group("Trip to work, county by county", "minutes") + strip(P, "trips", "commute", [20, 25, 30, 35, 40], function (v) { return String(Math.round(v)); }, 220) + lg + "</div>" +
    foot("Realtor.com, November 2026. U.S. Census Bureau, 2024.");
}
function weatherTab(P) {
  var M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], all = P.reduce(function (a, p) { return a.concat(p.months); }, []);
  var lo = Math.min.apply(null, all.map(function (m) { return m[1]; })), hi = Math.max.apply(null, all.map(function (m) { return m[0]; })), at = function (t) { return 16 + ((t - lo) / (hi - lo)) * 66; }, wet = Math.max.apply(null, all.map(function (m) { return m[2]; }));
  return '<div class="card">' + group("Low and high, month by month", "°F") + M.map(function (m, i) {
    return grid('<div class="lb">' + m + "</div>", P.map(function (p) { var x = p.months[i]; return '<div class="tr"><b class="l" style="left:' + at(x[1]) + '%">' + Math.round(x[1]) + '</b><i style="left:' + at(x[1]) + "%;width:" + (at(x[0]) - at(x[1])) + '%"></i><b class="h" style="left:' + at(x[0]) + '%">' + Math.round(x[0]) + "</b></div>"; }).join(""), "mo");
  }).join("") + '</div><div class="card">' + group("Wet days, month by month", "rain or snow") + '<div style="padding-top:6px">' + grid(label("Wet days", "in the month"), P.map(function (p) {
    var v = p.months.map(function (m) { return m[2]; }), a = v.indexOf(Math.max.apply(null, v)), b = v.indexOf(Math.min.apply(null, v));
    return '<div class="wd">' + v.map(function (x, i) { return "<div>" + (i === a || i === b ? "<b>" + Math.round(x) + "</b>" : "") + '<i style="height:' + (x / wet) * 46 + 'px"></i>' + M[i][0] + "</div>"; }).join("") + "</div>";
  }).join("")) + "</div></div>" + foot("A normal year at each area's main airport. NOAA, 1991–2020.");
}

// ── the screen ───────────────────────────────────────────────────────────
function placesNow() { return LEVEL[S.level].sets[S.set].map(function (s) { return BY[s]; }); }
var PANE = {
  community: { facts: factsTab, tradeoff: communityTradeoff, community: communityTab, homes: homesTab },
  city: { facts: factsTab, tradeoff: cityTradeoff, life: lifeTab, cost: costTab },
  area: { facts: factsTab, tradeoff: areaTradeoff, counties: countiesTab, weather: weatherTab }
};
function paintPay() {
  var el = document.getElementById("pay");
  if (!el) return;
  var P = placesNow(), B = S.level === "city" ? cityPrice(P) : null;
  el.innerHTML = payLanes(P, function (p) { return B ? { price: B.of(p), hoa: 0 } : { price: p.price.mid, hoa: p.homes.duesMonthly }; });
}
function button(attr, v, say, on) { return "<button " + attr + '="' + v + '"' + (on ? ' class="on"' : "") + ">" + say + "</button>"; }
function render() {
  var L = LEVEL[S.level], P = placesNow(), n = P.length;
  document.getElementById("ctl").innerHTML = '<div class="g">' + Object.keys(LEVEL).map(function (k) { return button("data-level", k, LEVEL[k].say, k === S.level); }).join("") + "</div>" +
    (Object.keys(L.sets).length > 1 ? '<div class="g">' + Object.keys(L.sets).map(function (k) { return button("data-set", k, L.setSay[k], k === S.set); }).join("") + "</div>" : "") +
    (S.level === "community" ? '<div class="g">' + button("data-old", "1", "现在的", S.old) + button("data-old", "0", "新的", !S.old) + "</div>" + (S.tab === "community" && !S.old ? '<div class="g">' + button("data-pics", "1", "A 有照片", S.pics) + button("data-pics", "0", "B 只有字", !S.pics) + "</div>" : "") : "");
  var el = document.getElementById("app");
  el.className = "app n" + (n > 3 ? 5 : n);
  el.style.setProperty("--n", n);
  el.innerHTML = '<div class="head"><div class="top"><div class="back">‹</div><div class="title">Compare</div></div><div class="who">' + P.map(function (p) {
    return '<div><div class="ph" style="background-image:url(\'' + p.hero + '\')"></div><b>' + esc(p.name) + "</b><small>" + esc(S.level === "community" ? p.city : S.level === "city" ? p.county + " County" + (P.every(function (x) { return x.state === p.state; }) ? "" : ", " + p.state) : p.state) + "</small></div>";
  }).join("") + '</div></div><div class="pin"><div class="tabs">' + L.tabs.map(function (t) { return button("data-t", t[0], S.old && S.level === "community" ? { facts: "Facts", tradeoff: "Trade-off" }[t[0]] || t[1] : t[1], t[0] === S.tab); }).join("") + "</div>" +
    (S.tab === "facts" ? "" : grid("<div></div>", P.map(function (p) { return "<div>" + esc(p.name) + "</div>"; }).join(""), "names")) + '</div><div id="pane">' + PANE[S.level][S.tab](P) + "</div>";
  document.getElementById("sheet").innerHTML = S.sheet !== null && P[S.sheet] ? sheetOf(P[S.sheet]) : "";
  paintPay();
}
document.addEventListener("click", function (e) {
  var b = e.target.closest("button"), g = function (a) { return b && b.getAttribute(a); };
  if (e.target.getAttribute("data-close")) S.sheet = null;
  else if (g("data-level")) { S.level = g("data-level"); S.set = LEVEL[S.level].set; S.tab = "facts"; S.work = null; S.sheet = null; }
  else if (g("data-set")) { S.set = g("data-set"); S.work = null; }
  else if (g("data-old")) S.old = g("data-old") === "1";
  else if (g("data-pics")) S.pics = g("data-pics") === "1";
  else if (g("data-t")) S.tab = g("data-t");
  else if (g("data-topic")) S.topic = g("data-topic");
  else if (g("data-w")) S.work = g("data-w");
  else if (g("data-f")) S.sheet = Number(g("data-f"));
  else return;
  render();
});
document.addEventListener("input", function (e) {
  var k = e.target.getAttribute("data-i") || e.target.getAttribute("data-n");
  if (!k) return;
  var typed = e.target.hasAttribute("data-n"), v = parseFloat(e.target.value) || 0;
  S[k] = Math.min(k === "down" ? 100 : 20, Math.max(0, v));
  var twin = document.querySelector("[" + (typed ? "data-i" : "data-n") + '="' + k + '"]');
  twin.value = S[k];
  paintPay();
});
var q = new URLSearchParams(location.search);
if (LEVEL[q.get("level")]) { S.level = q.get("level"); S.set = LEVEL[S.level].set; }
if (LEVEL[S.level].sets[q.get("set")]) S.set = q.get("set");
if (PANE[S.level][q.get("tab")]) S.tab = q.get("tab");
if (q.get("old")) S.old = true;
if (q.get("pics") === "0") S.pics = false;
if (q.get("topic")) S.topic = q.get("topic");
if (q.get("sheet")) S.sheet = Number(q.get("sheet"));
render();
})();
