/**
 * `/agent/join` — "I'm an agent" (phase426). One screen that turns the
 * signed-in account into an agent: the card buyers see under the agent's
 * Spotlights. Reached from the You tab's ACCOUNT card; the same screen edits
 * the card later.
 *
 * The owner's rules (2026-11-28): name and brokerage, and a phone OR an email
 * — 「手机邮箱也可以」 — with the licence number optional.
 */
import { router } from "expo-router";
import { useState } from "react";
import {
	ActivityIndicator,
	KeyboardAvoidingView,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	type TextInputProps,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { joinAsAgent, problem } from "../../lib/agent/api";
import { SPOTLIGHT } from "../../lib/agent/words";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

function Field(props: TextInputProps & { label: string }) {
	const { label, ...input } = props;
	return (
		<View style={styles.field}>
			<Text style={styles.fieldLabel}>{label}</Text>
			<TextInput
				style={styles.fieldInput}
				placeholderTextColor={colors.ink3}
				autoCorrect={false}
				{...input}
			/>
		</View>
	);
}

export default function JoinScreen() {
	const insets = useSafeAreaInsets();
	const session = useAuthStore((s) => s.session);
	const current = useAgentStore((s) => s.agent);
	const setAgent = useAgentStore((s) => s.setAgent);

	const [name, setName] = useState(current?.name ?? "");
	const [brokerage, setBrokerage] = useState(current?.brokerage ?? "");
	const [phone, setPhone] = useState(current?.phone ?? "");
	const [email, setEmail] = useState(
		current?.email ?? session?.user.email ?? "",
	);
	const [licence, setLicence] = useState(current?.licence ?? "");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const save = async () => {
		if (name.trim().length < 2 || brokerage.trim().length < 2) {
			setError("Add your name and your brokerage.");
			return;
		}
		if (!phone.trim() && !email.trim()) {
			setError("Add a phone number or an email so buyers can reach you.");
			return;
		}
		setError(null);
		setBusy(true);
		const r = await joinAsAgent({
			name: name.trim(),
			brokerage: brokerage.trim(),
			phone: phone.trim() || null,
			email: email.trim() || null,
			licence: licence.trim() || null,
		});
		setBusy(false);
		if (!r.ok) {
			setError(
				r.status === 400 ? "Check the phone number and the email." : problem(r),
			);
			return;
		}
		if (session) setAgent(session.user.id, r.data.agent);
		// A first sign-up goes straight on to the first Spotlight; an edit
		// goes back to where it came from.
		if (current) router.back();
		else router.replace("/agent/new");
	};

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior={Platform.OS === "ios" ? "padding" : undefined}
		>
			<ScrollView
				contentContainerStyle={{
					paddingTop: insets.top + 8,
					paddingBottom: insets.bottom + 24,
					paddingHorizontal: 24,
				}}
				keyboardShouldPersistTaps="handled"
			>
				<Pressable
					style={styles.cancel}
					onPress={() => router.back()}
					accessibilityRole="button"
				>
					<Text style={styles.cancelTxt}>Cancel</Text>
				</Pressable>

				<Text style={styles.title}>Tell buyers who you are</Text>
				<Text style={styles.sub}>
					This is the card under your {SPOTLIGHT.one.toLowerCase()}s. Buyers who
					contact you from it reach you directly.
				</Text>

				<Field
					label="Name"
					value={name}
					onChangeText={setName}
					autoComplete="name"
					textContentType="name"
				/>
				<Field
					label="Brokerage"
					value={brokerage}
					onChangeText={setBrokerage}
					autoComplete="organization"
				/>
				<Field
					label="Phone"
					value={phone}
					onChangeText={setPhone}
					keyboardType="phone-pad"
					autoComplete="tel"
					textContentType="telephoneNumber"
				/>
				<Field
					label="Email"
					value={email}
					onChangeText={setEmail}
					keyboardType="email-address"
					autoCapitalize="none"
					autoComplete="email"
					textContentType="emailAddress"
				/>
				<Text style={styles.hint}>A phone number or an email is enough.</Text>
				<Field
					label="Licence no. (optional)"
					value={licence}
					onChangeText={setLicence}
					autoCapitalize="characters"
				/>

				<Pressable
					style={[styles.cta, busy && styles.ctaDisabled]}
					onPress={save}
					disabled={busy}
					accessibilityRole="button"
				>
					{busy ? (
						<ActivityIndicator color={colors.onCard} />
					) : (
						<Text style={styles.ctaTxt}>{current ? "Save" : "Continue"}</Text>
					)}
				</Pressable>
				{error ? <Text style={styles.error}>{error}</Text> : null}
			</ScrollView>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	cancel: {
		alignSelf: "flex-end",
		minHeight: 44,
		justifyContent: "center",
		paddingHorizontal: 4,
	},
	cancelTxt: { ...textStyles.headline, color: colors.ink2 },
	title: { ...textStyles.title1, color: colors.ink, marginTop: 8 },
	sub: {
		...textStyles.body,
		color: colors.ink2,
		marginTop: 6,
		marginBottom: 22,
	},
	field: {
		backgroundColor: colors.surface,
		borderRadius: radii.btn,
		paddingHorizontal: 16,
		paddingTop: 9,
		paddingBottom: 10,
		marginBottom: 10,
	},
	fieldLabel: { ...textStyles.footnote, color: colors.ink2 },
	fieldInput: { ...textStyles.body, color: colors.ink, paddingVertical: 3 },
	hint: {
		...textStyles.footnote,
		color: colors.ink2,
		marginTop: -2,
		marginBottom: 12,
		marginLeft: 4,
	},
	cta: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 48,
		alignItems: "center",
		justifyContent: "center",
		marginTop: 14,
	},
	ctaDisabled: { opacity: 0.6 },
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	error: { ...textStyles.footnote, color: colors.neg, marginTop: 14 },
});
