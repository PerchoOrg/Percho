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
 * With a `cta` it has a Save button (the join screen), dim on an existing card
 * until a field differs from what is stored. Without one it saves itself
 * (the Account page, phase940; owner: 「不要有save button 默认自动保存」):
 * `AUTO_SAVE_MS` after the last keystroke, and at once if the page closes
 * first, with "Saving…" / "Saved" where the button was. What was last sent is
 * remembered, so an answer the server words differently — a blank email
 * comes back as the sign-in address — is not sent again and again.
 */
import { type ReactNode, useEffect, useRef, useState } from "react";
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
import { androidHairline } from "../android-edge";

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

/** How long typing must pause before the card saves itself. */
const AUTO_SAVE_MS = 900;

export function AgentCardForm({
	header,
	cta,
	onSaved,
}: {
	/** Drawn between the photo and the fields — the join screen's title. */
	header?: ReactNode;
	/** The Save button's words; without one the form saves itself. */
	cta?: string;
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
	const [saved, setSaved] = useState(false);

	const changed =
		!current ||
		name.trim() !== current.name ||
		brokerage.trim() !== (current.brokerage ?? "") ||
		phone.trim() !== (current.phone ?? "") ||
		email.trim() !== (current.email ?? "") ||
		licence.trim() !== (current.licence ?? "");
	const card = {
		name: name.trim(),
		brokerage: brokerage.trim(),
		phone: phone.trim() || null,
		email: email.trim() || null,
		licence: licence.trim() || null,
	};
	const key = JSON.stringify(card);
	const lastSent = useRef<string | null>(null);
	const auto = cta === undefined;
	const unsaved = auto && changed && key !== lastSent.current;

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
		// Remembered before the checks too: a card that does not pass waits
		// for the next keystroke rather than being tried again.
		lastSent.current = key;
		if (card.name.length < 2 || card.brokerage.length < 2) {
			setError("Add your name and your brokerage.");
			return;
		}
		if (!card.phone && !card.email) {
			setError("Add a phone number or an email so buyers can reach you.");
			return;
		}
		setError(null);
		setBusy(true);
		const r = await joinAsAgent(card);
		setBusy(false);
		if (!r.ok) {
			setError(
				r.status === 400 ? "Check the phone number and the email." : problem(r),
			);
			return;
		}
		const before = current;
		if (session) setAgent(session.user.id, r.data.agent);
		setSaved(true);
		onSaved?.(before);
	};

	// The latest render's save and state, for the timer and the unmount.
	const latest = useRef({ save, unsaved });
	latest.current = { save, unsaved };
	// Each keystroke restarts the wait; one save at a time, and the next one
	// goes when it is back if the fields moved on meanwhile.
	useEffect(() => {
		if (!auto || busy || !changed || key === lastSent.current) return;
		const t = setTimeout(() => void latest.current.save(), AUTO_SAVE_MS);
		return () => clearTimeout(t);
	}, [auto, busy, changed, key]);
	// Typing then leaving at once still saves.
	useEffect(
		() => () => {
			if (latest.current.unsaved) void latest.current.save();
		},
		[],
	);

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
						<Image
							resizeMethod="resize"
							source={{ uri: current.photoUrl }}
							style={styles.photo}
						/>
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
			{/* The join screen's; not on the Account page (phase942, owner:
			    「去掉account 里的 a phone number or an email is enough」). */}
			{auto ? null : (
				<Text style={styles.hint}>A phone number or an email is enough.</Text>
			)}
			<Field
				label="Licence no. (optional)"
				value={licence}
				onChangeText={setLicence}
				autoCapitalize="characters"
			/>

			{auto ? (
				<Text style={styles.status}>
					{busy || unsaved ? "Saving…" : saved ? "Saved" : " "}
				</Text>
			) : (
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
			)}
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
		...androidHairline,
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
	/** Where the button would be, on the self-saving form. */
	status: {
		...textStyles.footnote,
		color: colors.ink3,
		textAlign: "right",
		marginTop: 2,
		marginRight: 4,
	},
	ctaTxt: { ...textStyles.headline, color: colors.onCard },
	error: { ...textStyles.footnote, color: colors.neg, marginTop: 14 },
});
