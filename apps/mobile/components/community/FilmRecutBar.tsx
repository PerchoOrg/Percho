/**
 * FilmRecutBar — the owner's one Re-cut for a community's film, on its
 * Explore page (phase611; owner 2026-12-03: 「recut button不是每张图片 应该是全局的
 * 在explore页面里显示」).
 *
 * He rules on the film's photos one by one in the photo viewer — approves a
 * framing, redraws one, deletes a duplicate — and none of it reaches the film
 * until he taps this. The bar says what is waiting (shots to remove, shots to
 * re-frame), how many of the model's proposals he has not ruled on (a re-cut
 * leaves those alone, phase612) and, once tapped, that the re-cut is on its
 * way; the film itself changes a few minutes later. On a community's page and
 * a city's.
 *
 * Drawn only for the account the server says reviews photos
 * (`AgentCard.canReviewPhotos`); it asks the server nothing for anyone else.
 */
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
	type FilmChanges,
	type FilmKind,
	getFilmChanges,
	recutFilm,
} from "../../lib/agent/api";
import { changesLine } from "../../lib/community/film-recut";
import { useAgentStore } from "../../state/agent";
import { explore, fonts } from "../../theme/tokens";

export function FilmRecutBar({
	kind = "community",
	slug,
	/** Changes when the page should ask again — the photo viewer closing. */
	refreshKey,
}: {
	/** A community's film (the default) or a city's (phase612). */
	kind?: FilmKind;
	slug: string;
	refreshKey: number;
}) {
	const reviews = useAgentStore((s) => s.agent?.canReviewPhotos === true);
	const [changes, setChanges] = useState<FilmChanges | null>(null);
	const [sending, setSending] = useState(false);
	const [failed, setFailed] = useState<string | null>(null);

	const load = useCallback(async () => {
		const res = await getFilmChanges(kind, slug);
		if (res.ok) setChanges(res.data);
	}, [kind, slug]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey is the reason to ask again
	useEffect(() => {
		if (reviews) load();
	}, [reviews, load, refreshKey]);

	if (!reviews || !changes) return null;
	const waiting = changes.deleted + changes.reframed > 0;

	const recut = async () => {
		setSending(true);
		setFailed(null);
		const res = await recutFilm(kind, slug);
		setSending(false);
		if (!res.ok) {
			setFailed(
				res.error === "too_few_shots"
					? "Too few shots would be left."
					: "The re-cut did not start. Try again.",
			);
			return;
		}
		setChanges({
			deleted: 0,
			reframed: 0,
			proposals: changes.proposals ?? 0,
			busy: true,
		});
	};

	return (
		<View style={styles.bar}>
			<View style={styles.text}>
				<Text style={styles.title}>Photo review</Text>
				<Text style={styles.line}>
					{failed ??
						(changes.busy
							? "Re-cut on its way, a few minutes."
							: changesLine(changes))}
				</Text>
			</View>
			{waiting && !changes.busy && (
				<Pressable
					onPress={recut}
					disabled={sending}
					hitSlop={6}
					accessibilityRole="button"
					style={[styles.button, sending && styles.off]}
				>
					<Text style={styles.buttonText}>Re-cut video</Text>
				</Pressable>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	bar: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 12,
		marginHorizontal: 16,
		marginTop: 12,
		// The page's green name band starts flush below; without this the
		// bar's lower edge sits on it.
		marginBottom: 12,
		paddingVertical: 10,
		paddingHorizontal: 14,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: explore.brand,
	},
	text: { flex: 1, gap: 2 },
	title: {
		color: explore.brand,
		fontSize: 13,
		fontWeight: "600",
		fontFamily: fonts.ui,
	},
	line: { color: explore.brand, fontSize: 15, fontFamily: fonts.ui },
	button: {
		height: 40,
		paddingHorizontal: 16,
		borderRadius: 20,
		justifyContent: "center",
		backgroundColor: explore.brand,
	},
	buttonText: {
		color: explore.onMedia,
		fontSize: 15,
		fontWeight: "600",
		fontFamily: fonts.ui,
	},
	off: { opacity: 0.4 },
});
