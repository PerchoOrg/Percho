/**
 * TourRequestSheet — what "Request a tour" opens (phase C).
 *
 * Until now the dock's primary CTA only enqueued a telemetry event; this
 * sheet makes it a lead. It POSTs the web app's existing `/api/leads`
 * endpoint (validation, agent routing and the notification email all live
 * server-side — see `leadsUrl()` in `lib/api/base.ts`), tagged
 * `source: "mobile_tour"`.
 *
 * It takes no account (phase1614): signed in, the email is filled in from the
 * session, and the session goes along so the request reaches the agent the
 * buyer is with; signed out, the list the phone opened last names that agent.
 * Overlay pattern matches the page's other overlays (PhotoGrid): mounted only
 * while open.
 */
import { useState } from "react";
import {
	ActivityIndicator,
	KeyboardAvoidingView,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { leadsUrl } from "../../../lib/api/base";
import { useBackKey } from "../../../lib/back-key";
import { firstName } from "../../../lib/messages/thread";
import { supabase } from "../../../lib/supabase";
import { useAuthStore } from "../../../state/auth";
import { useLastPick } from "../../../state/last-pick";
import { explore, exploreRadii, radii } from "../../../theme/tokens";
import { Text, TextInput } from "../../Text";

export interface TourRequestSheetProps {
	listingId: string;
	address: string;
	onClose: () => void;
}

type Phase = "form" | "sending" | "sent";

export function TourRequestSheet(props: TourRequestSheetProps) {
	const { listingId, address, onClose } = props;
	const insets = useSafeAreaInsets();
	const sessionEmail = useAuthStore((s) => s.session?.user.email ?? "");

	const [name, setName] = useState("");
	const [email, setEmail] = useState(sessionEmail);
	const [phone, setPhone] = useState("");
	const [message, setMessage] = useState("");
	const [phase, setPhase] = useState<Phase>("form");
	/** Who has the request, by first name, where the server says. */
	const [agent, setAgent] = useState<string | null>(null);
	useBackKey(true, () => {
		if (phase !== "sending") onClose();
	});
	const [error, setError] = useState<string | null>(null);

	const submit = async () => {
		if (name.trim().length === 0) {
			setError("Please tell the agent your name.");
			return;
		}
		if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
			setError("That doesn't look like an email address.");
			return;
		}
		setError(null);
		setPhase("sending");
		try {
			const { data } = await supabase()
				.auth.getSession()
				.catch(() => ({ data: { session: null } }));
			const token = data.session?.access_token;
			const res = await fetch(leadsUrl(), {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					...(token ? { Authorization: `Bearer ${token}` } : {}),
				},
				body: JSON.stringify({
					listing_id: listingId,
					name: name.trim(),
					email: email.trim().toLowerCase(),
					phone: phone.trim() || null,
					message: message.trim() || null,
					source: "mobile_tour",
					pick_code: useLastPick.getState().code,
				}),
			});
			if (!res.ok) throw new Error(String(res.status));
			const sent = (await res.json().catch(() => ({}))) as { agent?: string };
			setAgent(sent.agent ? firstName(sent.agent) : null);
			setPhase("sent");
		} catch {
			setPhase("form");
			setError(
				"Couldn't send the request. Check your connection and try again.",
			);
		}
	};

	return (
		<View style={[StyleSheet.absoluteFill, styles.over]}>
			<Pressable
				style={styles.backdrop}
				onPress={phase === "sending" ? undefined : onClose}
				accessibilityLabel="Close"
			/>
			<KeyboardAvoidingView
				behavior="padding"
				style={styles.kav}
				pointerEvents="box-none"
			>
				<View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
					<Pressable
						style={styles.close}
						onPress={phase === "sending" ? undefined : onClose}
						hitSlop={12}
						accessibilityRole="button"
						accessibilityLabel="Close"
					>
						<Text style={styles.closeGlyph}>✕</Text>
					</Pressable>
					{phase === "sent" ? (
						<>
							<Text style={styles.title}>Request sent</Text>
							<Text style={styles.sub}>
								{agent
									? `${agent} will reach out about ${address} shortly.`
									: `An agent will reach out about ${address} shortly.`}
							</Text>
							<Pressable style={styles.cta} onPress={onClose}>
								<Text style={styles.ctaTxt}>Done</Text>
							</Pressable>
						</>
					) : (
						<>
							<Text style={styles.title}>Request a tour</Text>
							<Text style={styles.sub}>{address}</Text>
							<TextInput
								style={styles.input}
								value={name}
								onChangeText={setName}
								placeholder="Your name"
								placeholderTextColor={explore.muted}
								autoComplete="name"
								editable={phase === "form"}
							/>
							<TextInput
								style={styles.input}
								value={email}
								onChangeText={setEmail}
								placeholder="Email"
								placeholderTextColor={explore.muted}
								keyboardType="email-address"
								autoCapitalize="none"
								autoComplete="email"
								editable={phase === "form"}
							/>
							<TextInput
								style={styles.input}
								value={phone}
								onChangeText={setPhone}
								placeholder="Phone (optional)"
								placeholderTextColor={explore.muted}
								keyboardType="phone-pad"
								autoComplete="tel"
								editable={phase === "form"}
							/>
							<TextInput
								style={[styles.input, styles.inputMultiline]}
								value={message}
								onChangeText={setMessage}
								placeholder="Anything the agent should know? (optional)"
								placeholderTextColor={explore.muted}
								multiline
								editable={phase === "form"}
							/>
							{error ? <Text style={styles.error}>{error}</Text> : null}
							<Pressable
								style={[styles.cta, phase === "sending" && styles.ctaDisabled]}
								onPress={submit}
								disabled={phase === "sending"}
								accessibilityRole="button"
							>
								{phase === "sending" ? (
									<ActivityIndicator color={explore.surface} />
								) : (
									<Text style={styles.ctaTxt}>Send request</Text>
								)}
							</Pressable>
						</>
					)}
				</View>
			</KeyboardAvoidingView>
		</View>
	);
}

const styles = StyleSheet.create({
	// Over the page's own bottom bar (`ActionDock`, zIndex 9).
	over: { zIndex: 10 },
	backdrop: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
		backgroundColor: "rgba(8,16,13,0.45)",
	},
	kav: { flex: 1, justifyContent: "flex-end" },
	sheet: {
		backgroundColor: explore.surface,
		borderTopLeftRadius: exploreRadii.card,
		borderTopRightRadius: exploreRadii.card,
		paddingHorizontal: 20,
		paddingTop: 20,
		gap: 10,
	},
	close: {
		position: "absolute",
		top: 14,
		right: 14,
		zIndex: 1,
		width: 30,
		height: 30,
		borderRadius: 15,
		backgroundColor: explore.chip,
		alignItems: "center",
		justifyContent: "center",
	},
	closeGlyph: { fontSize: 14, fontWeight: "600", color: explore.ink2 },
	title: { fontSize: 20, fontWeight: "700", color: explore.ink },
	sub: { fontSize: 15, color: explore.ink2, marginBottom: 6 },
	input: {
		backgroundColor: explore.chip,
		borderRadius: radii.btn,
		paddingHorizontal: 14,
		paddingVertical: 12,
		fontSize: 15,
		color: explore.ink,
	},
	inputMultiline: { minHeight: 72, textAlignVertical: "top" },
	error: { fontSize: 14, color: explore.negInk },
	cta: {
		backgroundColor: explore.brand,
		borderRadius: radii.pill,
		minHeight: 50,
		alignItems: "center",
		justifyContent: "center",
		marginTop: 4,
	},
	ctaDisabled: { opacity: 0.6 },
	ctaTxt: { fontSize: 16, fontWeight: "600", color: explore.surface },
});
