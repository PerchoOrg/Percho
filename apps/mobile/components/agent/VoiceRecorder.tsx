/**
 * Two recordings that make an agent's voice (phase440): a short sample read
 * from the screen, then Google's consent statement, word for word. Gemini
 * voice replication wants both from the same adult, 10–30 s for the sample,
 * WAV — recorded here as 24 kHz mono 16-bit linear PCM so nothing needs
 * converting.
 *
 * This file imports expo-audio, a NATIVE module builds before 1.1.2 (23) do
 * not have; `app/agent/voice.tsx` loads it with a dynamic import so an older
 * build says "update the app" instead of failing.
 */
import {
	AudioQuality,
	IOSOutputFormat,
	type RecordingOptions,
	requestRecordingPermissionsAsync,
	setAudioModeAsync,
	useAudioRecorder,
	useAudioRecorderState,
} from "expo-audio";
import { useEffect, useState } from "react";
import {
	ActivityIndicator,
	Pressable,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { voiceLog } from "../../lib/agent/voice-log";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Google's consent statement for US English — it must be read exactly. */
export const CONSENT_STATEMENT =
	"I am the owner of this voice and I consent to Google using this voice to create a synthetic voice model.";

const WAV: RecordingOptions = {
	extension: ".wav",
	sampleRate: 24000,
	numberOfChannels: 1,
	bitRate: 384000,
	isMeteringEnabled: false,
	android: {
		extension: ".wav",
		outputFormat: "default",
		audioEncoder: "default",
	},
	ios: {
		extension: ".wav",
		outputFormat: IOSOutputFormat.LINEARPCM,
		audioQuality: AudioQuality.MAX,
		sampleRate: 24000,
		linearPCMBitDepth: 16,
		linearPCMIsBigEndian: false,
		linearPCMIsFloat: false,
	},
	web: {},
};

type Take = { uri: string; seconds: number };

/** A copy of a finished take in the app's documents, named for its step. */
async function keep(uri: string, step: "sample" | "consent"): Promise<string> {
	const fs = await import("expo-file-system/legacy");
	const to = `${fs.documentDirectory}voice-${step}-${Date.now()}.wav`;
	await fs.copyAsync({ from: uri, to });
	return to;
}

export function VoiceRecorder(props: {
	sampleText: string;
	busy: boolean;
	onDone: (sample: Take, consent: Take) => void;
}) {
	const recorder = useAudioRecorder(WAV);
	const state = useAudioRecorderState(recorder, 200);
	const [step, setStep] = useState<"sample" | "consent">("sample");
	const [sample, setSample] = useState<Take | null>(null);
	const [error, setError] = useState<string | null>(null);
	const seconds = Math.floor((state.durationMillis ?? 0) / 1000);
	const limits = step === "sample" ? { min: 10, max: 30 } : { min: 3, max: 20 };

	useEffect(() => {
		void requestRecordingPermissionsAsync().then((p) => {
			if (!p.granted)
				setError("Percho needs the microphone to record your voice.");
		});
	}, []);

	// Stop at the limit, so a sample is never longer than Google takes.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `stop` reads the latest recorder; only the clock should trigger this.
	useEffect(() => {
		if (state.isRecording && seconds >= limits.max) void stop();
	}, [seconds]);

	const start = async () => {
		setError(null);
		voiceLog(`record ${step}`);
		await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
		await recorder.prepareToRecordAsync();
		recorder.record();
	};

	const stop = async () => {
		voiceLog(`stop ${step} at ${seconds}s`);
		await recorder.stop();
		await setAudioModeAsync({ allowsRecording: false });
		const recorded = recorder.uri;
		if (!recorded) {
			setError("Nothing was recorded. Try again.");
			return;
		}
		if (seconds < limits.min) {
			setError(`A little longer, please — at least ${limits.min} seconds.`);
			return;
		}
		// Kept under a name of its own before the recorder is prepared again:
		// the second take may reuse the first one's file (phase458).
		const uri = await keep(recorded, step);
		voiceLog(`kept ${step} → ${uri.split("/").pop()}`);
		const take = { uri, seconds };
		if (step === "sample") {
			setSample(take);
			setStep("consent");
		} else if (sample) {
			props.onDone(sample, take);
		}
	};

	return (
		<View style={styles.wrap}>
			<Text style={styles.step}>
				{step === "sample" ? "1 OF 2 · YOUR VOICE" : "2 OF 2 · YOUR CONSENT"}
			</Text>
			<Text style={styles.read}>
				“{step === "sample" ? props.sampleText : CONSENT_STATEMENT}”
			</Text>
			<Text style={styles.hint}>
				{step === "sample"
					? "Read it out in your normal voice, somewhere quiet. 10 to 30 seconds."
					: "Google asks you to say this, word for word, in the same voice."}
			</Text>
			<View style={styles.spacer} />
			{props.busy ? (
				<View style={styles.center}>
					<ActivityIndicator color={colors.onCard} />
					<Text style={styles.status}>Making your voice…</Text>
				</View>
			) : (
				<View style={styles.center}>
					<Pressable
						onPress={() => void (state.isRecording ? stop() : start())}
						style={styles.ring}
						accessibilityRole="button"
						accessibilityLabel={
							state.isRecording ? "Stop recording" : "Start recording"
						}
					>
						<View
							style={state.isRecording ? styles.stopSquare : styles.recDot}
						/>
					</Pressable>
					<Text style={styles.status}>
						{state.isRecording
							? `Recording · ${seconds}s — tap to stop`
							: "Tap to record"}
					</Text>
				</View>
			)}
			{error ? <Text style={styles.error}>{error}</Text> : null}
		</View>
	);
}

const styles = StyleSheet.create({
	wrap: { flex: 1 },
	step: { ...textStyles.caption, color: colors.onCardDim, marginTop: 18 },
	read: {
		...textStyles.title2,
		fontSize: 26,
		lineHeight: 37,
		color: colors.onCard,
		marginTop: 12,
	},
	hint: { ...textStyles.footnote, color: colors.onCardDim, marginTop: 14 },
	spacer: { flex: 1 },
	center: { alignItems: "center", gap: 10, marginBottom: 24 },
	ring: {
		width: 74,
		height: 74,
		borderRadius: radii.pill,
		borderWidth: 3,
		borderColor: colors.onCard,
		alignItems: "center",
		justifyContent: "center",
	},
	recDot: {
		width: 56,
		height: 56,
		borderRadius: 28,
		backgroundColor: colors.neg,
	},
	stopSquare: {
		width: 26,
		height: 26,
		borderRadius: 6,
		backgroundColor: colors.neg,
	},
	status: { ...textStyles.footnote, color: colors.onCardDim },
	error: {
		...textStyles.footnote,
		color: colors.neg,
		textAlign: "center",
		marginBottom: 12,
	},
});
