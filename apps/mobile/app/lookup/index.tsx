/**
 * `/lookup` — Look up a home (phase977), from the Agent tab. A client sends
 * their agent a Zillow link; the agent pastes it here (or types an address)
 * and sees which community the home is in (`/lookup/result`).
 *
 * The address is read out of the link's own words before anything is asked
 * (`@percho/shared/lookup`), so the agent sees what will be looked up. The
 * last few lookups stay below, for the client's next question about the
 * same home. Pasting is the text field's own: a Paste button would need a
 * native module this build does not carry.
 */
import { lookupInput } from "@percho/shared/lookup";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { PlaceRow } from "../../components/PlaceRow";
import { PageBar, PageTitle } from "../../components/page-bar/PageBar";
import { LOOKUP } from "../../lib/agent/words";
import { useAuthStore } from "../../state/auth";
import { useLookupsStore } from "../../state/lookups";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export default function LookupScreen() {
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const mine = useLookupsStore((s) => s.userId === userId);
	const recent = useLookupsStore((s) => s.recent);
	const [text, setText] = useState("");
	const read = lookupInput(text);

	const go = (q: string) =>
		router.push({ pathname: "/lookup/result", params: { q, from: "agent" } });

	return (
		<View style={styles.screen}>
			<PageBar onBack={() => router.back()} />
			<ScrollView
				contentContainerStyle={styles.body}
				keyboardShouldPersistTaps="handled"
			>
				<PageTitle flush>{LOOKUP.open}</PageTitle>
				<TextInput
					style={styles.input}
					value={text}
					onChangeText={setText}
					placeholder={LOOKUP.placeholder}
					placeholderTextColor={colors.ink3}
					autoFocus
					autoCapitalize="none"
					autoCorrect={false}
					clearButtonMode="while-editing"
					returnKeyType="search"
					onSubmitEditing={() => {
						if (read) go(text);
					}}
				/>
				{read ? (
					<PlaceRow
						style={styles.found}
						lines={{
							name: read.address,
							where: read.fromLink
								? "Read from the link"
								: "Look up this address",
							figures: [],
						}}
						onPress={() => go(text)}
					/>
				) : (
					<View style={styles.formats}>
						<Text style={styles.formatsHead}>
							{text.trim().length > 0
								? "That isn’t a link or an address we can read. This works:"
								: "This works:"}
						</Text>
						{LOOKUP.formats.map((f) => (
							<Text key={f} style={styles.format}>
								· {f}
							</Text>
						))}
					</View>
				)}

				{mine && recent.length > 0 ? (
					<>
						<Text style={styles.head}>Recent</Text>
						{recent.map((r, i) => (
							<PlaceRow
								key={r.line}
								rule={i > 0}
								{...(r.cover ? { imageUrl: r.cover } : {})}
								dim={!r.filmed}
								lines={{ name: r.line, where: r.where, figures: [] }}
								onPress={() => go(r.q)}
							/>
						))}
					</>
				) : null}
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { paddingHorizontal: 20, paddingBottom: 40 },
	input: {
		...textStyles.body,
		color: colors.ink,
		backgroundColor: colors.surface2,
		borderRadius: radii.tile,
		paddingHorizontal: 14,
		paddingVertical: 12,
		marginTop: 4,
	},
	found: { marginTop: 8 },
	formats: { marginTop: 12, gap: 4 },
	formatsHead: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink2,
	},
	format: { ...textStyles.footnote, color: colors.ink2 },
	head: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 24,
		marginBottom: 4,
	},
});
