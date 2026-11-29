/**
 * Frames of Percho's own films for the place questions' doors (phase427).
 *
 * Picked by hand from the community films' tour segments, three to a door,
 * from different neighbourhoods — the frames the owner was shown on
 * `/demos/question-cards-v1`. Cloudflare Stream thumbnails of the films as
 * they are cut today: a film that is re-cut gets a new video id, and its
 * frame here then stops loading and the plate stays dark. Re-pick from the
 * new cut when that happens; nothing else depends on these.
 *
 * City films are not used: every one of their frames carries a burned-in
 * figure. A side with no frames here shows the stills of the places it would
 * bring (`withDoors` in `generate-feed.ts`).
 */
export const QUESTION_FRAMES = {
	// Not film frames: three CC0 photographs of the highways themselves,
	// hosted on percho.co (`apps/web/public/question-doors/CREDITS.md`) — no
	// frame of a neighbourhood film depicts "minutes from the highway".
	nearHighway: [
		"https://www.percho.co/question-doors/highway-1.jpg",
		"https://www.percho.co/question-doors/highway-2.jpg",
		"https://www.percho.co/question-doors/highway-3.jpg",
	],
	quietStreet: [
		"https://videodelivery.net/0436a569bc50fcba010e51551324d35b/thumbnails/thumbnail.jpg?time=13.7s&height=640",
		"https://videodelivery.net/809d31c3659cb2c81e7b86f9f70f7789/thumbnails/thumbnail.jpg?time=9.5s&height=640",
		"https://videodelivery.net/bbcc652c5781ea1227d705a6661fbe68/thumbnails/thumbnail.jpg?time=1.4s&height=640",
	],
	walkable: [
		"https://videodelivery.net/77b494902ef288d8f59c20dc3a41ddfc/thumbnails/thumbnail.jpg?time=54.6s&height=640",
		"https://videodelivery.net/60676602fa4cd8970706aa7a4e038e9f/thumbnails/thumbnail.jpg?time=31.1s&height=640",
		"https://videodelivery.net/77b494902ef288d8f59c20dc3a41ddfc/thumbnails/thumbnail.jpg?time=58.8s&height=640",
	],
	matureTrees: [
		"https://videodelivery.net/c19695fefdf24a9e82993a5b8d6ad967/thumbnails/thumbnail.jpg?time=1.2s&height=640",
		"https://videodelivery.net/bbcc652c5781ea1227d705a6661fbe68/thumbnails/thumbnail.jpg?time=0.7s&height=640",
		"https://videodelivery.net/ddffd15040c57e3ef063ff45604e4605/thumbnails/thumbnail.jpg?time=16.5s&height=640",
	],
	newStreets: [
		"https://videodelivery.net/c915f7d7a26a42ae6a21e8a8a067df97/thumbnails/thumbnail.jpg?time=31.1s&height=640",
		"https://videodelivery.net/748e5dfc8c83f5caf3a8719d7b7aaf5a/thumbnails/thumbnail.jpg?time=7.7s&height=640",
		"https://videodelivery.net/06bb18d584112a38291afb354049198c/thumbnails/thumbnail.jpg?time=1.2s&height=640",
	],
	club: [
		"https://videodelivery.net/9f820d812f4f4f1391225b6abdfdd901/thumbnails/thumbnail.jpg?time=12.3s&height=640",
		"https://videodelivery.net/9f820d812f4f4f1391225b6abdfdd901/thumbnails/thumbnail.jpg?time=8.6s&height=640",
		"https://videodelivery.net/9f820d812f4f4f1391225b6abdfdd901/thumbnails/thumbnail.jpg?time=1.4s&height=640",
	],
	trailsAndWater: [
		"https://videodelivery.net/748e5dfc8c83f5caf3a8719d7b7aaf5a/thumbnails/thumbnail.jpg?time=17.8s&height=640",
		"https://videodelivery.net/77b494902ef288d8f59c20dc3a41ddfc/thumbnails/thumbnail.jpg?time=5.3s&height=640",
		"https://videodelivery.net/61122ebdf4bf454433573fdd06549913/thumbnails/thumbnail.jpg?time=9.2s&height=640",
	],
	restaurants: [
		"https://videodelivery.net/06bb18d584112a38291afb354049198c/thumbnails/thumbnail.jpg?time=40.5s&height=640",
		"https://videodelivery.net/748e5dfc8c83f5caf3a8719d7b7aaf5a/thumbnails/thumbnail.jpg?time=47.1s&height=640",
		"https://videodelivery.net/748e5dfc8c83f5caf3a8719d7b7aaf5a/thumbnails/thumbnail.jpg?time=36.8s&height=640",
	],
	tuckedAway: [
		"https://videodelivery.net/58d3da8a79b30fe76ffa91764650b53d/thumbnails/thumbnail.jpg?time=20.8s&height=640",
		"https://videodelivery.net/0436a569bc50fcba010e51551324d35b/thumbnails/thumbnail.jpg?time=10.5s&height=640",
		"https://videodelivery.net/c19695fefdf24a9e82993a5b8d6ad967/thumbnails/thumbnail.jpg?time=19.8s&height=640",
	],
} as const;
