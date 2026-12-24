/**
 * PhotoViewer — one of a place's photos, whole, over its Explore page
 * (phase574, owner: 「点一下看大图」). Opened by tapping a still in the hero's
 * Photos half; the listing page's `PhotoViewer` for a community or a city:
 * `contain` on the near-black ground, swipe to the next, the place and its
 * distance underneath — and the photo's author, which Google and a CC BY
 * licence ask for wherever the photo is displayed.
 *
 * An absolutely-positioned View, not a Modal and not a route (he asked for no
 * other page); the screen mounts it only while open.
 *
 * For an admin, or the agent whose photo it is, the photo also carries the
 * PROPOSAL for its clip (phase606, owner: 「在app 里explore 大图时显示这个
 * proposal 然后我再决定要approve还是重新定义一个范围」): what the video shows of the
 * photo now, what it would show, and the subject a model found. Under it:
 * Approve, or Redraw (`SubjectBoxEditor`, phase600), with a line for why —
 * the reasons are kept and the model's instructions are revised from them.
 * Delete takes a photo out — a duplicate, an unclear one (phase611). None of
 * them changes a film: the film's one Re-cut is on its Explore page
 * (`FilmRecutBar`). All of this is the owner's alone
 * (`AgentCard.canReviewPhotos`); nobody else is asked about or shown it.
 */
import { useEffect, useState } from "react";
import {
	FlatList,
	Image,
	KeyboardAvoidingView,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	Pressable,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	approveSubjectBox,
	deletePhoto,
	getSubjectBox,
} from "../../lib/agent/api";
import { useBackKey } from "../../lib/back-key";
import type { CommunityPhotoDTO } from "../../lib/community/detail-dto";
import { photoCaption } from "../../lib/community/photos";
import {
	type Rect,
	type SubjectBox,
	type SubjectKeep,
	containRect,
	proposalFrames,
} from "../../lib/community/subject-box";
import { Alert } from "../../lib/lang/alert";
import { useAgentStore } from "../../state/agent";
import { explore, fonts } from "../../theme/tokens";
import { Text, TextInput } from "../Text";
import { SubjectBoxEditor } from "./SubjectBoxEditor";

export interface PhotoViewerProps {
	photos: readonly CommunityPhotoDTO[];
	initialIndex: number;
	onClose: () => void;
}

/** What the server says about one photo's box, for someone who may rule on it. */
type Mark = {
	canEdit: boolean;
	box: SubjectBox | null;
	keep: SubjectKeep;
	width: number;
	height: number;
	/** The newest ruling: "approved" | "redrawn" | "none" | "deleted", or null — not looked at. */
	verdict: string | null;
	/** Taken out; it leaves the film at the next re-cut. */
	deleted: boolean;
	awaitsRecut: boolean;
};

type Proposal = NonNullable<ReturnType<typeof proposalFrames>> & {
	box: SubjectBox;
};

const CHANGE_LINE = {
	fix: "Proposed: the video holds the white box in view.",
	pan: "Proposed: the video pans across the white box.",
	shift: "Proposed: the video moves onto the middle of the white box.",
} as const;

export function PhotoViewer({
	photos,
	initialIndex,
	onClose,
}: PhotoViewerProps) {
	const { width, height } = useWindowDimensions();
	const insets = useSafeAreaInsets();
	const [index, setIndex] = useState(initialIndex);
	useBackKey(true, onClose);

	const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
		const next = Math.round(e.nativeEvent.contentOffset.x / width);
		if (next !== index && next >= 0 && next < photos.length) setIndex(next);
	};

	const current = photos[index];
	const caption = current ? photoCaption(current) : "";

	// Whether this person may rule on the photo, asked per photo and only of
	// the one account the server says reviews photos.
	const isAgent = useAgentStore((s) => s.agent?.canReviewPhotos === true);
	const [marks, setMarks] = useState<Record<string, Mark>>({});
	const [busy, setBusy] = useState(false);
	const [editing, setEditing] = useState(false);
	const [note, setNote] = useState<string | null>(null);
	const [reason, setReason] = useState("");
	const currentId = current?.id;
	const mark = currentId ? marks[currentId] : undefined;
	const photoW = mark?.width || current?.width || 0;
	const photoH = mark?.height || current?.height || 0;
	useEffect(() => {
		if (!isAgent || !currentId || mark) return;
		let live = true;
		getSubjectBox(currentId).then((res) => {
			if (live && res.ok) {
				setMarks((m) => ({
					...m,
					[currentId]: {
						canEdit: res.data.canEdit,
						box: res.data.box,
						keep: res.data.keep ?? "place",
						width: res.data.width ?? 0,
						height: res.data.height ?? 0,
						verdict: res.data.ruling?.verdict ?? null,
						deleted: res.data.deleted ?? false,
						awaitsRecut: res.data.awaitsRecut ?? false,
					},
				}));
			}
		});
		return () => {
			live = false;
		};
	}, [isAgent, currentId, mark]);

	// A new photo starts with no message and no half-typed reason.
	// biome-ignore lint/correctness/useExhaustiveDependencies: reset on the photo changing, nothing else
	useEffect(() => {
		setNote(null);
		setReason("");
	}, [currentId]);

	const frames =
		mark?.canEdit && mark.box && !mark.deleted
			? proposalFrames(mark.box, mark.keep, photoW, photoH)
			: null;
	const proposal: Proposal | null =
		frames && mark?.box ? { ...frames, box: mark.box } : null;

	const patch = (id: string, next: Partial<Mark>) =>
		setMarks((m) => (m[id] ? { ...m, [id]: { ...m[id], ...next } } : m));

	const approve = async () => {
		if (!currentId) return;
		setBusy(true);
		const res = await approveSubjectBox(currentId, reason.trim() || undefined);
		setBusy(false);
		if (!res.ok) {
			setNote("That did not save. Try again.");
			return;
		}
		patch(currentId, { verdict: "approved" });
		setReason("");
		setNote("Approved.");
	};

	const remove = () => {
		if (!currentId) return;
		Alert.alert(
			"Delete this photo?",
			"It is taken out of every video that uses it, at that video's next re-cut.",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Delete",
					style: "destructive",
					onPress: async () => {
						setBusy(true);
						const res = await deletePhoto(
							currentId,
							reason.trim() || undefined,
						);
						setBusy(false);
						if (!res.ok) {
							setNote(
								res.error === "uploaded_by_other"
									? "An agent uploaded this photo. Only they can remove it."
									: "That did not save. Try again.",
							);
							return;
						}
						patch(currentId, { deleted: true, verdict: "deleted" });
						setReason("");
						setNote(null);
					},
				},
			],
		);
	};

	return (
		<KeyboardAvoidingView style={styles.overlay} behavior="padding">
			<View style={[styles.bar, { paddingTop: insets.top }]}>
				<Pressable
					onPress={onClose}
					hitSlop={12}
					style={styles.closeBtn}
					accessibilityRole="button"
					accessibilityLabel="Close"
				>
					<Text style={styles.close}>✕</Text>
				</Pressable>
				<Text style={styles.counter}>
					{index + 1} / {photos.length}
				</Text>
				<View style={styles.closeBtn} />
			</View>
			{editing && current ? (
				<SubjectBoxEditor
					photo={{ ...current, width: photoW, height: photoH }}
					initial={mark?.box ?? null}
					reason={reason.trim() || undefined}
					slotWidth={width}
					slotHeight={height * 0.72}
					bottomInset={insets.bottom}
					onCancel={() => setEditing(false)}
					onSaved={(box, awaitsRecut) => {
						patch(current.id, {
							box,
							keep: "always",
							verdict: box ? "redrawn" : "none",
							awaitsRecut,
						});
						setReason("");
						setNote(
							awaitsRecut
								? "Saved. Re-cut the video from its page to apply it."
								: "Saved. This photo has no clip to re-make.",
						);
						setEditing(false);
					}}
				/>
			) : (
				<PhotoPager
					photos={photos}
					startIndex={index}
					width={width}
					height={height}
					onScroll={handleScroll}
					proposalFor={currentId}
					proposal={proposal}
					photoSize={{ w: photoW, h: photoH }}
				/>
			)}
			{!editing && (
				<View
					style={[styles.captionWrap, { paddingBottom: insets.bottom + 14 }]}
				>
					{!!caption && <Text style={styles.caption}>{caption}</Text>}
					{!!current?.credit && (
						<Text style={styles.credit}>Photo: {current.credit}</Text>
					)}
					{mark?.canEdit && mark.deleted && (
						<Text style={[styles.caption, styles.dangerText]}>
							Deleted. It leaves the video at the next re-cut.
						</Text>
					)}
					{mark?.canEdit && !mark.deleted && (
						<View style={styles.review}>
							<Text style={styles.caption}>
								{proposal
									? CHANGE_LINE[proposal.change]
									: mark.box
										? "A subject is marked on this photo."
										: "No single subject found: the video frames this photo on its centre."}
							</Text>
							{!!proposal && (
								<Text style={styles.credit}>
									Red: the video now. Green: proposed
									{proposal.end ? ", solid to dashed" : ""}.
									{mark.verdict === "approved" ? " Approved." : ""}
									{mark.verdict === "redrawn" ? " Drawn by hand." : ""}
								</Text>
							)}
							{!!note && <Text style={styles.caption}>{note}</Text>}
							<TextInput
								value={reason}
								onChangeText={setReason}
								placeholder="Why? (optional)"
								placeholderTextColor={explore.onMediaDim}
								style={styles.reason}
								maxLength={500}
								returnKeyType="done"
								accessibilityLabel="Reason for this decision"
							/>
							<View style={styles.actions}>
								{!!mark.box && (
									<Pressable
										onPress={approve}
										disabled={busy}
										hitSlop={6}
										accessibilityRole="button"
										style={[styles.primary, busy && styles.off]}
									>
										<Text style={styles.primaryText}>Approve</Text>
									</Pressable>
								)}
								<Pressable
									onPress={() => {
										setNote(null);
										setEditing(true);
									}}
									disabled={busy}
									hitSlop={6}
									accessibilityRole="button"
									style={[styles.secondary, busy && styles.off]}
								>
									<Text style={styles.secondaryText}>
										{mark.box ? "Redraw" : "Draw"}
									</Text>
								</Pressable>
								<Pressable
									onPress={remove}
									disabled={busy}
									hitSlop={6}
									accessibilityRole="button"
									style={[styles.secondary, styles.danger, busy && styles.off]}
								>
									<Text style={[styles.secondaryText, styles.dangerText]}>
										Delete
									</Text>
								</Pressable>
							</View>
						</View>
					)}
				</View>
			)}
		</KeyboardAvoidingView>
	);
}

/** One outlined rectangle of a proposal, in the drawn photo's points. */
function Outline({
	rect,
	photo,
	style,
}: {
	rect: Rect;
	photo: Rect;
	style: object;
}) {
	return (
		<View
			pointerEvents="none"
			style={[
				styles.outline,
				style,
				{
					left: photo.x + rect.x * photo.w,
					top: photo.y + rect.y * photo.h,
					width: rect.w * photo.w,
					height: rect.h * photo.h,
				},
			]}
		/>
	);
}

/** The photos, one to a page. Mounted again at the photo it was left on. */
function PhotoPager({
	photos,
	startIndex,
	width,
	height,
	onScroll,
	proposalFor,
	proposal,
	photoSize,
}: {
	photos: readonly CommunityPhotoDTO[];
	startIndex: number;
	width: number;
	height: number;
	onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
	/** The photo `proposal` is drawn on. */
	proposalFor?: string;
	proposal: Proposal | null;
	photoSize: { w: number; h: number };
}) {
	const slotH = height * 0.72;
	return (
		<FlatList
			data={photos as CommunityPhotoDTO[]}
			keyExtractor={(p) => p.id}
			horizontal
			pagingEnabled
			showsHorizontalScrollIndicator={false}
			initialScrollIndex={startIndex}
			getItemLayout={(_, i) => ({
				length: width,
				offset: width * i,
				index: i,
			})}
			initialNumToRender={1}
			windowSize={3}
			onScroll={onScroll}
			scrollEventThrottle={32}
			extraData={
				proposalFor && proposal
					? `${proposalFor}:${JSON.stringify(proposal)}`
					: ""
			}
			renderItem={({ item }) => {
				const on = proposal && item.id === proposalFor ? proposal : null;
				const drawn = containRect(photoSize.w, photoSize.h, width, slotH);
				return (
					<View style={[styles.slide, { width }]}>
						<View style={{ width, height: slotH }}>
							<Image
								resizeMethod="resize"
								source={{ uri: item.url }}
								style={{ width, height: slotH }}
								resizeMode="contain"
							/>
							{on && (
								<>
									<Outline
										rect={{
											x: on.box[0],
											y: on.box[1],
											w: on.box[2],
											h: on.box[3],
										}}
										photo={drawn}
										style={styles.boxLine}
									/>
									<Outline rect={on.now} photo={drawn} style={styles.nowLine} />
									<Outline
										rect={on.next}
										photo={drawn}
										style={styles.nextLine}
									/>
									{on.end && (
										<Outline
											rect={on.end}
											photo={drawn}
											style={styles.endLine}
										/>
									)}
								</>
							)}
						</View>
					</View>
				);
			}}
		/>
	);
}

const styles = StyleSheet.create({
	overlay: {
		...StyleSheet.absoluteFill,
		zIndex: 20,
		backgroundColor: explore.overlayBg,
	},
	bar: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 16,
		paddingBottom: 10,
	},
	closeBtn: { width: 32, height: 32, justifyContent: "center" },
	close: { color: explore.onMedia, fontSize: 21 },
	counter: {
		color: explore.onMedia,
		fontSize: 14,
		fontWeight: "600",
		fontVariant: ["tabular-nums"],
		fontFamily: fonts.ui,
	},
	slide: { flex: 1, justifyContent: "center" },
	outline: { position: "absolute" },
	boxLine: { borderWidth: 1.5, borderColor: explore.onMedia },
	nowLine: { borderWidth: 2, borderColor: "#E53935", borderStyle: "dashed" },
	nextLine: { borderWidth: 3, borderColor: "#17A34A" },
	endLine: { borderWidth: 3, borderColor: "#17A34A", borderStyle: "dashed" },
	captionWrap: {
		paddingHorizontal: 18,
		paddingTop: 14,
		minHeight: 30,
		gap: 3,
	},
	caption: {
		color: explore.onMedia,
		fontSize: 15,
		lineHeight: 20,
		fontFamily: fonts.ui,
	},
	credit: {
		color: explore.onMediaDim,
		fontSize: 13,
		lineHeight: 18,
		fontFamily: fonts.ui,
	},
	review: { marginTop: 8, gap: 6 },
	reason: {
		height: 40,
		borderRadius: 8,
		paddingHorizontal: 12,
		borderWidth: 1,
		borderColor: explore.onMediaDim,
		color: explore.onMedia,
		fontSize: 15,
		fontFamily: fonts.ui,
	},
	actions: { flexDirection: "row", gap: 10, marginTop: 2 },
	primary: {
		height: 40,
		paddingHorizontal: 20,
		borderRadius: 20,
		justifyContent: "center",
		backgroundColor: explore.onMedia,
	},
	primaryText: {
		color: explore.brand,
		fontSize: 15,
		fontWeight: "600",
		fontFamily: fonts.ui,
	},
	secondary: {
		height: 40,
		paddingHorizontal: 16,
		borderRadius: 20,
		justifyContent: "center",
		borderWidth: 1,
		borderColor: explore.onMedia,
	},
	secondaryText: {
		color: explore.onMedia,
		fontSize: 15,
		fontWeight: "600",
		fontFamily: fonts.ui,
	},
	danger: { borderColor: "#FF8A80" },
	dangerText: { color: "#FF8A80" },
	off: { opacity: 0.4 },
});
