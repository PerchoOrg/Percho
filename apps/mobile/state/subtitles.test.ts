import { describe, expect, it } from "vitest";
import { useSubtitlesStore } from "./subtitles";

describe("subtitles", () => {
	it("are one setting for the film's button and for Settings", () => {
		const { toggle, setSubtitlesOn } = useSubtitlesStore.getState();
		expect(useSubtitlesStore.getState().subtitlesOn).toBe(true);
		toggle();
		expect(useSubtitlesStore.getState()).toMatchObject({
			subtitlesOn: false,
			presses: 1,
		});
		// The switch on Settings is not a press on the film: no card answers it.
		setSubtitlesOn(true);
		expect(useSubtitlesStore.getState()).toMatchObject({
			subtitlesOn: true,
			presses: 1,
		});
	});
});
