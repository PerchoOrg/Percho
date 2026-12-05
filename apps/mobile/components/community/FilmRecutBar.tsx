/**
 * FilmRecutBar — the owner's one Re-cut for a community's film, on its
 * Explore page (phase611; owner 2026-12-03: 「recut button不是每张图片 应该是全局的
 * 在explore页面里显示」).
 *
 * He rules on the film's photos one by one in the photo viewer — approves a
 * framing, redraws one, deletes a duplicate — and none of it reaches the film
 * until he taps this. The bar says what is waiting (shots to remove, shots to
 * re-frame), how many of the model's boxes he has not ruled on (a re-cut
 * applies them too since phase644) and, once tapped, where the re-cut stands
 * (phase623): rendering shots, waiting to assemble, assembling, then done or
 * failed — asked of the server every few seconds while it is on its way. A
 * failed one can be sent again. On a community's page and a city's.
 *
 * With no change waiting the bar is still his way in (phase633): it says how
 * many photos are left to rule on and its button opens them.
 *
 * Drawn only for the account the server says reviews photos
 * (`AgentCard.canReviewPhotos`); it asks the server nothing for anyone else.
 *
 * Drawn at once, not after the server answers (owner, 2026-12-05: the
 * buttons 「总是过几秒才load出来」): the film's last answer this session if
 * there is one, else "Review photos" — which needs no answer — until it comes.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
	type FilmChanges,
	type FilmKind,
	getFilmChanges,
	recutFilm,
} from "../../lib/agent/api";
import {
	type BarStage,
	changesLine,
	inProgress,
	stageLine,
} from "../../lib/community/film-recut";
import { useAgentStore } from "../../state/agent";
import { explore } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export function FilmRecutBar({
	kind = "community",
	slug,
	/** Changes when the page should ask again — the photo viewer closing. */
	refreshKey,
	onReview,
}: {
	/** A community's film (the default) or a city's (phase612). */
	kind?: FilmKind;
	slug: string;
	refreshKey: number;
	/** Opens the page's photos; absent when the page has none. */
	onReview?: () => void;
}) {
	const reviews = useAgentStore((s) => s.agent?.canReviewPhotos === true);
	const key = `${kind}:${slug}`;
	const [changes, setChanges] = useState<FilmChanges | null>(
		() => lastAnswer.get(key) ?? null,
	);
	const [sending, setSending] = useState(false);
	const [failed, setFailed] = useState<string | null>(null);
	// A re-cut was seen on its way, so its ending is worth saying.
	const wasBusy = useRef(false);
	const [done, setDone] = useState(false);

	const load = useCallback(async () => {
		const res = await getFilmChanges(kind, slug);
		if (!res.ok) return;
		const stage = stageOf(res.data);
		if (inProgress(stage)) wasBusy.current = true;
		else if (wasBusy.current) {
			wasBusy.current = false;
			setDone(stage === "idle");
		}
		lastAnswer.set(`${kind}:${slug}`, res.data);
		setChanges(res.data);
	}, [kind, slug]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey is the reason to ask again
	useEffect(() => {
		if (reviews) load();
	}, [reviews, load, refreshKey]);

	// While a re-cut is on its way, ask where it stands every few seconds.
	useEffect(() => {
		if (!changes || !inProgress(stageOf(changes))) return;
		const timer = setTimeout(load, POLL_MS);
		return () => clearTimeout(timer);
	}, [changes, load]);

	if (!reviews) return null;
	if (!changes) {
		return (
			<View style={styles.bar}>
				<View style={styles.text}>
					<Text style={styles.title}>Human review</Text>
					<Text style={styles.line}>Checking for changes…</Text>
				</View>
				{onReview && (
					<Pressable
						onPress={onReview}
						hitSlop={6}
						accessibilityRole="button"
						style={styles.button}
					>
						<Text style={styles.buttonText}>Review photos</Text>
					</Pressable>
				)}
			</View>
		);
	}
	const waiting = changes.deleted + changes.reframed > 0;
	const server = stageOf(changes);
	const stage: BarStage =
		server === "idle" && done && !waiting ? "done" : server;
	const busy = inProgress(stage);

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
		wasBusy.current = true;
		setDone(false);
		lastAnswer.delete(key);
		setChanges({
			deleted: 0,
			reframed: 0,
			proposals: changes.proposals ?? 0,
			busy: true,
			stage: res.data.rendering > 0 ? "rendering" : "queued",
		});
	};

	return (
		<View style={styles.bar}>
			<View style={styles.text}>
				<Text style={styles.title}>Human review</Text>
				<Text style={styles.line}>
					{failed ?? stageLine(stage) ?? changesLine(changes)}
				</Text>
			</View>
			{!busy &&
				(waiting || stage === "failed" ? (
					<Pressable
						onPress={recut}
						disabled={sending}
						hitSlop={6}
						accessibilityRole="button"
						style={[styles.button, sending && styles.off]}
					>
						<Text style={styles.buttonText}>
							{stage === "failed" && !waiting ? "Try again" : "Re-cut video"}
						</Text>
					</Pressable>
				) : (
					onReview && (
						<Pressable
							onPress={onReview}
							hitSlop={6}
							accessibilityRole="button"
							style={styles.button}
						>
							<Text style={styles.buttonText}>Review photos</Text>
						</Pressable>
					)
				))}
		</View>
	);
}

const POLL_MS = 5000;

/** Each film's last answer, by `kind:slug`, so a page opened again starts from it. */
const lastAnswer = new Map<string, FilmChanges>();

/** The server's stage; one that predates phase623 says only busy or not. */
const stageOf = (c: FilmChanges) => c.stage ?? (c.busy ? "queued" : "idle");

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
	// One size for the bar's three texts (phase633); weight and ink tell the
	// title from its line.
	title: { ...textStyles.footnote, fontWeight: "600", color: explore.ink },
	line: { ...textStyles.footnote, color: explore.ink2 },
	button: {
		height: 40,
		paddingHorizontal: 16,
		borderRadius: 20,
		justifyContent: "center",
		backgroundColor: explore.brand,
	},
	buttonText: {
		...textStyles.footnote,
		fontWeight: "600",
		color: explore.onMedia,
	},
	off: { opacity: 0.4 },
});
