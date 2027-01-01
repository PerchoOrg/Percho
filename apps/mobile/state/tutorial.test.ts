import AsyncStorage from "@react-native-async-storage/async-storage";
import { beforeEach, describe, expect, it } from "vitest";
import { useTutorialStore } from "./tutorial";

beforeEach(() => {
	useTutorialStore.setState({ done: false });
});

describe("the feed tutorial", () => {
	it("is owed to a buyer who has not seen it", () => {
		expect(useTutorialStore.getState().done).toBe(false);
	});

	it("does not come back once finished or skipped", () => {
		useTutorialStore.getState().finish();
		expect(useTutorialStore.getState().done).toBe(true);
	});

	it("owes the way back to who learned the way on before it was told", async () => {
		await AsyncStorage.setItem(
			"percho-v3:feed-tutorial:v4",
			JSON.stringify({ state: { done: true, stepsDone: true }, version: 0 }),
		);
		await useTutorialStore.persist.rehydrate();
		expect(useTutorialStore.getState().backDone).toBe(false);
		useTutorialStore.getState().finishBack();
		await useTutorialStore.persist.rehydrate();
		expect(useTutorialStore.getState().backDone).toBe(true);
	});

	it("keeps that a place opened by itself was swiped on from", async () => {
		await AsyncStorage.setItem(
			"percho-v3:feed-tutorial:v4",
			JSON.stringify({ state: { done: true, stepsDone: true }, version: 0 }),
		);
		await useTutorialStore.persist.rehydrate();
		expect(useTutorialStore.getState().ownNextDone).toBe(false);
		useTutorialStore.getState().finishOwnNext();
		await useTutorialStore.persist.rehydrate();
		expect(useTutorialStore.getState().ownNextDone).toBe(true);
	});

	it("reads back what a build with the Search walk-through kept", async () => {
		useTutorialStore.setState({ hydrated: false });
		await AsyncStorage.setItem(
			"percho-v3:feed-tutorial:v4",
			JSON.stringify({
				state: {
					done: true,
					stepsDone: true,
					searchDone: true,
					agentStepsDone: false,
				},
				version: 0,
			}),
		);
		await useTutorialStore.persist.rehydrate();
		const kept = useTutorialStore.getState();
		expect(kept.hydrated).toBe(true);
		expect(kept.done).toBe(true);
		expect(kept.stepsDone).toBe(true);
		expect(kept.agentStepsDone).toBe(false);
	});
});
