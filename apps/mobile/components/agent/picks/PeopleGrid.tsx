/**
 * Who picked what (phase1636, `/demos/picks-who-opened-v2` part 4; owner,
 * 2026-12-31: 「要单独记录、单独呈现」): a row a place, a column a person, so
 * nobody's answer stands over another's. The places stay put as the people are
 * pulled aside. A name opens that person's page, with everything they said.
 * Under it, what each wrote.
 */
import { router } from "expo-router";
import {
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from "react-native";
import type { PickDetail } from "../../../lib/agent/api";
import { type Person, notesOf, peopleOf } from "../../../lib/agent/people";
import { initials } from "../../../lib/agent/picks";
import { coverWideUrl } from "../../../lib/api/base";
import { colors, explore, redline } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

/** Both sides of the grid keep these heights, so a row is one row. */
const HEAD = 62;
const ROW = 62;
const COLUMN = 58;
/** The page's own margin. */
const EDGE = 20;

const MARK = {
	like: { text: "♥", color: redline.saved, said: "Liked" },
	maybe: { text: "?", color: colors.accent, said: "Maybe" },
	pass: { text: "✕", color: colors.ink, said: "Not for them" },
} as const;

const open = (p: Person) =>
	router.push({ pathname: "/agent/clients/[id]", params: { id: p.id } });

export function PeopleGrid({ pick }: { pick: PickDetail }) {
	const { width } = useWindowDimensions();
	const people = peopleOf(pick);
	const notes = notesOf(pick);
	// The places take what the people leave, but never less than a name needs.
	const room = width - EDGE * 2;
	const names = Math.max(room * 0.44, room - COLUMN * people.length);
	const column = Math.max(COLUMN, (room - names) / Math.max(1, people.length));
	return (
		<>
			<View style={s.grid}>
				<View style={{ width: names }}>
					<View style={s.head} />
					{pick.places.map((p) => (
						<View key={p.id} style={s.place}>
							<Image
								resizeMethod="resize"
								source={{ uri: coverWideUrl(p.cover) }}
								style={s.cover}
							/>
							<Text style={s.name} numberOfLines={2}>
								{p.name}
							</Text>
						</View>
					))}
				</View>
				<ScrollView horizontal showsHorizontalScrollIndicator={false}>
					{people.map((who) => (
						<Pressable
							key={who.id}
							style={({ pressed }) => [
								{ width: column },
								pressed && who.opens && s.down,
							]}
							onPress={() => open(who)}
							disabled={!who.opens}
							accessibilityRole="button"
							accessibilityLabel={`${who.label}. ${pick.places
								.map((p) => {
									const a = who.answers[p.id]?.answer;
									return `${p.name}: ${a ? MARK[a].said : "no answer"}`;
								})
								.join(". ")}`}
						>
							<View style={s.head}>
								<View style={s.avatar}>
									<Text style={s.initials}>{initials(who.label)}</Text>
								</View>
								<Text style={s.who} numberOfLines={1}>
									{who.label}
								</Text>
							</View>
							{pick.places.map((p) => {
								const answer = who.answers[p.id]?.answer;
								const mark = answer ? MARK[answer] : null;
								return (
									<View key={p.id} style={s.cell}>
										<Text
											style={[s.mark, { color: mark?.color ?? colors.ink3 }]}
										>
											{mark?.text ?? "–"}
										</Text>
									</View>
								);
							})}
						</Pressable>
					))}
				</ScrollView>
			</View>
			{notes.length > 0 ? (
				<>
					<Text style={s.section}>Notes</Text>
					{notes.map((n) => (
						<Pressable
							key={`${n.who.id} ${n.place}`}
							style={({ pressed }) => [
								s.note,
								pressed && n.who.opens && s.down,
							]}
							onPress={() => open(n.who)}
							disabled={!n.who.opens}
							accessibilityRole="button"
						>
							<View style={s.small}>
								<Text style={s.initials}>{initials(n.who.label)}</Text>
							</View>
							<View style={s.noteText}>
								<Text style={s.about}>
									<Text style={s.by}>{n.who.label}</Text> on {n.place}
									{n.reason ? ` · ${n.reason}` : ""}
								</Text>
								{n.note ? <Text style={s.quote}>“{n.note}”</Text> : null}
							</View>
						</Pressable>
					))}
				</>
			) : null}
		</>
	);
}

const rule = {
	borderTopWidth: StyleSheet.hairlineWidth,
	borderTopColor: colors.border,
} as const;

const s = StyleSheet.create({
	grid: {
		flexDirection: "row",
		marginTop: 16,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	head: { height: HEAD, alignItems: "center", gap: 4, paddingHorizontal: 3 },
	place: {
		height: ROW,
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingRight: 8,
		...rule,
	},
	cover: {
		width: 44,
		height: 44,
		borderRadius: 9,
		backgroundColor: colors.surface2,
	},
	name: {
		...textStyles.headline,
		fontSize: 15,
		lineHeight: 19,
		color: colors.ink,
		flex: 1,
		minWidth: 0,
	},
	avatar: {
		width: 34,
		height: 34,
		borderRadius: 17,
		backgroundColor: explore.posBg,
		alignItems: "center",
		justifyContent: "center",
	},
	initials: {
		...textStyles.footnote,
		fontSize: 12,
		fontWeight: "700",
		color: colors.accent,
	},
	who: {
		...textStyles.footnote,
		fontSize: 12.5,
		fontWeight: "600",
		color: colors.ink,
	},
	cell: {
		height: ROW,
		alignItems: "center",
		justifyContent: "center",
		...rule,
	},
	mark: { fontSize: 20, fontWeight: "700" },
	down: { opacity: 0.6 },
	section: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 26,
		marginBottom: 6,
	},
	note: { flexDirection: "row", gap: 10, paddingVertical: 8 },
	small: {
		width: 30,
		height: 30,
		borderRadius: 15,
		backgroundColor: explore.posBg,
		alignItems: "center",
		justifyContent: "center",
	},
	noteText: { flex: 1, minWidth: 0 },
	about: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	by: { fontWeight: "700", color: colors.ink },
	quote: {
		...textStyles.body,
		fontSize: 15,
		lineHeight: 21,
		color: colors.ink,
		marginTop: 1,
	},
});
