/**
 * `/agent/join` — "I'm an agent" (phase426). One screen that turns the
 * signed-in account into an agent: the card buyers see under the agent's
 * Spotlights. Reached from the Account page (phase672); the same screen edits
 * the card later.
 *
 * The owner's rules (2026-11-28): name and brokerage, and a phone OR an email
 * — 「手机邮箱也可以」 — with the licence number optional.
 *
 * The agent's photo is edited here too (phase471): it is the card's, not a
 * Spotlight's — 「照片是系统设置」 — so it left the Spotlight page. It shows
 * once the card exists, since the photo is stored against it.
 *
 * Step 2 of 2 after "agent or buyer?" (phase876, `?first=1`): no Cancel and
 * no swipe — 「如果是agent 必须要注册 不能skip」. The gate
 * (`components/RoleGate.tsx`) brings it back until the card is saved. No
 * subtitle there (phase884, owner: 「不要小标题解释」).
 */
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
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
import { PageBar } from "../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../hooks/use-page-collapse";
import {
	finishPhoto,
	joinAsAgent,
	problem,
	startPhoto,
} from "../../lib/agent/api";
import { pickPhoto, uploadJpeg } from "../../lib/agent/device";
import { SPOTLIGHT } from "../../lib/agent/words";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

const TITLE = "Tell buyers who you are";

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
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const session = useAuthStore((s) => s.session);
	const current = useAgentStore((s) => s.agent);
	const setAgent = useAgentStore((s) => s.setAgent);
	const first = useLocalSearchParams<{ first?: string }>().first === "1";

	const [name, setName] = useState(current?.name ?? "");
	const [brokerage, setBrokerage] = useState(current?.brokerage ?? "");
	const [phone, setPhone] = useState(current?.phone ?? "");
	const [email, setEmail] = useState(
		current?.email ?? session?.user.email ?? "",
	);
	const [licence, setLicence] = useState(current?.licence ?? "");
	const [busy, setBusy] = useState(false);
	const [photoBusy, setPhotoBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const changePhoto = async () => {
		const uri = await pickPhoto();
		if (!uri) return;
		if (uri === "too_large") {
			Alert.alert(
				"That photo is too large",
				"Pick another, or a screenshot of this one.",
			);
			return;
		}
		setPhotoBusy(true);
		const slot = await startPhoto();
		const sent = slot.ok ? await uploadJpeg(slot.data.url, uri) : false;
		const done = slot.ok && sent ? await finishPhoto(slot.data.path) : null;
		setPhotoBusy(false);
		if (!done?.ok) {
			Alert.alert("Couldn’t save the photo", "Please try again.");
			return;
		}
		if (session) setAgent(session.user.id, done.data.agent);
	};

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
		// An edit goes back to where it came from. A first sign-up lands on
		// the Agent tab (phase890; the You tab until then), where "New picks"
		// and "New spotlight" are — making one is the agent's own tap, not
		// something sign-up opens (owner 2026-12-02: 「这个是单独的步骤和按钮，
		// 不要直接打开」; phase426–562 went on to `/agent/new`).
		if (current) {
			router.back();
			return;
		}
		if (router.canDismiss()) router.dismissAll();
		router.navigate("/(tabs)/agent");
	};

	return (
		<KeyboardAvoidingView
			style={styles.screen}
			behavior={Platform.OS === "ios" ? "padding" : undefined}
		>
			{first ? (
				<>
					<Stack.Screen options={{ gestureEnabled: false }} />
					<PageBar
						title={TITLE}
						collapsed={collapsed}
						right={<Text style={styles.step}>STEP 2 OF 2</Text>}
					/>
				</>
			) : (
				<PageBar
					onClose={() => router.back()}
					title={TITLE}
					collapsed={collapsed}
				/>
			)}
			<ScrollView
				contentContainerStyle={{
					paddingTop: 4,
					paddingBottom: insets.bottom + 24,
					paddingHorizontal: 24,
				}}
				keyboardShouldPersistTaps="handled"
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				{current ? (
					<Pressable
						style={styles.photoWrap}
						onPress={() => void changePhoto()}
						disabled={photoBusy}
						accessibilityRole="button"
						accessibilityLabel="Change your photo"
					>
						{current.photoUrl ? (
							<Image source={{ uri: current.photoUrl }} style={styles.photo} />
						) : (
							<View style={[styles.photo, styles.photoEmpty]}>
								<Text style={styles.photoInitials}>
									{current.name
										.split(/\s+/)
										.map((w) => w[0] ?? "")
										.join("")
										.slice(0, 2)
										.toUpperCase()}
								</Text>
							</View>
						)}
						{photoBusy ? (
							<ActivityIndicator color={colors.ink} />
						) : (
							<Text style={styles.photoLink}>Change photo</Text>
						)}
					</Pressable>
				) : null}

				<Text
					style={styles.title}
					onLayout={onTitleLayout}
					accessibilityRole="header"
				>
					{TITLE}
				</Text>
				{first ? (
					<View style={styles.titleGap} />
				) : (
					<Text style={styles.sub}>
						This is the card under your {SPOTLIGHT.one.toLowerCase()}s. Buyers
						who contact you from it reach you directly.
					</Text>
				)}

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
						<Text style={styles.ctaTxt}>
							{current ? "Save" : first ? "Finish" : "Continue"}
						</Text>
					)}
				</Pressable>
				{error ? <Text style={styles.error}>{error}</Text> : null}
			</ScrollView>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	photoWrap: { alignItems: "center", gap: 8, marginTop: 4, marginBottom: 14 },
	photo: { width: 84, height: 84, borderRadius: 42 },
	photoEmpty: {
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	photoInitials: { ...textStyles.title2, color: colors.ink2 },
	photoLink: { ...textStyles.headline, color: colors.accent },
	screen: { flex: 1, backgroundColor: colors.bg },
	step: { ...textStyles.caption, color: colors.ink3 },
	titleGap: { height: 22 },
	title: { ...textStyles.title1, color: colors.ink },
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
