/**
 * The VIDEOS row on a community's page (phase515): one tile per film the
 * community has — Percho's own, then each agent's Neighborhood Spotlight —
 * and, under it, the card of the agent whose film is playing. Drawn only for
 * a community with more than one film (`listedFilms`).
 *
 * Owner 2026-12-01: 「同一个小区可以允许多个视频 包括平台的」, shown 「放小区页里」
 * (`/demos/community-videos-v1`). The feed card is untouched.
 */
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { contactAgent } from "../../lib/agent/contact";
import type { CommunityFilmDTO } from "../../lib/community/detail-dto";
import { filmCaption } from "../../lib/community/films";
import type { AskPlace } from "../../state/ask";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

const TILE_W = 96;
const TILE_H = 128;

function initials(name: string): string {
	return name
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((w) => w.charAt(0).toUpperCase())
		.join("");
}

function Face({
	name,
	photoUrl,
	size,
}: {
	name: string;
	photoUrl: string | null;
	size: number;
}) {
	const shape = { width: size, height: size, borderRadius: size / 2 };
	return photoUrl ? (
		<Image source={{ uri: photoUrl }} style={shape} />
	) : (
		<View style={[shape, styles.initials]}>
			<Text style={styles.initialsTxt}>{initials(name)}</Text>
		</View>
	);
}

export function CommunityFilms({
	films,
	playing,
	place,
	onPick,
}: {
	films: readonly CommunityFilmDTO[];
	playing: CommunityFilmDTO;
	/** The community, for a message to the agent from here. */
	place: AskPlace;
	onPick: (film: CommunityFilmDTO) => void;
}) {
	const by = playing.by;
	return (
		<View>
			<Text style={styles.head}>{`Videos · ${films.length}`}</Text>
			<ScrollView
				horizontal
				showsHorizontalScrollIndicator={false}
				contentContainerStyle={styles.row}
			>
				{films.map((f) => {
					const on = f === playing;
					const { title, sub } = filmCaption(f);
					return (
						<Pressable
							key={f.videoUrl}
							onPress={() => onPick(f)}
							style={styles.tile}
							accessibilityRole="button"
							accessibilityState={{ selected: on }}
							accessibilityLabel={
								f.spotlight
									? `Play ${title}'s Spotlight`
									: "Play Percho's video"
							}
						>
							<View style={[styles.pic, on && styles.picOn]}>
								<Image source={{ uri: f.posterUrl }} style={styles.poster} />
								<View style={styles.badge}>
									{f.by ? (
										<View style={styles.faceRing}>
											<Face
												name={f.by.name}
												photoUrl={f.by.photoUrl}
												size={28}
											/>
										</View>
									) : !f.spotlight ? (
										<Text style={styles.percho}>Percho</Text>
									) : null}
								</View>
							</View>
							<Text style={styles.title} numberOfLines={1}>
								{title}
							</Text>
							<Text style={styles.sub} numberOfLines={1}>
								{on ? "Playing" : (sub ?? " ")}
							</Text>
						</Pressable>
					);
				})}
			</ScrollView>

			{by && (
				<View style={styles.by}>
					<Face name={by.name} photoUrl={by.photoUrl} size={42} />
					<View style={styles.byText}>
						<Text style={styles.byName} numberOfLines={1}>
							{by.name}
						</Text>
						{!!by.brokerage && (
							<Text style={styles.sub} numberOfLines={1}>
								{by.brokerage}
							</Text>
						)}
					</View>
					<Pressable
						onPress={() => contactAgent(by, place)}
						style={({ pressed }) => [styles.contact, pressed && styles.pressed]}
						accessibilityRole="button"
						accessibilityLabel={`Contact ${by.name}`}
					>
						<Text style={styles.contactTxt}>Contact</Text>
					</Pressable>
				</View>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	head: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 18,
		marginBottom: 10,
	},
	row: { gap: 10 },
	tile: { width: TILE_W },
	pic: {
		width: TILE_W,
		height: TILE_H,
		borderRadius: 14,
		borderWidth: 3,
		borderColor: "transparent",
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	picOn: { borderColor: colors.band },
	poster: { width: "100%", height: "100%" },
	badge: { position: "absolute", left: 5, bottom: 5 },
	faceRing: {
		borderRadius: 16,
		borderWidth: 2,
		borderColor: colors.onBand,
	},
	percho: {
		...textStyles.caption,
		fontSize: 11,
		color: colors.onBand,
		backgroundColor: colors.band,
		paddingHorizontal: 8,
		paddingVertical: 3,
		borderRadius: 10,
		overflow: "hidden",
	},
	title: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
		marginTop: 6,
	},
	sub: { ...textStyles.footnote, fontSize: 13, color: colors.ink2 },
	initials: {
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.ink2,
	},
	initialsTxt: { fontSize: 12, fontWeight: "700", color: colors.onBand },
	by: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		marginTop: 14,
		padding: 10,
		borderRadius: 16,
		backgroundColor: colors.surface2,
	},
	byText: { flex: 1 },
	byName: { ...textStyles.headline, color: colors.ink },
	contact: {
		minHeight: 38,
		paddingHorizontal: 16,
		borderRadius: 19,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.cta,
	},
	pressed: { backgroundColor: colors.accentDeep },
	contactTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.onBand,
	},
});
