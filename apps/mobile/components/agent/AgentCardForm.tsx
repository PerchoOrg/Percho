/**
 * The agent's card as a form (phase935, out of `app/agent/join.tsx`): the
 * photo once the card exists, name, brokerage, phone, email, licence, Save.
 *
 * Two homes: `/agent/join`, where an account becomes an agent, and the
 * Account page, where an agent edits it in place (owner 2026-12-10: 「如果是
 * agent 直接显示agent card的内容不要再加一层」 — until then Account had an
 * "Agent card" row that opened `/agent/join`).
 *
 * The owner's rules (2026-11-28): name and brokerage, and a phone OR an email
 * — 「手机邮箱也可以」 — with the licence number optional. The photo is the
 * card's (phase471, 「照片是系统设置」), stored against it, so it shows only
 * once the card exists.
 *
 * An existing card's Save is dim until a field differs from what is stored —
 * after a save the store holds the new card, so it dims again: that is the
 * sign the save took.
 */
import { type ReactNode, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
	Pressable,
	StyleSheet,
	Text,
	TextInput,
	type TextInputProps,
	View,
} from "react-native";
import {
	type AgentCard,
	finishPhoto,
	joinAsAgent,
	problem,
	startPhoto,
} from "../../lib/agent/api";
import { pickPhoto, uploadJpeg } from "../../lib/agent/device";
import { nameInitials } from "../../lib/you/initial";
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

export function AgentCardForm({
	header,
	cta,
	onSaved,
}: {
	/** Drawn between the photo and the fields — the join screen's title. */
	header?: ReactNode;
	cta: string;
	/** After the server took it; `before` is the card there was, if any. */
	onSaved?: (before: AgentCard | null) => void;
}) {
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
	const [photoBusy, setPhotoBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const changed =
		!current ||
		name.trim() !== current.name ||
		brokerage.trim() !== (current.brokerage ?? "") ||
		phone.trim() !== (current.phone ?? "") ||
		email.trim() !== (current.email ?? "") ||
		licence.trim() !== (current.licence ?? "");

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
		const before = current;
		if (session) setAgent(session.user.id, r.data.agent);
		onSaved?.(before);
	};

	return (
		<View>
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
								{nameInitials(current.name)}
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

			{header}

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
				style={[styles.cta, (busy || !changed) && styles.ctaDisabled]}
				onPress={save}
				disabled={busy || !changed}
				accessibilityRole="button"
			>
				{busy ? (
					<ActivityIndicator color={colors.onCard} />
				) : (
					<Text style={styles.ctaTxt}>{cta}</Text>
				)}
			</Pressable>
			{error ? <Text style={styles.error}>{error}</Text> : null}
		</View>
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
