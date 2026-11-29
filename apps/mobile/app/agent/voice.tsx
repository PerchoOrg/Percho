/**
 * `/agent/voice?film=<id>` — the agent records their voice once; Percho then
 * narrates their Spotlights in it (phase440; owner 2026-11-29: 「一句一句自己
 * 念不好 agent提供声音 我们帮他自动生成」).
 *
 * Two recordings (`components/agent/VoiceRecorder.tsx`): a short passage, then
 * Google's consent statement. They go to `/api/mobile/agent/voice`, which
 * makes a Gemini replicated voice; with `film` set, that Spotlight's narration
 * switches to it. The recorder is a native module loaded on demand, so a
 * build without it says to update rather than failing.
 */
import { router, useLocalSearchParams } from "expo-router";
import { type ComponentType, useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	createVoice,
	problem,
	setFilmOptions,
	voiceSlots,
} from "../../lib/agent/api";
import { voiceLog } from "../../lib/agent/voice-log";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

type Take = { uri: string; seconds: number };
type RecorderProps = {
	sampleText: string;
	busy: boolean;
	onDone: (sample: Take, consent: Take) => void;
};

/**
 * Both takes to their signed URLs, by the phone's own uploader — no base64
 * in JavaScript (phase458: on 1.1.2 (23) the app restarted at that step and
 * the request never left). True when both arrived.
 */
async function upload(
	takes: { url: string; uri: string }[],
): Promise<boolean> {
	const fs = await import("expo-file-system/legacy");
	for (const t of takes) {
		const r = await fs
			.uploadAsync(t.url, t.uri, {
				httpMethod: "PUT",
				uploadType: fs.FileSystemUploadType.BINARY_CONTENT,
				headers: { "Content-Type": "audio/wav" },
			})
			.catch((e: unknown) => {
				voiceLog(`upload threw ${String(e)}`);
				return null;
			});
		voiceLog(`upload ${t.uri.split("/").pop()} → ${r?.status ?? "none"}`);
		if (!r || r.status < 200 || r.status >= 300) return false;
	}
	return true;
}

export default function VoiceScreen() {
	const insets = useSafeAreaInsets();
	const { film } = useLocalSearchParams<{ film?: string }>();
	const agent = useAgentStore((s) => s.agent);
	const setAgent = useAgentStore((s) => s.setAgent);
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const [Recorder, setRecorder] = useState<ComponentType<RecorderProps> | null>(
		null,
	);
	const [unavailable, setUnavailable] = useState(false);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		import("../../components/agent/VoiceRecorder")
			.then((m) => setRecorder(() => m.VoiceRecorder))
			.catch(() => setUnavailable(true));
	}, []);

	const name = agent?.name.split(" ")[0] ?? "I";
	const sampleText = `Hi, I'm ${name}${agent?.brokerage ? ` with ${agent.brokerage}` : ""}. I help families find homes around here, and this is one of my favorite neighborhoods. Let me show you the streets, the parks, and the places your weekends would happen.`;

	const done = async (sample: Take, consent: Take) => {
		setBusy(true);
		voiceLog("asking for upload slots");
		const slots = await voiceSlots();
		const sent =
			slots.ok &&
			(await upload([
				{ url: slots.data.sample.url, uri: sample.uri },
				{ url: slots.data.consent.url, uri: consent.uri },
			]));
		if (!slots.ok || !sent) {
			setBusy(false);
			Alert.alert(
				"Couldn’t send your recording",
				slots.ok ? "Check your connection and try again." : problem(slots),
			);
			return;
		}
		voiceLog("making the voice");
		const r = await createVoice(
			slots.data.sample.path,
			slots.data.consent.path,
		);
		voiceLog(r.ok ? "voice made" : `voice failed ${r.status} ${r.error}`);
		if (!r.ok) {
			setBusy(false);
			Alert.alert(
				"Couldn’t make your voice",
				r.error.startsWith("voice: ")
					? `${r.error.slice(7)}\n\nTry again somewhere quiet, reading the consent exactly.`
					: problem(r),
			);
			return;
		}
		if (userId) setAgent(userId, r.data.agent);
		if (film) await setFilmOptions(film, { narration: "agent" });
		setBusy(false);
		router.back();
	};

	return (
		<View
			style={[
				styles.screen,
				{ paddingTop: insets.top + 6, paddingBottom: insets.bottom + 10 },
			]}
		>
			<View style={styles.bar}>
				<Pressable
					onPress={() => router.back()}
					hitSlop={8}
					accessibilityRole="button"
				>
					<Text style={styles.cancel}>Cancel</Text>
				</Pressable>
				<Text style={styles.title}>Your voice</Text>
				<View style={styles.barSpacer} />
			</View>
			<View style={styles.body}>
				{unavailable ? (
					<Text style={styles.msg}>
						This version of Percho can’t record yet. Update the app from
						TestFlight or the App Store.
					</Text>
				) : Recorder ? (
					<Recorder
						sampleText={sampleText}
						busy={busy}
						onDone={(a, b) => void done(a, b)}
					/>
				) : null}
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.ink },
	bar: {
		height: 40,
		flexDirection: "row",
		alignItems: "center",
		paddingHorizontal: 20,
	},
	cancel: { ...textStyles.headline, color: colors.onCard, minWidth: 64 },
	title: {
		...textStyles.headline,
		color: colors.onCard,
		flex: 1,
		textAlign: "center",
	},
	barSpacer: { minWidth: 64 },
	body: { flex: 1, paddingHorizontal: 24 },
	msg: { ...textStyles.body, color: colors.onCardDim, marginTop: 40 },
});
