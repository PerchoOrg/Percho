/*
 * v2's phone with the words as they are built: the two buttons say what they
 * open, and Google is one line to its search page. Way 1 only.
 */
const drawnPage = pageHtml;
// biome-ignore lint: v1's own function, drawn over
pageHtml = (...a) =>
	drawnPage(...a)
		.replace(`Explore<br>${NAME}`, "Explore this<br>community")
		.replace(`Homes for sale<br>in ${NAME}`, "16 homes<br>for sale");
const searchUrl = (p) => `https://www.google.com/search?q=${encodeURIComponent(`${p.name}, ${p.address}`)}`;

class FinalPhone extends PlacePhone {
	open() {
		super.open();
		// The extra line about a school or an event is not built.
		this.pc.querySelector(".own")?.remove();
		const p = byId(this.id);
		const line = this.pc.querySelector("a.ft");
		line.href = searchUrl(p);
		line.querySelector("span").innerHTML = `${p.rating ? `★ ${p.rating.toFixed(1)} · ` : ""}<b>Reviews and hours on Google</b>`;
		const full = this.pc.querySelector(".in").offsetHeight;
		this.pc.style.height = `${full}px`;
	}
	tap(what, id) {
		if (what === "explore") return this.say("这里会打开 Windward 的 Explore 页");
		if (what === "homes") return this.say("这里会打开 Windward 在售的 16 套房子");
		if (what === "comm" && !this.pulled) return this.say(`这里会打开 ${COMM[id].name} 的 Explore 页`);
		super.tap(what, id);
	}
}
